import {
  CLIENT_EVENTS,
  SECRET_COUNTER_GAME_ID,
  SERVER_EVENTS,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type SecretCounterPrivateState,
} from '@parti/shared';
import { io as createClient, type Socket } from 'socket.io-client';

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: false,
      timeout: 15_000,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error(`Socket bağlantı zaman aşımı (${url})`));
    }, 16_000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Ack zaman aşımı: ${event}`));
    }, 10_000);

    const cb = (res: AckResponse<T>) => {
      clearTimeout(timer);
      resolve(res);
    };

    if (payload === undefined) {
      socket.emit(event, cb);
    } else {
      socket.emit(event, payload, cb);
    }
  });
}

function waitForPrivateState(
  socket: Socket,
  predicate: (payload: GamePrivateStatePayload<SecretCounterPrivateState>) => boolean,
): Promise<GamePrivateStatePayload<SecretCounterPrivateState>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
      reject(new Error('GAME_PRIVATE_STATE zaman aşımına uğradı'));
    }, 10_000);

    const listener = (payload: GamePrivateStatePayload<SecretCounterPrivateState>) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
        resolve(payload);
      }
    };

    socket.on(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
  });
}

async function runSmoke(rawUrl: string): Promise<void> {
  const baseUrl = rawUrl.trim().replace(/\/+$/, '');
  console.log(`[smoke] Hedef sunucu: ${baseUrl}`);

  // 1. /health kontrolü
  const healthRes = await fetch(`${baseUrl}/health`);
  if (!healthRes.ok) {
    throw new Error(`/health başarısız oldu: HTTP ${healthRes.status}`);
  }
  const health = (await healthRes.json()) as {
    status?: string;
    uptimeSec?: number;
    roomCount?: number;
    playerCount?: number;
    version?: string;
  };
  if (health.status !== 'ok') {
    throw new Error(`/health beklenen status="ok" dönmedi: ${JSON.stringify(health)}`);
  }
  console.log('[smoke] /health OK:', health);

  let c1: Socket | null = null;
  let c2: Socket | null = null;

  try {
    c1 = await connectClient(baseUrl);
    c2 = await connectClient(baseUrl);

    // 2. İki sahte oyuncuyla oda kur ve katıl
    const createRes = await emitAck<CreateOrJoinRoomAckData>(c1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'SmokeHost',
    });
    if (!createRes.ok) {
      throw new Error(`Oda kurulamadı: ${createRes.error.message}`);
    }
    const roomCode = createRes.data.roomCode;

    const joinRes = await emitAck<CreateOrJoinRoomAckData>(c2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'SmokeGuest',
    });
    if (!joinRes.ok) {
      throw new Error(`Odaya katılınamadı: ${joinRes.error.message}`);
    }
    console.log(`[smoke] Oda kuruldu ve 2 oyuncu katıldı: ${roomCode}`);

    // 3. secret-counter başlat ve gizli state + aksiyon doğrula
    const selRes = await emitAck(c1, CLIENT_EVENTS.LOBBY_SELECT_GAME, {
      gameId: SECRET_COUNTER_GAME_ID,
    });
    if (!selRes.ok) throw new Error(`Oyun seçilemedi: ${selRes.error.message}`);

    const readyRes = await emitAck(c2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    if (!readyRes.ok) throw new Error(`Hazır işaretlenemedi: ${readyRes.error.message}`);

    const priv1Promise = waitForPrivateState(
      c1,
      (p) => p.gameId === SECRET_COUNTER_GAME_ID && typeof p.state?.secretNumber === 'number',
    );
    const priv2Promise = waitForPrivateState(
      c2,
      (p) => p.gameId === SECRET_COUNTER_GAME_ID && typeof p.state?.secretNumber === 'number',
    );

    const startRes = await emitAck(c1, CLIENT_EVENTS.GAME_START, {});
    if (!startRes.ok) throw new Error(`Oyun başlatılamadı: ${startRes.error.message}`);

    const [priv1, priv2] = await Promise.all([priv1Promise, priv2Promise]);
    if (
      typeof priv1.state.secretNumber !== 'number' ||
      typeof priv2.state.secretNumber !== 'number'
    ) {
      throw new Error('Gizli sayılar oyunculara iletilmedi.');
    }

    // 4. 20 kez ack RTT ölçümü (secret-counter aksiyonları üzerinden)
    const rtts: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const t0 = performance.now();
      const actRes = await emitAck(c1, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: i % 2 === 0 ? 'INCREMENT' : 'DECREMENT' },
      });
      const dt = performance.now() - t0;
      if (!actRes.ok) {
        throw new Error(`Aksiyon #${i + 1} başarısız: ${actRes.error.message}`);
      }
      rtts.push(dt);
    }

    const sorted = [...rtts].sort((a, b) => a - b);
    const avg = rtts.reduce((acc, v) => acc + v, 0) / rtts.length;
    const max = sorted[sorted.length - 1] ?? 0;
    const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    const p95 = sorted[p95Index] ?? 0;

    console.log(
      `[smoke] 20x Ack RTT (ms) -> ort: ${avg.toFixed(1)} ms | p95: ${p95.toFixed(1)} ms | maks: ${max.toFixed(1)} ms`,
    );

    // 5. Temizlik: odadan çık
    await emitAck(c2, CLIENT_EVENTS.ROOM_LEAVE, {});
    await emitAck(c1, CLIENT_EVENTS.ROOM_LEAVE, {});
    console.log('[smoke] Duman testi başarıyla tamamlandı.');
  } finally {
    c2?.disconnect();
    c1?.disconnect();
  }
}

const targetUrl = process.argv[2];
if (!targetUrl) {
  console.error('Kullanım: pnpm smoke <sunucu-url>  (Örn: pnpm smoke http://localhost:4000)');
  process.exit(1);
}

runSmoke(targetUrl).catch((error) => {
  console.error('[smoke] BAŞARISIZ:', error instanceof Error ? error.message : error);
  process.exit(1);
});
