import { z } from 'zod';

export interface ServerConfig {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  host: string;
  port: number;
  allowedOrigins: string[];
  /** Geriye dönük test uyumluluğu için alias */
  corsOrigins: string[];
  allowVercelPreviews: boolean;
  vercelProjectPrefix: string;
  trustProxyHops: number;
  reconnectGraceMs: number;
  emptyRoomTtlMs: number;
  gameTickMs: number;
  rateLimitMaxEvents: number;
  rateLimitWindowMs: number;
  rateLimitBurst: number;
  streamRateLimitMaxEvents: number;
  streamRateLimitWindowMs: number;
  streamRateLimitBurst: number;
  socketPingIntervalMs: number;
  socketPingTimeoutMs: number;
  socketMaxHttpBufferBytes: number;
  maxRooms: number;
  maxTotalPlayers: number;
  maxConnectionsPerIp: number;
  ipRoomCreateMax: number;
  ipRoomCreateWindowMs: number;
  ipFailedJoinMax: number;
  ipFailedJoinWindowMs: number;
  enableKingdomWar: boolean;
  enablePirateIslands: boolean;
  sentryDsn?: string;
  version: string;
}

const intEnv = (fallback: number, min: number, max: number) =>
  z.preprocess(
    (val) => (val === undefined || val === '' ? fallback : val),
    z.coerce
      .number({ invalid_type_error: 'Sayısal ortam değişkeni geçersiz.' })
      .int('Tam sayı olmalıdır.')
      .min(min)
      .max(max),
  );

const boolEnv = (fallback: boolean) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === '') return fallback;
      if (val === 'true' || val === '1' || val === true) return true;
      if (val === 'false' || val === '0' || val === false) return false;
      return val;
    },
    z.boolean({ invalid_type_error: 'Mantıksal ortam değişkeni true/false olmalıdır.' }),
  );

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: intEnv(4000, 1, 65535),
  ALLOWED_ORIGINS: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  ALLOW_VERCEL_PREVIEWS: boolEnv(false),
  VERCEL_PROJECT_PREFIX: z.string().trim().default(''),
  TRUST_PROXY_HOPS: z.preprocess(
    (val) => (val === undefined || val === '' ? undefined : val),
    z.coerce.number().int().min(0).max(10).optional(),
  ),
  RECONNECT_GRACE_MS: intEnv(120_000, 1_000, 600_000),
  EMPTY_ROOM_TTL_MS: intEnv(300_000, 1_000, 3_600_000),
  GAME_TICK_MS: intEnv(1_000, 20, 10_000),
  RATE_LIMIT_MAX_EVENTS: intEnv(15, 1, 1_000),
  RATE_LIMIT_WINDOW_MS: intEnv(1_000, 100, 60_000),
  RATE_LIMIT_BURST: intEnv(25, 1, 1_000),
  STREAM_RATE_LIMIT_MAX_EVENTS: intEnv(30, 1, 1_000),
  STREAM_RATE_LIMIT_WINDOW_MS: intEnv(1_000, 100, 60_000),
  STREAM_RATE_LIMIT_BURST: intEnv(45, 1, 1_000),
  SOCKET_PING_INTERVAL_MS: intEnv(15_000, 5_000, 120_000),
  SOCKET_PING_TIMEOUT_MS: intEnv(25_000, 5_000, 120_000),
  // Çizim Telefonu REVEAL snapshot'ları (3x6.000 nokta ~ 324 KB) dahil güvenli üst sınır: 512 KB
  SOCKET_MAX_HTTP_BUFFER_BYTES: intEnv(524_288, 65_536, 5_242_880),
  MAX_ROOMS: intEnv(2_000, 1, 10_000),
  MAX_TOTAL_PLAYERS: intEnv(10_000, 1, 100_000),
  MAX_CONNECTIONS_PER_IP: intEnv(20, 1, 1_000),
  IP_ROOM_CREATE_MAX: intEnv(10, 1, 1_000),
  IP_ROOM_CREATE_WINDOW_MS: intEnv(600_000, 1_000, 86_400_000),
  IP_FAILED_JOIN_MAX: intEnv(30, 1, 1_000),
  IP_FAILED_JOIN_WINDOW_MS: intEnv(60_000, 1_000, 86_400_000),
  ENABLE_KINGDOM_WAR: z.preprocess(
    (val) => {
      if (val === undefined || val === '') return undefined;
      if (val === 'true' || val === '1' || val === true) return true;
      if (val === 'false' || val === '0' || val === false) return false;
      return val;
    },
    z.boolean({ invalid_type_error: 'ENABLE_KINGDOM_WAR true/false olmalıdır.' }).optional(),
  ),
  ENABLE_PIRATE_ISLANDS: z.preprocess(
    (val) => {
      if (val === undefined || val === '') return undefined;
      if (val === 'true' || val === '1' || val === true) return true;
      if (val === 'false' || val === '0' || val === false) return false;
      return val;
    },
    z.boolean({ invalid_type_error: 'ENABLE_PIRATE_ISLANDS true/false olmalıdır.' }).optional(),
  ),
  GIT_SHA: z.string().trim().optional(),
  RENDER_GIT_COMMIT: z.string().trim().optional(),
  SENTRY_DSN: z.string().trim().optional(),
});

