import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  SPY_GAME_ID,
  SPY_ROLE_REVEAL_MS,
  SPY_VOTE_LOCK_MS,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type ReconnectRoomAckData,
  type SpyGamePrivateState,
  type SpyGamePublicState,
} from '@parti/shared';
import { GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
import { createSpyGame } from '../games/spyGame';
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

describe('Ajan Kim? (spy-game) entegrasyon testi (4 oyuncu)', () => {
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

  it('4 oyuncu oynar, ajan kopup reconnect olunca rolünü korur ve tur sonuç + skor doğrulanır', async () => {
    let clockMs = 1_000_000;
    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createSpyGame({
        nextInt: (min) => min,
        now: () => clockMs,
      }),
    );

    app = createAppServer(
      {
        port: 0,
        gameTickMs: 40,
        reconnectGraceMs: 5_000,
        emptyRoomTtlMs: 30_000,
      },
      registry,
    );
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    const s3 = await connectClient(url);
    const s4 = await connectClient(url);
    sockets.push(s1, s2, s3, s4);

    const hostRes = await emitAck<CreateOrJoinRoomAckData>(s1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ali',
    });
    expect(hostRes.ok).toBe(true);
    if (!hostRes.ok) return;
    const roomCode = hostRes.data.roomCode;

    const j2 = await emitAck<CreateOrJoinRoomAckData>(s2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Veli',
    });
    const j3 = await emitAck<CreateOrJoinRoomAckData>(s3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Ayşe',
    });
    const j4 = await emitAck<CreateOrJoinRoomAckData>(s4, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Can',
    });
    expect(j2.ok && j3.ok && j4.ok).toBe(true);
    if (!j2.ok || !j3.ok || !j4.ok) return;

    const players = [
      { socket: s1, data: hostRes.data },
      { socket: s2, data: j2.data },
      { socket: s3, data: j3.data },
      { socket: s4, data: j4.data },
    ];

    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: SPY_GAME_ID });
    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_UPDATE_SETTINGS, {
      settings: { roundCount: 1, questionDurationMinutes: 3, spyCount: 1 },
    });

    await Promise.all([
      emitAck<undefined>(s2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(s3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(s4, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
    ]);

    const privPromises = players.map((p) =>
      waitForEvent<GamePrivateStatePayload<SpyGamePrivateState>>(
        p.socket,
        SERVER_EVENTS.GAME_PRIVATE_STATE,
      ),
    );
    const pubPromise = waitForEvent<GamePublicStatePayload<SpyGamePublicState>>(
      s1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
    );

    const startRes = await emitAck<undefined>(s1, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);

    const [pubInitial, ...privInitial] = await Promise.all([pubPromise, ...privPromises]);
    expect(pubInitial.state.phase).toBe('ROLE_REVEAL');
    expect(pubInitial.state.roundResult).toBeNull();
    expect(JSON.stringify(pubInitial.state)).not.toContain('spyIds');

    const spyIndex = privInitial.findIndex((p) => p.state.isSpy);
    const citizenPrivs = privInitial.filter((p) => !p.state.isSpy);
    expect(spyIndex).toBeGreaterThanOrEqual(0);
    expect(citizenPrivs).toHaveLength(3);
    expect(privInitial[spyIndex]!.state.location).toBeNull();
    const sharedLocation = citizenPrivs[0]!.state.location!;
    expect(sharedLocation).toBeTruthy();

    // ROLE_REVEAL -> QUESTIONING otomatik geçişi
    const questioningPromise = waitForEvent<GamePublicStatePayload<SpyGamePublicState>>(
      s1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'QUESTIONING',
    );
    clockMs += SPY_ROLE_REVEAL_MS + 100;
    const questioningPub = await questioningPromise;
    expect(questioningPub.state.phase).toBe('QUESTIONING');

    // Ajan bağlantısını koparır ve yeni socket ile reconnect olur -> rolünü korur
    const spyEntry = players[spyIndex]!;
    spyEntry.socket.disconnect();

    const spyReconnectSocket = await connectClient(url);
    sockets.push(spyReconnectSocket);
    const reconnectRes = await emitAck<ReconnectRoomAckData>(
      spyReconnectSocket,
      CLIENT_EVENTS.ROOM_RECONNECT,
      {
        roomCode,
        playerId: spyEntry.data.playerId,
        sessionToken: spyEntry.data.sessionToken,
      },
    );
    expect(reconnectRes.ok).toBe(true);
    if (!reconnectRes.ok) return;
    expect((reconnectRes.data.gamePrivate?.state as SpyGamePrivateState).isSpy).toBe(true);
    expect((reconnectRes.data.gamePrivate?.state as SpyGamePrivateState).location).toBeNull();
    spyEntry.socket = spyReconnectSocket;

    // 30 sn kilidi geçsin ve oylama başlasın
    clockMs += SPY_VOTE_LOCK_MS + 100;
    const votingPromise = waitForEvent<GamePublicStatePayload<SpyGamePublicState>>(
      spyEntry.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'VOTING',
    );
    const citizenIndex = players.findIndex((_, idx) => idx !== spyIndex);
    const startVoteRes = await emitAck<undefined>(
      players[citizenIndex]!.socket,
      CLIENT_EVENTS.GAME_ACTION,
      { action: { type: 'START_VOTE' } },
    );
    expect(startVoteRes.ok).toBe(true);
    await votingPromise;

    // Herkes ajanı oylar (ajan da başka birini oylar) -> GUESS fazı
    const guessPromise = waitForEvent<GamePublicStatePayload<SpyGamePublicState>>(
      spyEntry.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'GUESS',
    );
    for (let i = 0; i < players.length; i += 1) {
      const targetId =
        i === spyIndex ? players[citizenIndex]!.data.playerId : spyEntry.data.playerId;
      const voteRes = await emitAck<undefined>(players[i]!.socket, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'CAST_VOTE', targetPlayerId: targetId },
      });
      expect(voteRes.ok).toBe(true);
    }
    const guessPub = await guessPromise;
    expect(guessPub.state.guessingSpyId).toBe(spyEntry.data.playerId);

    // Yakalanan ajan doğru mekanı tahmin eder -> ROUND_RESULT (+3 puan)
    const resultPromise = waitForEvent<GamePublicStatePayload<SpyGamePublicState>>(
      players[citizenIndex]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'ROUND_RESULT',
    );
    const submitRes = await emitAck<undefined>(spyEntry.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_GUESS', location: sharedLocation },
    });
    expect(submitRes.ok).toBe(true);

    const resultPub = await resultPromise;
    expect(resultPub.state.roundResult?.winner).toBe('spies');
    expect(resultPub.state.roundResult?.location).toBe(sharedLocation);
    expect(resultPub.state.roundResult?.spyIds).toEqual([spyEntry.data.playerId]);
    expect(resultPub.state.roundResult?.votes).toHaveLength(4);
    expect(resultPub.state.players.find((p) => p.id === spyEntry.data.playerId)?.score).toBe(3);
  });
});
