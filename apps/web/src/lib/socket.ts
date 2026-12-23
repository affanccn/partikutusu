import {
  ERROR_CODES,
  resolveServerUrl,
  type AckResponse,
  type ServerUrlResolution,
} from '@parti/shared';
import { io, type Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;
let cachedResolution: ServerUrlResolution | null = null;

export function getServerUrlResolution(): ServerUrlResolution {
  if (!cachedResolution || typeof window !== 'undefined') {
    cachedResolution = resolveServerUrl({
      envUrl: process.env.NEXT_PUBLIC_SERVER_URL,
      nodeEnv: process.env.NODE_ENV,
      hostname: typeof window !== 'undefined' ? window.location.hostname : undefined,
      pageProtocol: typeof window !== 'undefined' ? window.location.protocol : undefined,
      defaultDevPort: process.env.NEXT_PUBLIC_SERVER_PORT ?? 4000,
    });
  }
  return cachedResolution;
}

export function getSocket(): Socket | null {
  const resolution = getServerUrlResolution();
  if (!resolution.ok) {
    return null;
  }

  if (!socketInstance) {
    socketInstance = io(resolution.url, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 5_000,
      randomizationFactor: 0.3,
      timeout: 20_000,
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      upgrade: true,
    });
  }
  return socketInstance;
}

export function forceReconnectNow(): void {
  const socket = getSocket();
  if (!socket) {
    return;
  }
  if (!socket.connected) {
    socket.connect();
  }
}

function ensureConnected(socket: Socket, timeoutMs: number): Promise<boolean> {
  if (socket.connected) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off('connect', onConnect);
      resolve(false);
    }, timeoutMs);

    const onConnect = () => {
      clearTimeout(timer);
      resolve(true);
    };

    socket.once('connect', onConnect);
    if (!socket.active) {
      socket.connect();
    }
  });
}

export async function emitWithAck<T = undefined>(
  event: string,
  payload?: unknown,
  timeoutMs = 8_000,
): Promise<AckResponse<T>> {
  const resolution = getServerUrlResolution();
  if (!resolution.ok) {
    return {
      ok: false,
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: resolution.error,
      },
    };
  }

  const socket = getSocket();
  if (!socket) {
    return {
      ok: false,
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'Sunucu bağlantısı oluşturulamadı.',
      },
    };
  }

  const connected = await ensureConnected(socket, Math.min(timeoutMs, 10_000));
  if (!connected) {
    return {
      ok: false,
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'Sunucuya bağlanılamadı. Lütfen internet bağlantını kontrol et.',
      },
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({
          ok: false,
          error: {
            code: ERROR_CODES.INTERNAL_ERROR,
            message: 'Sunucu yanıt vermedi. Lütfen tekrar dene.',
          },
        });
      }
    }, timeoutMs);

    const onAck = (response: AckResponse<T>) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(response);
      }
    };

    if (payload === undefined) {
      socket.emit(event, onAck);
    } else {
      socket.emit(event, payload, onAck);
    }
  });
}
