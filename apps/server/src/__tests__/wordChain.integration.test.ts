import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  WORD_CHAIN_GAME_ID,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type WordChainPrivateState,
  type WordChainPublicState,
} from '@parti/shared';
import { GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
import { createWordChainGame } from '../games/wordChain';
import { createAppServer, type AppServer } from '../server';

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    if (payload === undefined) {
      socket.emit(event, (res: AckResponse<T>) => resolve(res));
      return;
    }
    socket.emit(event, payload, (res: AckResponse<T>) => resolve(res));
  });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 3_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Olay zaman aşımına uğradı: ${event}`));
    }, timeoutMs);

    const listener = (payload: T) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(payload);
      }
    };

    socket.on(event, listener);
  });
}

describe('Kelime Zinciri (word-chain) entegrasyon testi (3 oyuncu)', () => {
  let app: AppServer | null = null;
  const sockets: Socket[] = [];

  afterEach(async () => {
    while (sockets.length > 0) {
      const s = sockets.pop();
      if (s?.connected) {
        s.disconnect();
      }
    }
    if (app) {
      await app.close();
      app = null;
    }
  });

  it('3 oyuncu kelime zinciri kurar, itirazla bir oyuncu elenir, tur biter ve skor doğrulanır', async () => {
    const clockMs = 1_000_000;
    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createWordChainGame({
        nextInt: () => 0, // 'a' harfi
        now: () => clockMs,
      }),
    );

    app = createAppServer(
      {
        port: 0,
        gameTickMs: 40,
      },
      registry,
    );
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const [c1, c2, c3] = await Promise.all([
      connectClient(url),
      connectClient(url),
      connectClient(url),
    ]);
    sockets.push(c1, c2, c3);

    const hostRes = await emitAck<CreateOrJoinRoomAckData>(c1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ali',
    });
    expect(hostRes.ok).toBe(true);
    if (!hostRes.ok) return;
    const roomCode = hostRes.data.roomCode;

    const j2 = await emitAck<CreateOrJoinRoomAckData>(c2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Veli',
    });
    const j3 = await emitAck<CreateOrJoinRoomAckData>(c3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Ayşe',
    });
    expect(j2.ok && j3.ok).toBe(true);
    if (!j2.ok || !j3.ok) return;

    await emitAck<undefined>(c1, CLIENT_EVENTS.LOBBY_SELECT_GAME, {
      gameId: WORD_CHAIN_GAME_ID,
    });
    await Promise.all([
      emitAck<undefined>(c2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(c3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
    ]);

    const startStatePromise = waitForEvent<GamePublicStatePayload<WordChainPublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.gameId === WORD_CHAIN_GAME_ID && p.state.phase === 'PLAYING',
    );
    const startPrivPromise = waitForEvent<GamePrivateStatePayload<WordChainPrivateState>>(
      c1,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
      (p) => p.gameId === WORD_CHAIN_GAME_ID,
    );

    const startRes = await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_START, {
      settings: {
        initialDurationSeconds: 15,
        speedUp: true,
        roundCount: 1,
      },
    });
    expect(startRes.ok).toBe(true);

    const startPub = await startStatePromise;
    const startPriv = await startPrivPromise;
    expect(startPub.state.requiredLetter).toBe('a');
    expect(startPriv.state.remainingChallenges).toBe(2);

    // Ali "araba" yazar -> sıra Veli'ye geçer ('a')
    await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_WORD', word: 'araba' },
    });

    // Veli şüpheli "ayyzz" yazar -> Ayşe itiraz eder, Ali de 'invalid' oyu verir -> Veli elenir!
    await emitAck<undefined>(c2, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_WORD', word: 'ayyzz' },
    });

    const challengeVotePromise = waitForEvent<GamePublicStatePayload<WordChainPublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'CHALLENGE_VOTE',
    );
    await emitAck<undefined>(c3, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'CHALLENGE_WORD' },
    });
    const challengePub = await challengeVotePromise;
    expect(challengePub.state.activeChallenge?.word).toBe('ayyzz');

    const afterChallengePromise = waitForEvent<GamePublicStatePayload<WordChainPublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'PLAYING' && p.state.players.some((pl) => !pl.isAlive),
    );
    await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'VOTE_CHALLENGE', vote: 'invalid' },
    });
    const afterChallengePub = await afterChallengePromise;
    expect(afterChallengePub.state.players.find((p) => p.id === j2.data.playerId)?.isAlive).toBe(
      false,
    );

    // Ayşe "ada" yazar -> sıra Ali'ye geçer ('a'). Ali tekrar "araba" yazarak elenir -> tur biter!
    await emitAck<undefined>(c3, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_WORD', word: 'ada' },
    });

    const roundResultPromise = waitForEvent<GamePublicStatePayload<WordChainPublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'ROUND_RESULT',
    );
    const dupRes = await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_WORD', word: 'araba' },
    });
    expect(dupRes.ok).toBe(true);

    const roundPub = await roundResultPromise;
    expect(roundPub.state.roundResult?.winnerId).toBe(j3.data.playerId);
    expect(roundPub.state.players.find((p) => p.id === j3.data.playerId)?.totalScore).toBe(2);
    expect(roundPub.state.players.find((p) => p.id === hostRes.data.playerId)?.totalScore).toBe(1);
    expect(roundPub.state.players.find((p) => p.id === j2.data.playerId)?.totalScore).toBe(0);

    // Host NEXT_ROUND gönderince GAME_OVER'a geçer
    const gameOverPromise = waitForEvent<GamePublicStatePayload<WordChainPublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'GAME_OVER',
    );
    await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NEXT_ROUND' },
    });
    const overPub = await gameOverPromise;
    expect(overPub.state.gameOver?.winnerIds).toEqual([j3.data.playerId]);
  });
});
