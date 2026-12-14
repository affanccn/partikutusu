import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  DRAW_PALETTE,
  SERVER_EVENTS,
  TELEPHONE_GAME_ID,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamSnapshotPayload,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type TelephoneStreamSnapshot,
} from '@parti/shared';
import { GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
import { createTelephoneGame } from '../games/telephoneGame';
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
  timeoutMs = 4_000,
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

describe('Çizim Telefonu (telephone-game) entegrasyon testi (3 oyuncu)', () => {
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

  it('3 oyuncu kısa zincir oynar: ilk cümleler, relay olmadan çizim akışı, tahmin, REVEAL ve GAME_OVER doğrulanır', async () => {
    let clockMs = 1_000_000;
    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createTelephoneGame({
        nextInt: (min) => min,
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

    let relayedStreamCount = 0;
    for (const c of [c1, c2, c3]) {
      c.on(SERVER_EVENTS.GAME_STREAM, () => {
        relayedStreamCount += 1;
      });
    }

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
      gameId: TELEPHONE_GAME_ID,
    });
    await Promise.all([
      emitAck<undefined>(c2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
      emitAck<undefined>(c3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true }),
    ]);

    const startStatePromise = waitForEvent<GamePublicStatePayload<TelephoneGamePublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.gameId === TELEPHONE_GAME_ID && p.state.phase === 'WRITE_FIRST',
    );
    const startRes = await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_START, {
      settings: {
        chainLength: 'short',
        writeDurationSeconds: 30,
        drawDurationSeconds: 60,
      },
    });
    expect(startRes.ok).toBe(true);
    await startStatePromise;

    // 1. Adım (WRITE_FIRST): Herkes ilk cümleyi yazar -> DRAW'a geçer
    const drawPriv1 = waitForEvent<GamePrivateStatePayload<TelephoneGamePrivateState>>(
      c1,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
      (p) => p.state.taskKind === 'draw',
    );
    await Promise.all([
      emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Bisiklete binen kedi' },
      }),
      emitAck<undefined>(c2, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Güneş gözlüklü penguen' },
      }),
      emitAck<undefined>(c3, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Uzayda çay içen robot' },
      }),
    ]);
    const c1DrawPriv = await drawPriv1;
    expect(c1DrawPriv.state.sourceText).toBeTruthy();

    // 2. Adım (DRAW): Akışla çizim gönderilir (kimseye relay edilmemeli!)
    c1.emit(CLIENT_EVENTS.GAME_STREAM, {
      payload: {
        type: 'STROKE_START',
        stepId: 2,
        strokeId: 's-ali',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [
          { x: 100, y: 100 },
          { x: 300, y: 250 },
        ],
      },
    });
    c2.emit(CLIENT_EVENTS.GAME_STREAM, {
      payload: {
        type: 'STROKE_START',
        stepId: 2,
        strokeId: 's-veli',
        tool: 'pen',
        color: DRAW_PALETTE[1],
        size: 'lg',
        points: [{ x: 200, y: 200 }],
      },
    });
    c3.emit(CLIENT_EVENTS.GAME_STREAM, {
      payload: {
        type: 'STROKE_START',
        stepId: 2,
        strokeId: 's-ayse',
        tool: 'pen',
        color: DRAW_PALETTE[2],
        size: 'sm',
        points: [{ x: 400, y: 400 }],
      },
    });

    // onTick ile DRAW süresi dolduğunda GUESS'e geçilir ve her oyuncuya kendi step:3 snapshot'ı gelir
    const c1SnapPromise = waitForEvent<GameStreamSnapshotPayload<TelephoneStreamSnapshot>>(
      c1,
      SERVER_EVENTS.GAME_STREAM_SNAPSHOT,
      (p) => p.gameId === TELEPHONE_GAME_ID && p.snapshot.snapshotKey === 'step:3',
    );
    const c2SnapPromise = waitForEvent<GameStreamSnapshotPayload<TelephoneStreamSnapshot>>(
      c2,
      SERVER_EVENTS.GAME_STREAM_SNAPSHOT,
      (p) => p.gameId === TELEPHONE_GAME_ID && p.snapshot.snapshotKey === 'step:3',
    );
    const c3SnapPromise = waitForEvent<GameStreamSnapshotPayload<TelephoneStreamSnapshot>>(
      c3,
      SERVER_EVENTS.GAME_STREAM_SNAPSHOT,
      (p) => p.gameId === TELEPHONE_GAME_ID && p.snapshot.snapshotKey === 'step:3',
    );

    // Küçük bir bekleme ile stream'lerin işlenmesini sağla, sonra süreyi doldur
    await new Promise((r) => setTimeout(r, 80));
    expect(relayedStreamCount).toBe(0);
    clockMs += 60_000;

    const [s1, s2, s3] = await Promise.all([c1SnapPromise, c2SnapPromise, c3SnapPromise]);
    expect(s1.snapshot.mode).toBe('source');
    expect(s2.snapshot.mode).toBe('source');
    expect(s3.snapshot.mode).toBe('source');
    if (
      s1.snapshot.mode === 'source' &&
      s2.snapshot.mode === 'source' &&
      s3.snapshot.mode === 'source'
    ) {
      expect(s1.snapshot.strokes).toHaveLength(1);
      expect(s2.snapshot.strokes).toHaveLength(1);
      expect(s3.snapshot.strokes).toHaveLength(1);
    }

    // 3. Adım (GUESS): Herkes tahminini yazar -> REVEAL'a geçer
    const revealStartPromise = waitForEvent<GamePublicStatePayload<TelephoneGamePublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'REVEAL',
    );
    await Promise.all([
      emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Tahmin Ali' },
      }),
      emitAck<undefined>(c2, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Tahmin Veli' },
      }),
      emitAck<undefined>(c3, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'SUBMIT_TEXT', text: 'Tahmin Ayşe' },
      }),
    ]);
    await revealStartPromise;

    // REVEAL boyunca 3 zincir × 3 öğe = 9 öğe -> 8 NEXT_REVEAL ile son öğeye, 9. NEXT_REVEAL ile GAME_OVER'a ulaşır
    const gameOverPromise = waitForEvent<GamePublicStatePayload<TelephoneGamePublicState>>(
      c1,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'GAME_OVER',
    );
    for (let step = 0; step < 9; step += 1) {
      const nextRes = await emitAck<undefined>(c1, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'NEXT_REVEAL' },
      });
      expect(nextRes.ok).toBe(true);
    }

    const overPub = await gameOverPromise;
    expect(overPub.state.phase).toBe('GAME_OVER');
  });
});
