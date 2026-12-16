import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  ERROR_CODES,
  PLAYER_COLOR_IDS,
  SERVER_EVENTS,
  SPY_GAME_ID,
  containsProfanity,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type ReconnectRoomAckData,
  type SpyGamePrivateState,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createBombGame } from '../games/bombGame';
import { createFaucetGame } from '../games/faucetGame';
import { createDefaultGameRegistry } from '../games/registry';
import { createTimingGame } from '../games/timingGame';
import { AppError, RoomService } from '../rooms/roomService';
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

const TEST_PLAYERS = [
  { id: 'p1', nickname: 'Ali', color: PLAYER_COLOR_IDS[0], isConnected: true },
  { id: 'p2', nickname: 'Bora', color: PLAYER_COLOR_IDS[1], isConnected: true },
];

describe('Tur 2: Dayanıklılık, güvenlik, zamanlama ve küfür filtresi testleri', () => {
  const appsToClose: AppServer[] = [];
  const socketsToDisconnect: Socket[] = [];
  const servicesToDestroy: RoomService[] = [];

  afterEach(async () => {
    while (socketsToDisconnect.length > 0) {
      const s = socketsToDisconnect.pop();
      if (s?.connected) {
        s.disconnect();
      }
    }
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
    while (appsToClose.length > 0) {
      await appsToClose.pop()?.close({ notifyClients: false });
    }
  });

  it('oyun ortasında bağlantısı kopan oyuncu aynı oturumla public/private state ile geri döner', async () => {
    const app = createAppServer(
      loadConfig({
        port: 0,
        reconnectGraceMs: 60_000,
        emptyRoomTtlMs: 300_000,
        gameTickMs: 1_000,
      }),
    );
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    const s3 = await connectClient(url);
    socketsToDisconnect.push(s1, s2, s3);

    const createRes = await emitAck<CreateOrJoinRoomAckData>(s1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'HostAli',
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const roomCode = createRes.data.roomCode;

    const join2Res = await emitAck<CreateOrJoinRoomAckData>(s2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Veli',
    });
    const join3Res = await emitAck<CreateOrJoinRoomAckData>(s3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Can',
    });
    expect(join2Res.ok && join3Res.ok).toBe(true);
    if (!join2Res.ok || !join3Res.ok) return;

    await emitAck(s1, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: SPY_GAME_ID });
    await emitAck(s1, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(s2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(s3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });

    const p2PrivatePromise = new Promise<GamePrivateStatePayload>((resolve) => {
      s2.once(SERVER_EVENTS.GAME_PRIVATE_STATE, resolve);
    });

    const startRes = await emitAck(s1, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);

    const initialP2Private = await p2PrivatePromise;
    expect(initialP2Private.gameId).toBe(SPY_GAME_ID);
    const initialSpyState = initialP2Private.state as SpyGamePrivateState;

    // Oyunun ortasında s2 bağlantıyı koparır
    s2.disconnect();
    await new Promise((r) => setTimeout(r, 40));

    // Yeni soketle aynı oturum kimliği üzerinden reconnect
    const s2Reconnected = await connectClient(url);
    socketsToDisconnect.push(s2Reconnected);
    const recRes = await emitAck<ReconnectRoomAckData>(
      s2Reconnected,
      CLIENT_EVENTS.ROOM_RECONNECT,
      {
        roomCode,
        playerId: join2Res.data.playerId,
        sessionToken: join2Res.data.sessionToken,
      },
    );

    expect(recRes.ok).toBe(true);
    if (!recRes.ok) return;
    expect(recRes.data.room.phase).toBe('playing');
    expect(recRes.data.room.players.find((p) => p.id === join2Res.data.playerId)?.isConnected).toBe(
      true,
    );
    expect(recRes.data.gamePublic?.gameId).toBe(SPY_GAME_ID);
    expect(recRes.data.gamePrivate?.gameId).toBe(SPY_GAME_ID);
    const restoredSpyState = recRes.data.gamePrivate?.state as SpyGamePrivateState;
    expect(restoredSpyState.isSpy).toBe(initialSpyState.isSpy);
    expect(restoredSpyState.location).toBe(initialSpyState.location);
  });

  it('atılan oyuncu sebebini görür ve aynı odaya tekrar katılamaz veya bağlanamaz', async () => {
    const app = createAppServer(loadConfig({ port: 0 }));
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    socketsToDisconnect.push(s1, s2);

    const createRes = await emitAck<CreateOrJoinRoomAckData>(s1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Host',
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const roomCode = createRes.data.roomCode;

    const joinRes = await emitAck<CreateOrJoinRoomAckData>(s2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Bora',
    });
    expect(joinRes.ok).toBe(true);
    if (!joinRes.ok) return;

    const kickedPromise = new Promise<{ reason: string }>((resolve) => {
      s2.once(SERVER_EVENTS.ROOM_KICKED, resolve);
    });

    const kickRes = await emitAck(s1, CLIENT_EVENTS.LOBBY_KICK, {
      targetPlayerId: joinRes.data.playerId,
    });
    expect(kickRes.ok).toBe(true);
    const kickedPayload = await kickedPromise;
    expect(kickedPayload.reason).toContain('çıkarıldın');

    // 1) Eski kimlikle reconnect reddedilmeli
    const recRes = await emitAck(s2, CLIENT_EVENTS.ROOM_RECONNECT, {
      roomCode,
      playerId: joinRes.data.playerId,
      sessionToken: joinRes.data.sessionToken,
    });
    expect(recRes.ok).toBe(false);
    if (!recRes.ok) {
      expect(recRes.error.code).toBe(ERROR_CODES.KICKED_FROM_ROOM);
    }

    // 2) Aynı açık soketten farklı takma adla bile tekrar katılım reddedilmeli
    const rejoinSameSocket = await emitAck(s2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Başkaİsim',
    });
    expect(rejoinSameSocket.ok).toBe(false);
    if (!rejoinSameSocket.ok) {
      expect(rejoinSameSocket.error.code).toBe(ERROR_CODES.KICKED_FROM_ROOM);
    }

    // 3) Yeni soketten aynı normalize takma adla tekrar katılım reddedilmeli
    const s3 = await connectClient(url);
    socketsToDisconnect.push(s3);
    const rejoinSameNick = await emitAck(s3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: '  bOrA  ',
    });
    expect(rejoinSameNick.ok).toBe(false);
    if (!rejoinSameNick.ok) {
      expect(rejoinSameNick.error.code).toBe(ERROR_CODES.KICKED_FROM_ROOM);
    }

    // 4) Masum arkadaş katılabilmeli
    const innocentJoin = await emitAck(s3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Deniz',
    });
    expect(innocentJoin.ok).toBe(true);
  });

  it('oda kodu brute-force koruması ROOM_RECONNECT denemelerini de sınırlar', async () => {
    const app = createAppServer(
      loadConfig({
        port: 0,
        ipFailedJoinMax: 3,
        ipFailedJoinWindowMs: 60_000,
      }),
    );
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const s1 = await connectClient(url);
    socketsToDisconnect.push(s1);

    for (let i = 0; i < 3; i += 1) {
      const res = await emitAck(s1, CLIENT_EVENTS.ROOM_RECONNECT, {
        roomCode: `${1000 + i}`,
        playerId: 'missing-player',
        sessionToken: 'a'.repeat(24),
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe(ERROR_CODES.ROOM_NOT_FOUND);
      }
    }

    const blocked = await emitAck(s1, CLIENT_EVENTS.ROOM_RECONNECT, {
      roomCode: '9999',
      playerId: 'missing-player',
      sessionToken: 'a'.repeat(24),
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.code).toBe(ERROR_CODES.JOIN_ATTEMPT_RATE_LIMITED);
    }
  });

  it('canlı bot ekleme host yetkisi, oda/sunucu kapasitesi ve oyun fazı sınırlarına uyar', () => {
    const prodConfig = loadConfig({
      nodeEnv: 'production',
      isProduction: true,
      maxTotalPlayers: 3,
      allowedOrigins: ['https://partikutusu.vercel.app'],
    });
    const prodService = new RoomService(createDefaultGameRegistry(), prodConfig);
    servicesToDestroy.push(prodService);

    const created = prodService.createRoom('Host', 's1');
    prodService.joinRoom(created.roomCode, 'Misafir', 's2');

    // Host olmayan bot ekleyemez veya silemez
    expect(() => prodService.addDevBot('s2')).toThrowError(AppError);
    expect(() => prodService.removeDevBots('s2')).toThrowError(AppError);

    // maxTotalPlayers = 3 olduğundan host yalnızca 1 bot ekleyebilir, ikincide kapasite hatası alır
    prodService.addDevBot('s1', 2);
    expect(prodService.getPublicRoomState(created.roomCode)?.players).toHaveLength(3);
    expect(() => prodService.addDevBot('s1', 1)).toThrowError(AppError);

    // Oyun başladıktan sonra bot ekleme/silme yasaktır
    prodService.setReady('s1', true);
    prodService.setReady('s2', true);
    prodService.startGame('s1');
    expect(() => prodService.addDevBot('s1')).toThrowError(AppError);
    expect(() => prodService.removeDevBots('s1')).toThrowError(AppError);
  });

  it('küfür filtresi masum Türkçe isim ve kelimelerde yanlış pozitif üretmez', () => {
    const safeWords = [
      'Hamit',
      'Sevgi',
      'Amasya',
      'Sikke',
      'Sıkı',
      'Emre',
      'Deniz',
      'Gamze',
      'Mert',
      'Bora',
      'Kahraman',
      'Çiçek',
    ];
    for (const word of safeWords) {
      expect(containsProfanity(word), `${word} yanlış engellendi`).toBe(false);
    }

    expect(containsProfanity('küfürlü orospu')).toBe(true);
    expect(containsProfanity('aptal siktir')).toBe(true);
  });

  it('zamanlama oyunları istemci zaman damgasını yoksayar, yalnızca sunucu saatini kullanır', () => {
    // 1. Dakik (TimingGame)
    let serverNow = 10_000;
    const timing = createTimingGame({ now: () => serverNow, rng: () => 0.25 });
    let timingState = timing.createInitialState(TEST_PLAYERS);
    serverNow += 3_000; // 3 sn geri sayım tamam
    timingState = timing.onTick!(timingState, 3_000);
    expect(timingState.phase).toBe('RUNNING');

    serverNow += 2_750; // Sunucuda geçen gerçek süre = 2750 ms
    const stopRes = timing.handleAction(timingState, 'p1', {
      type: 'STOP',
      elapsedMs: 5_000, // İstemci sahte zaman gönderse bile
      clientTimestamp: 123,
    } as never);
    expect(stopRes.ok).toBe(true);
    if (stopRes.ok) {
      expect(stopRes.state.elapsedByPlayerId.p1).toBe(2_750);
    }

    // 2. Musluk (FaucetGame)
    let faucetNow = 20_000;
    const faucet = createFaucetGame({ now: () => faucetNow, rng: () => 0.1 });
    let faucetState = faucet.createInitialState(TEST_PLAYERS);
    const pourStart = faucet.handleAction(faucetState, 'p1', { type: 'START_POUR' });
    expect(pourStart.ok).toBe(true);
    if (!pourStart.ok) return;
    faucetState = pourStart.state;

    faucetNow += 1_450; // Gerçek sunucu akış süresi = 1450 ms
    const pourStop = faucet.handleAction(faucetState, 'p1', {
      type: 'STOP_POUR',
      durationMs: 1,
    } as never);
    expect(pourStop.ok).toBe(true);
    if (pourStop.ok) {
      const expectedFillPercent = Number(((1_450 / faucetState.fillDurationMs) * 100).toFixed(1));
      expect(pourStop.state.resultByPlayerId.p1?.fillPercent).toBe(expectedFillPercent);
    }

    // 3. Bomba (BombGame) fitili sunucu saatinde patlar
    let bombNow = 50_000;
    const bomb = createBombGame({ now: () => bombNow, rng: () => 0.5 });
    let bombState = bomb.createInitialState(TEST_PLAYERS, { initialLives: 2, fuseSpeed: 'normal' });
    expect(bombState.phase).toBe('PLAYING');
    const holderId = bombState.currentHolderId!;
    const fuseEndsAt = bombState.fuseEndsAt!;
    expect(fuseEndsAt).toBeGreaterThan(bombNow);

    bombNow = fuseEndsAt - 100;
    expect(bomb.onTick!(bombState, 100).livesByPlayerId[holderId]).toBe(2);

    bombNow = fuseEndsAt + 10;
    bombState = bomb.onTick!(bombState, 110);
    expect(bombState.livesByPlayerId[holderId]).toBe(1);
    expect(bombState.lastEvent?.type).toBe('explosion');
  });
});
