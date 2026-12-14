import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  DRAW_GAME_ID,
  DRAW_PALETTE,
  SERVER_EVENTS,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type DrawCanvasSnapshot,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type DrawStreamEvent,
  type DrawWordEntry,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamPayload,
  type ReconnectRoomAckData,
} from '@parti/shared';
import { createDrawGame } from '../games/drawGame';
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

describe('Çiz & Tahmin Et (draw-game) entegrasyon testi (3 oyuncu)', () => {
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

  it('3 oyuncu oynar: akış iletimi, rate limit düşürme dayanıklılığı, reconnect snapshot ve boşluksuz tahmin', async () => {
    let clockMs = 1_000_000;
    const injectedWords: readonly DrawWordEntry[] = [
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Şeker', category: 'Yemek' },
      { word: 'Vapur', category: 'Türkiye' },
    ];

    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createDrawGame({
        words: injectedWords,
        nextInt: (min) => min,
        now: () => clockMs,
      }),
    );

    app = createAppServer(
      {
        port: 0,
        gameTickMs: 40,
        streamRateLimitMaxEvents: 5,
        streamRateLimitWindowMs: 1_000,
        streamRateLimitBurst: 5,
      },
      registry,
    );
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    const s3 = await connectClient(url);
    sockets.push(s1, s2, s3);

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
    expect(j2.ok && j3.ok).toBe(true);
    if (!j2.ok || !j3.ok) return;

    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: DRAW_GAME_ID });
    await emitAck<undefined>(s1, CLIENT_EVENTS.LOBBY_UPDATE_SETTINGS, {
      settings: { roundCount: 1, drawDurationSeconds: 60 },
    });
    await Promise.all([
      emitAck<undefined>(s2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(s3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
    ]);

    const drawerPrivPromise = waitForEvent<GamePrivateStatePayload<DrawGamePrivateState>>(
      s1,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
      (p) => p.state.isDrawer && p.state.wordChoices.length === 3,
    );
    const startRes = await emitAck<undefined>(s1, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);
    const drawerPriv = await drawerPrivPromise;
    expect(drawerPriv.state.wordChoices).toContain('Galata Kulesi');

    // Çizen 'Galata Kulesi' seçer -> DRAWING fazı
    const drawingPromise = waitForEvent<GamePublicStatePayload<DrawGamePublicState>>(
      s2,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'DRAWING',
    );
    const pickRes = await emitAck<undefined>(s1, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'PICK_WORD', word: 'Galata Kulesi' },
    });
    expect(pickRes.ok).toBe(true);
    const drawingPub = await drawingPromise;
    expect(drawingPub.state.wordMask).toBe('_ _ _ _ _ _   _ _ _ _ _ _');

    // Çizen geçerli STROKE_START gönderir -> tahminciler alır
    const streamReceivedByS2 = waitForEvent<GameStreamPayload<DrawStreamEvent>>(
      s2,
      SERVER_EVENTS.GAME_STREAM,
      (p) => p.payload.type === 'STROKE_START',
    );
    s1.emit(CLIENT_EVENTS.GAME_STREAM, {
      payload: {
        type: 'STROKE_START',
        turnId: drawingPub.state.turnId,
        strokeId: 'st1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [{ x: 100, y: 100 }],
      },
    });
    const receivedStream = await streamReceivedByS2;
    expect(receivedStream.payload.turnId).toBe(drawingPub.state.turnId);

    // Rate limit aşımı: 10 ardışık paket yolla (burst 5), düşenler oyunu bozmamalı
    for (let i = 0; i < 10; i += 1) {
      s1.emit(CLIENT_EVENTS.GAME_STREAM, {
        payload: {
          type: 'STROKE_APPEND',
          turnId: drawingPub.state.turnId,
          strokeId: 'st1',
          points: [{ x: 110 + i, y: 110 + i }],
        },
      });
    }
    await new Promise((r) => setTimeout(r, 80));
    expect(app.roomService.getDroppedStreamCount()).toBeGreaterThan(0);

    // Tahminci Veli reconnect olur -> gameStreamSnapshot alır
    s2.disconnect();
    const s2New = await connectClient(url);
    sockets.push(s2New);
    const reconnectRes = await emitAck<ReconnectRoomAckData>(s2New, CLIENT_EVENTS.ROOM_RECONNECT, {
      roomCode,
      playerId: j2.data.playerId,
      sessionToken: j2.data.sessionToken,
    });
    expect(reconnectRes.ok).toBe(true);
    if (!reconnectRes.ok) return;
    const snap = reconnectRes.data.gameStreamSnapshot?.snapshot as DrawCanvasSnapshot;
    expect(snap.turnId).toBe(drawingPub.state.turnId);
    expect(snap.strokes.length).toBe(1);

    // Veli boşluksuz "galatakulesi" ile doğru bilir, ardından Ayşe bilir -> TURN_RESULT
    clockMs += 10_000;
    const turnResultPromise = waitForEvent<GamePublicStatePayload<DrawGamePublicState>>(
      s1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'TURN_RESULT',
    );
    const g1 = await emitAck<undefined>(s2New, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_GUESS', text: 'galatakulesi' },
    });
    expect(g1.ok).toBe(true);
    const g2 = await emitAck<undefined>(s3, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SUBMIT_GUESS', text: 'Galata Kulesi' },
    });
    expect(g2.ok).toBe(true);

    const turnResult = await turnResultPromise;
    expect(turnResult.state.turnResult?.word).toBe('Galata Kulesi');
    expect(turnResult.state.players.find((p) => p.id === hostRes.data.playerId)?.score).toBe(80);
    expect(turnResult.state.players.find((p) => p.id === j2.data.playerId)?.score).toBeGreaterThan(
      100,
    );
  });
});
