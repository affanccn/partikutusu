import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  BLUFF_GAME_ID,
  BLUFF_INTRO_MS,
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type AckResponse,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type BluffQuestion,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type ReconnectRoomAckData,
} from '@parti/shared';
import { createBluffGame } from '../games/bluffGame';
import { GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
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

describe('Yalan Makinesi (bluff-game) entegrasyon testi (4 oyuncu, 2 soru)', () => {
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

  it('4 oyuncu 2 soruluk oyunu baştan sona oynar, reconnect ve final skor tablosu doğrulanır', async () => {
    let clockMs = 1_000_000;
    const injectedQuestions: readonly BluffQuestion[] = [
      { id: 'q1', category: 'Bilim', text: 'Birinci soru ___ boşluğu.', answer: 'CevapBir' },
      { id: 'q2', category: 'Tarih', text: 'İkinci soru ___ boşluğu.', answer: 'CevapIki' },
    ];

    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createBluffGame({
        questions: injectedQuestions,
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

    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: BLUFF_GAME_ID });
    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_UPDATE_SETTINGS, {
      settings: { questionCount: 5, writingDurationSeconds: 30 },
    });

    await Promise.all([
      emitAck<undefined>(s2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(s3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(s4, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
    ]);

    const q1IntroPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      s1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'QUESTION_INTRO',
    );
    const startRes = await emitAck<undefined>(s1, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);
    const q1Intro = await q1IntroPromise;
    expect(q1Intro.state.totalQuestions).toBe(2);

    // 1. SORU: QUESTION_INTRO -> WRITING
    const q1WritePromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      s1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'WRITING' && payload.state.currentQuestionIndex === 0,
    );
    clockMs += BLUFF_INTRO_MS + 100;
    await q1WritePromise;

    // 1. oyuncu yalanını yazar, kopar ve reconnect olur -> myLie korunur
    await emitAck<undefined>(players[0]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_LIE', text: 'Ali Yalanı' },
    });
    players[0]!.socket.disconnect();

    const s1Reconnect = await connectClient(url);
    sockets.push(s1Reconnect);
    const reconnectRes = await emitAck<ReconnectRoomAckData>(
      s1Reconnect,
      CLIENT_EVENTS.ROOM_RECONNECT,
      {
        roomCode,
        playerId: players[0]!.data.playerId,
        sessionToken: players[0]!.data.sessionToken,
      },
    );
    expect(reconnectRes.ok).toBe(true);
    if (!reconnectRes.ok) return;
    expect((reconnectRes.data.gamePrivate?.state as BluffGamePrivateState).myLie).toBe(
      'Ali Yalanı',
    );
    players[0]!.socket = s1Reconnect;

    // Kalan 3 oyuncu yalan yazar -> SELECTING erken geçişi
    const q1SelectPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'SELECTING',
    );
    const s2PrivSelectPromise = waitForEvent<GamePrivateStatePayload<BluffGamePrivateState>>(
      players[1]!.socket,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
      (payload) => Boolean(payload.state.ownOptionId),
    );
    await emitAck<undefined>(players[1]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_LIE', text: 'Veli Yalanı' },
    });
    await emitAck<undefined>(players[2]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_LIE', text: 'Ayşe Yalanı' },
    });
    await emitAck<undefined>(players[3]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_LIE', text: 'Can Yalanı' },
    });

    const [q1Select, s2Priv] = await Promise.all([q1SelectPromise, s2PrivSelectPromise]);
    expect(q1Select.state.options).toHaveLength(5);
    expect(q1Select.state.reveal).toBeNull();

    // Herkes başkalarının seçeneğini seçer (p0, p2, p3 Veli'nin yalanını seçer; p1 Ali'nin yalanını)
    const q1RevealPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'REVEAL',
    );
    const aliLieOpt = q1Select.state.options.find((o) => o.text === 'Ali Yalanı')!;
    const veliLieOpt = q1Select.state.options.find((o) => o.id === s2Priv.state.ownOptionId)!;

    await emitAck<undefined>(players[0]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SELECT_ANSWER', optionId: veliLieOpt.id },
    });
    await emitAck<undefined>(players[1]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SELECT_ANSWER', optionId: aliLieOpt.id },
    });
    await emitAck<undefined>(players[2]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SELECT_ANSWER', optionId: veliLieOpt.id },
    });
    await emitAck<undefined>(players[3]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SELECT_ANSWER', optionId: veliLieOpt.id },
    });

    const q1Reveal = await q1RevealPromise;
    expect(q1Reveal.state.reveal).not.toBeNull();
    expect(q1Reveal.state.players.find((p) => p.id === players[1]!.data.playerId)?.score).toBe(3);

    // 2. SORU -> Host NEXT_QUESTION gönderir
    const q2IntroPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) =>
        payload.state.phase === 'QUESTION_INTRO' && payload.state.currentQuestionIndex === 1,
    );
    await emitAck<undefined>(players[0]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NEXT_QUESTION' },
    });
    await q2IntroPromise;

    const q2WritePromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'WRITING' && payload.state.currentQuestionIndex === 1,
    );
    clockMs += BLUFF_INTRO_MS + 100;
    await q2WritePromise;

    const q2SelectPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'SELECTING' && payload.state.currentQuestionIndex === 1,
    );
    for (let i = 0; i < players.length; i += 1) {
      await emitAck<undefined>(players[i]!.socket, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_LIE', text: `İkinci Yalan ${i + 1}` },
      });
    }
    const q2Select = await q2SelectPromise;
    const targetOptionForAll = q2Select.state.options.find(
      (o) => !o.text.startsWith('İkinci Yalan'),
    )!;

    const q2RevealPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'REVEAL' && payload.state.currentQuestionIndex === 1,
    );
    for (const p of players) {
      await emitAck<undefined>(p.socket, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SELECT_ANSWER', optionId: targetOptionForAll.id },
      });
    }
    await q2RevealPromise;

    // GAME_OVER
    const gameOverPromise = waitForEvent<GamePublicStatePayload<BluffGamePublicState>>(
      players[0]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.phase === 'GAME_OVER',
    );
    await emitAck<undefined>(players[0]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NEXT_QUESTION' },
    });
    const gameOver = await gameOverPromise;
    expect(gameOver.isFinished).toBe(true);
    expect(gameOver.state.players.find((p) => p.id === players[1]!.data.playerId)?.score).toBe(5);
  });
});