function parseOriginList(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter((entry) => entry.length > 0);
}

export function parseServerEnv(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = serverEnvSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Sunucu ortam değişkenleri geçersiz: ${details}`);
  }

  const data = parsed.data;
  const isProduction = data.NODE_ENV === 'production';
  const rawOrigins = data.ALLOWED_ORIGINS ?? data.CORS_ORIGIN ?? '';
  let allowedOrigins = parseOriginList(rawOrigins);

  if (isProduction) {
    if (allowedOrigins.length === 0) {
      throw new Error(
        'Üretim modunda (NODE_ENV=production) ALLOWED_ORIGINS zorunludur ve boş bırakılamaz.',
      );
    }
    if (allowedOrigins.includes('*')) {
      throw new Error(
        'Üretim modunda ALLOWED_ORIGINS içinde joker (*) kullanılamaz; tam web adreslerini belirtin.',
      );
    }
    for (const origin of allowedOrigins) {
      try {
        const u = new URL(origin);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          throw new Error('Geçersiz protokol');
        }
      } catch {
        throw new Error(`ALLOWED_ORIGINS geçersiz origin içeriyor: "${origin}"`);
      }
    }
    if (data.ALLOW_VERCEL_PREVIEWS && data.VERCEL_PROJECT_PREFIX.length === 0) {
      throw new Error('ALLOW_VERCEL_PREVIEWS=true iken VERCEL_PROJECT_PREFIX tanımlanmalıdır.');
    }
  } else if (allowedOrigins.length === 0) {
    allowedOrigins = ['http://localhost:3000'];
  }

  const trustProxyHops = data.TRUST_PROXY_HOPS ?? (isProduction ? 1 : 0);
  const rawSha = data.GIT_SHA || data.RENDER_GIT_COMMIT || '';
  const version = rawSha.length > 0 ? rawSha.slice(0, 12) : '0.1.0';

  return {
    nodeEnv: data.NODE_ENV,
    isProduction,
    host: data.HOST,
    port: data.PORT,
    allowedOrigins,
    corsOrigins: allowedOrigins,
    allowVercelPreviews: data.ALLOW_VERCEL_PREVIEWS,
    vercelProjectPrefix: data.VERCEL_PROJECT_PREFIX,
    trustProxyHops,
    reconnectGraceMs: data.RECONNECT_GRACE_MS,
    emptyRoomTtlMs: data.EMPTY_ROOM_TTL_MS,
    gameTickMs: data.GAME_TICK_MS,
    rateLimitMaxEvents: data.RATE_LIMIT_MAX_EVENTS,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitBurst: data.RATE_LIMIT_BURST,
    streamRateLimitMaxEvents: data.STREAM_RATE_LIMIT_MAX_EVENTS,
    streamRateLimitWindowMs: data.STREAM_RATE_LIMIT_WINDOW_MS,
    streamRateLimitBurst: data.STREAM_RATE_LIMIT_BURST,
    socketPingIntervalMs: data.SOCKET_PING_INTERVAL_MS,
    socketPingTimeoutMs: data.SOCKET_PING_TIMEOUT_MS,
    socketMaxHttpBufferBytes: data.SOCKET_MAX_HTTP_BUFFER_BYTES,
    maxRooms: data.MAX_ROOMS,
    maxTotalPlayers: data.MAX_TOTAL_PLAYERS,
    maxConnectionsPerIp: data.MAX_CONNECTIONS_PER_IP,
    ipRoomCreateMax: data.IP_ROOM_CREATE_MAX,
    ipRoomCreateWindowMs: data.IP_ROOM_CREATE_WINDOW_MS,
    ipFailedJoinMax: data.IP_FAILED_JOIN_MAX,
    ipFailedJoinWindowMs: data.IP_FAILED_JOIN_WINDOW_MS,
    enableKingdomWar: data.ENABLE_KINGDOM_WAR ?? true,
    enablePirateIslands: data.ENABLE_PIRATE_ISLANDS ?? !isProduction,
    sentryDsn: data.SENTRY_DSN || undefined,
    version,
  };
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const base = parseServerEnv(process.env);
  const mergedOrigins = overrides.allowedOrigins ?? overrides.corsOrigins ?? base.allowedOrigins;
  return {
    ...base,
    ...overrides,
    allowedOrigins: mergedOrigins,
    corsOrigins: mergedOrigins,
  };
}
