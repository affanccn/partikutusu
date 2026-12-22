import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  ERROR_CODES,
  SERVER_EVENTS,
  resolveServerUrl,
  type AckResponse,
  type CreateOrJoinRoomAckData,
} from '@parti/shared';
import { AbuseGuard } from '../abuseGuard';
import { extractClientIp } from '../clientIp';
import { loadConfig, parseServerEnv } from '../config';
import { isOriginAllowed } from '../cors';
import { createLogger } from '../logger';
import { createDefaultGameRegistry } from '../games/registry';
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

describe('Üretim hazırlığı, güvenlik ve dayanıklılık testleri', () => {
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

  it('env doğrulama eksik/hatalı değerleri ve üretimde joker CORS kullanımını reddeder', () => {
    // Hatalı port
    expect(() => parseServerEnv({ PORT: 'abc' })).toThrowError();
    expect(() => parseServerEnv({ PORT: '70000' })).toThrowError();

    // Üretimde ALLOWED_ORIGINS boş olamaz
    expect(() => parseServerEnv({ NODE_ENV: 'production' })).toThrowError(/ALLOWED_ORIGINS/);

    // Üretimde joker (*) yasaktır
    expect(() => parseServerEnv({ NODE_ENV: 'production', ALLOWED_ORIGINS: '*' })).toThrowError(
      /joker/,
    );

    // Geçersiz URL reddedilir
    expect(() =>
      parseServerEnv({ NODE_ENV: 'production', ALLOWED_ORIGINS: 'not-a-url' }),
    ).toThrowError();

    // ALLOW_VERCEL_PREVIEWS=true iken prefix zorunludur
    expect(() =>
      parseServerEnv({
        NODE_ENV: 'production',
        ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
        ALLOW_VERCEL_PREVIEWS: 'true',
      }),
    ).toThrowError(/VERCEL_PROJECT_PREFIX/);

    // Geçerli üretim env doğrulaması
    const validProd = parseServerEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app/, https://oyun.ornek.com',
      ALLOW_VERCEL_PREVIEWS: 'true',
      VERCEL_PROJECT_PREFIX: 'partikutusu',
      GIT_SHA: 'abcdef1234567890',
    });
    expect(validProd.isProduction).toBe(true);
    expect(validProd.port).toBe(8080);
    expect(validProd.allowedOrigins).toEqual([
      'https://partikutusu.vercel.app',
      'https://oyun.ornek.com',
    ]);
    expect(validProd.trustProxyHops).toBe(1);
    expect(validProd.version).toBe('abcdef123456');
  });

  it('CORS origin eşleştirme tam eşleşmeyi, joker yasağını ve Vercel preview desenini uygular', () => {
    const prodConfig = {
      allowedOrigins: ['https://partikutusu.vercel.app', '*'],
      allowVercelPreviews: true,
      vercelProjectPrefix: 'partikutusu',
      isProduction: true,
    };

    expect(isOriginAllowed(undefined, prodConfig)).toBe(true);
    expect(isOriginAllowed('https://partikutusu.vercel.app', prodConfig)).toBe(true);
    expect(isOriginAllowed('https://partikutusu-git-main-team.vercel.app', prodConfig)).toBe(true);
    expect(isOriginAllowed('https://baska-proje.vercel.app', prodConfig)).toBe(false);
    expect(isOriginAllowed('http://partikutusu-preview.vercel.app', prodConfig)).toBe(false);
    expect(isOriginAllowed('https://kotu-site.com', prodConfig)).toBe(false);

    // Geliştirmede joker izni ve yerel Wi-Fi LAN adresleri çalışabilir, üretimde LAN reddedilir
    expect(
      isOriginAllowed('https://herhangi.example.com', {
        allowedOrigins: ['*'],
        allowVercelPreviews: false,
        vercelProjectPrefix: '',
        isProduction: false,
      }),
    ).toBe(true);

    const devLanConfig = {
      allowedOrigins: ['http://localhost:3000'],
      allowVercelPreviews: false,
      vercelProjectPrefix: '',
      isProduction: false,
    };
    expect(isOriginAllowed('http://10.5.4.93:3000', devLanConfig)).toBe(true);
    expect(isOriginAllowed('http://192.168.1.42:3000', devLanConfig)).toBe(true);
    expect(isOriginAllowed('http://172.20.10.2:3000', devLanConfig)).toBe(true);
    expect(isOriginAllowed('http://10.5.4.93:3000', prodConfig)).toBe(false);
    expect(isOriginAllowed('http://192.168.1.42:3000', prodConfig)).toBe(false);
  });

  it('extractClientIp trustProxyHops ayarına göre sahte X-Forwarded-For başlığını yok sayar', () => {
    expect(
      extractClientIp({
        forwardedFor: '9.9.9.9, 1.2.3.4',
        remoteAddress: '::ffff:10.0.0.5',
        trustProxyHops: 0,
      }),
    ).toBe('10.0.0.5');

    // Sağdan 1 proxy atlanınca spoofing (9.9.9.9) elenir, gerçek peer (1.2.3.4) alınır
    expect(
      extractClientIp({
        forwardedFor: '9.9.9.9, 1.2.3.4',
        remoteAddress: '10.0.0.5',
        trustProxyHops: 1,
      }),
    ).toBe('1.2.3.4');

    expect(
      extractClientIp({
        forwardedFor: '9.9.9.9, 1.2.3.4, 172.16.0.2',
        remoteAddress: '10.0.0.5',
        trustProxyHops: 2,
      }),
    ).toBe('1.2.3.4');
  });

  it('AbuseGuard ve RoomService IP oda kurma, bağlantı, başarısız katılma ve sunucu kapasite limitlerini uygular', async () => {
    const guard = new AbuseGuard({
      maxConnectionsPerIp: 2,
      roomCreateMax: 2,
      roomCreateWindowMs: 60_000,
      failedJoinMax: 3,
      failedJoinWindowMs: 60_000,
    });

    // IP başına eşzamanlı bağlantı limiti (2)
    expect(guard.onConnect('1.1.1.1')).toBe(true);
    expect(guard.onConnect('1.1.1.1')).toBe(true);
    expect(guard.onConnect('1.1.1.1')).toBe(false);
    guard.onDisconnect('1.1.1.1');
    expect(guard.onConnect('1.1.1.1')).toBe(true);

    // IP başına oda kurma limiti
    expect(guard.consumeRoomCreate('1.1.1.1', 1000)).toBe(true);
    expect(guard.consumeRoomCreate('1.1.1.1', 2000)).toBe(true);
    expect(guard.consumeRoomCreate('1.1.1.1', 3000)).toBe(false);
    expect(guard.consumeRoomCreate('1.1.1.1', 65_000)).toBe(true);

    // Başarısız katılma limiti
    expect(guard.isJoinBlocked('2.2.2.2', 1000)).toBe(false);
    guard.recordFailedJoin('2.2.2.2', 1000);
    guard.recordFailedJoin('2.2.2.2', 2000);
    guard.recordFailedJoin('2.2.2.2', 3000);
    expect(guard.isJoinBlocked('2.2.2.2', 4000)).toBe(true);
    expect(guard.isJoinBlocked('2.2.2.2', 65_000)).toBe(false);

    // Sunucu geneli MAX_ROOMS ve MAX_TOTAL_PLAYERS sınırları
    const service = new RoomService(
      createDefaultGameRegistry(),
      loadConfig({ maxRooms: 1, maxTotalPlayers: 2 }),
    );
    servicesToDestroy.push(service);

    const r1 = service.createRoom('Ali', 's1');
    expect(() => service.createRoom('Veli', 's2')).toThrowError(AppError);
    service.joinRoom(r1.roomCode, 'Veli', 's2');
    expect(() => service.joinRoom(r1.roomCode, 'Ayşe', 's3')).toThrowError(AppError);

    // Socket.io üzerinden bağlantı, oda kurma ve hatalı join koruması
    const app = createAppServer({
      port: 0,
      maxConnectionsPerIp: 2,
      ipRoomCreateMax: 1,
      ipFailedJoinMax: 2,
    });
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const c1 = await connectClient(url);
    const c2 = await connectClient(url);
    socketsToDisconnect.push(c1, c2);

    // 3. bağlantı TOO_MANY_CONNECTIONS ile reddedilir
    const c3 = createClient(url, { transports: ['websocket'], reconnection: false });
    socketsToDisconnect.push(c3);
    const errPayload = await new Promise<{ code: string }>((resolve) => {
      c3.once(SERVER_EVENTS.SERVER_ERROR, resolve);
    });
    expect(errPayload.code).toBe(ERROR_CODES.TOO_MANY_CONNECTIONS);

    // IP başına oda kurma limiti (1)
    const create1 = await emitAck<CreateOrJoinRoomAckData>(c1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ali',
    });
    expect(create1.ok).toBe(true);
    const create2 = await emitAck<CreateOrJoinRoomAckData>(c2, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Veli',
    });
    expect(create2.ok).toBe(false);
    if (!create2.ok) {
      expect(create2.error.code).toBe(ERROR_CODES.ROOM_CREATE_RATE_LIMITED);
    }

    // 2 hatalı oda kodu sonrası geçici katılma engeli
    await emitAck(c2, CLIENT_EVENTS.ROOM_JOIN, { roomCode: '9999', nickname: 'Veli' });
    await emitAck(c2, CLIENT_EVENTS.ROOM_JOIN, { roomCode: '9998', nickname: 'Veli' });
    const blockedJoin = await emitAck(c2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode: '9997',
      nickname: 'Veli',
    });
    expect(blockedJoin.ok).toBe(false);
    if (!blockedJoin.ok) {
      expect(blockedJoin.error.code).toBe(ERROR_CODES.JOIN_ATTEMPT_RATE_LIMITED);
    }
  });

  it('/health çıktısı kişisel veri sızdırmaz ve graceful shutdown tüm zamanlayıcıları temizler', async () => {
    const app = createAppServer({
      port: 0,
      version: 'sha-test-123',
      allowedOrigins: ['https://partikutusu.vercel.app'],
    });
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const c1 = await connectClient(url);
    socketsToDisconnect.push(c1);

    const created = await emitAck<CreateOrJoinRoomAckData>(c1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'GizliTakmaAd',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const healthRes = await fetch(`${url}/health`);
    expect(healthRes.status).toBe(200);
    const rawHealth = await healthRes.text();
    const parsedHealth = JSON.parse(rawHealth) as {
      status: string;
      uptimeSec: number;
      roomCount: number;
      playerCount: number;
      version: string;
    };

    expect(parsedHealth.status).toBe('ok');
    expect(typeof parsedHealth.uptimeSec).toBe('number');
    expect(parsedHealth.roomCount).toBe(1);
    expect(parsedHealth.playerCount).toBe(1);
    expect(parsedHealth.version).toBe('sha-test-123');

    // Hiçbir kişisel veri / token / oda kodu yok
    expect(rawHealth).not.toContain('GizliTakmaAd');
    expect(rawHealth).not.toContain(created.data.sessionToken);
    expect(rawHealth).not.toContain(created.data.roomCode);

    // Graceful shutdown: server:shuttingDown yayını ve zamanlayıcı temizliği
    const shutDownPromise = new Promise<{ message: string }>((resolve) => {
      c1.once(SERVER_EVENTS.SERVER_SHUTTING_DOWN, resolve);
    });

    await app.close({ notifyClients: true, timeoutMs: 2_000 });
    appsToClose.pop();

    const shutPayload = await shutDownPromise;
    expect(shutPayload.message).toBeTruthy();
    const roomAfterClose = app.roomService.getRoom(created.data.roomCode);
    expect(roomAfterClose?.emptyRoomTimer).toBeNull();
    expect(roomAfterClose?.gameTickTimer).toBeNull();
  });

  it('istemci tarafı adres türetme geliştirme ve üretim kurallarını doğrular ve logger JSON yazar', () => {
    // Geliştirme: değişken yoksa hostname + porttan türetir
    const devAuto = resolveServerUrl({
      envUrl: undefined,
      nodeEnv: 'development',
      hostname: '192.168.1.42',
      pageProtocol: 'http:',
      defaultDevPort: 4000,
    });
    expect(devAuto).toEqual({
      ok: true,
      url: 'http://192.168.1.42:4000',
      mixedContentWarning: null,
    });

    // Üretim: değişken yoksa açık hata döner (localhost'a düşmez!)
    const prodMissing = resolveServerUrl({
      envUrl: '',
      nodeEnv: 'production',
      hostname: 'partikutusu.vercel.app',
    });
    expect(prodMissing.ok).toBe(false);
    if (!prodMissing.ok) {
      expect(prodMissing.error).toContain('NEXT_PUBLIC_SERVER_URL');
    }

    // Üretim: http:// verilirse mixed content uyarısı döner
    const prodHttp = resolveServerUrl({
      envUrl: 'http://api.example.com/',
      nodeEnv: 'production',
    });
    expect(prodHttp.ok).toBe(true);
    if (prodHttp.ok) {
      expect(prodHttp.url).toBe('http://api.example.com');
      expect(prodHttp.mixedContentWarning).toBeTruthy();
    }

    // Üretim: geçerli https:// uyarı vermez
    const prodHttps = resolveServerUrl({
      envUrl: 'https://api.example.com/',
      nodeEnv: 'production',
    });
    expect(prodHttps).toEqual({
      ok: true,
      url: 'https://api.example.com',
      mixedContentWarning: null,
    });

    // Yapılandırılmış JSON logger çıktısı
    const lines: string[] = [];
    const testLogger = createLogger({ silent: false, sink: (line) => lines.push(line) });
    testLogger.info('room_created', { roomCode: '1234', playerCount: 1 });
    expect(lines).toHaveLength(1);
    const parsedLog = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(parsedLog.level).toBe('info');
    expect(parsedLog.event).toBe('room_created');
    expect(parsedLog.roomCode).toBe('1234');
  });
});
