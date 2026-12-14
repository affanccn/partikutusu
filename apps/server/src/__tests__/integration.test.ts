import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type PublicRoomState,
  type ReconnectRoomAckData,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
} from '@parti/shared';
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

describe('Socket.io entegrasyon testi (3 oyuncu)', () => {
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

  it('3 oyuncu oda kurar/katılır, biri kopup geri döner, host devredilir ve gizli oyun state ayrımı çalışır', async () => {
    app = createAppServer({
      port: 0,
      reconnectGraceMs: 5_000,
      emptyRoomTtlMs: 30_000,
    });
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const ali = await connectClient(url);
    const veli = await connectClient(url);
    const ayse = await connectClient(url);
    sockets.push(ali, veli, ayse);

    // 1. Ali oda kurar
    const createRes = await emitAck<CreateOrJoinRoomAckData>(ali, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ali',
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) {
      return;
    }
    const { roomCode } = createRes.data;

    // 2. Veli ve Ayşe odaya katılır
    const veliJoin = await emitAck<CreateOrJoinRoomAckData>(veli, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Veli',
    });
    const ayseJoin = await emitAck<CreateOrJoinRoomAckData>(ayse, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Ayşe',
    });
    expect(veliJoin.ok).toBe(true);
    expect(ayseJoin.ok).toBe(true);
    if (!veliJoin.ok || !ayseJoin.ok) {
      return;
    }

    // 3. Veli bağlantıyı koparır -> Ali onu çevrimdışı görür
    const offlineNotice = waitForEvent<PublicRoomState>(
      ali,
      SERVER_EVENTS.ROOM_STATE,
      (state) => state.players.find((p) => p.id === veliJoin.data.playerId)?.isConnected === false,
    );
    veli.disconnect();
    const stateWhenOffline = await offlineNotice;
    expect(stateWhenOffline.players).toHaveLength(3);

    // 4. Veli yeni bir socket ile reconnect olur -> tekrar çevrimiçi görünür
    const veliReconnected = await connectClient(url);
    sockets.push(veliReconnected);

    const onlineNotice = waitForEvent<PublicRoomState>(
      ali,
      SERVER_EVENTS.ROOM_STATE,
      (state) => state.players.find((p) => p.id === veliJoin.data.playerId)?.isConnected === true,
    );
    const reconnectRes = await emitAck<ReconnectRoomAckData>(
      veliReconnected,
      CLIENT_EVENTS.ROOM_RECONNECT,
      {
        roomCode,
        playerId: veliJoin.data.playerId,
        sessionToken: veliJoin.data.sessionToken,
      },
    );
    expect(reconnectRes.ok).toBe(true);
    await onlineNotice;

    // 5. Ali (host) odadan ayrılır -> hostluk Veli'ye devredilir
    const hostTransferNotice = waitForEvent<PublicRoomState>(
      veliReconnected,
      SERVER_EVENTS.ROOM_STATE,
      (state) => state.hostPlayerId === veliJoin.data.playerId,
    );
    const leaveRes = await emitAck<undefined>(ali, CLIENT_EVENTS.ROOM_LEAVE, {});
    expect(leaveRes.ok).toBe(true);
    const transferredState = await hostTransferNotice;
    expect(transferredState.players).toHaveLength(2);

    // 6. Ayşe hazır verir, yeni host Veli dummy oyunu başlatır
    await emitAck<undefined>(ayse, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });

    const veliPubPromise = waitForEvent<GamePublicStatePayload<SecretCounterPublicState>>(
      veliReconnected,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
    );
    const aysePubPromise = waitForEvent<GamePublicStatePayload<SecretCounterPublicState>>(
      ayse,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
    );
    const veliPrivPromise = waitForEvent<GamePrivateStatePayload<SecretCounterPrivateState>>(
      veliReconnected,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
    );
    const aysePrivPromise = waitForEvent<GamePrivateStatePayload<SecretCounterPrivateState>>(
      ayse,
      SERVER_EVENTS.GAME_PRIVATE_STATE,
    );

    const startRes = await emitAck<undefined>(veliReconnected, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);

    const [veliPub, aysePub, veliPriv, aysePriv] = await Promise.all([
      veliPubPromise,
      aysePubPromise,
      veliPrivPromise,
      aysePrivPromise,
    ]);

    expect(veliPub.state.sharedCounter).toBe(0);
    expect(aysePub.state.sharedCounter).toBe(0);
    expect('secretsByPlayerId' in veliPub.state).toBe(false);
    expect(veliPriv.state.secretNumber).toBeGreaterThanOrEqual(1);
    expect(aysePriv.state.secretNumber).toBeGreaterThanOrEqual(1);

    // 7. Veli INCREMENT hamlesi yapar -> ikisi de sharedCounter: 1 görür
    const updatedForAyse = waitForEvent<GamePublicStatePayload<SecretCounterPublicState>>(
      ayse,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (payload) => payload.state.sharedCounter === 1,
    );
    const actionRes = await emitAck<undefined>(veliReconnected, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'INCREMENT' },
    });
    expect(actionRes.ok).toBe(true);
    const synced = await updatedForAyse;
    expect(synced.state.lastAction?.nickname).toBe('Veli');
  });
});
