import http from 'node:http';
import { DEFAULT_ERROR_MESSAGES, ERROR_CODES, SERVER_EVENTS } from '@parti/shared';
import { Server as SocketIOServer } from 'socket.io';
import { AbuseGuard } from './abuseGuard';
import { extractClientIp } from './clientIp';
import { loadConfig, type ServerConfig } from './config';
import { applyHttpCorsHeaders, isOriginAllowed, type CorsConfig } from './cors';
import { createDefaultGameRegistry, type GameRegistry } from './games/registry';
import { logger } from './logger';
import { RoomService } from './rooms/roomService';
import { RateLimiter } from './socket/rateLimiter';
import { registerSocketHandlers } from './socket/registerHandlers';

export interface AppServer {
  httpServer: http.Server;
  io: SocketIOServer;
  roomService: RoomService;
  abuseGuard: AbuseGuard;
  config: ServerConfig;
  start: () => Promise<number>;
  close: (options?: { notifyClients?: boolean; timeoutMs?: number }) => Promise<void>;
}

export function createAppServer(
  configOverrides: Partial<ServerConfig> = {},
  registry?: GameRegistry,
): AppServer {
  const config = loadConfig(configOverrides);
  const resolvedRegistry =
    registry ??
    createDefaultGameRegistry({
      enableKingdomWar: config.enableKingdomWar,
      enablePirateIslands: config.enablePirateIslands,
    });
  const corsConfig: CorsConfig = {
    allowedOrigins: config.allowedOrigins,
    allowVercelPreviews: config.allowVercelPreviews,
    vercelProjectPrefix: config.vercelProjectPrefix,
    isProduction: config.isProduction,
  };

  const serverRef: { roomService?: RoomService } = {};

  const httpServer = http.createServer((req, res) => {
    const corsAllowed = applyHttpCorsHeaders(req, res, corsConfig);

    if (req.method === 'OPTIONS') {
      res.writeHead(corsAllowed ? 204 : 403);
      res.end();
      return;
    }

    if (!corsAllowed) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'CORS izin vermiyor.' }));
      return;
    }

    if (req.url === '/health' && req.method === 'GET') {
      const body = JSON.stringify({
        status: 'ok',
        uptimeSec: Math.round(process.uptime()),
        roomCount: serverRef.roomService?.getRoomCount() ?? 0,
        playerCount: serverRef.roomService?.getTotalPlayerCount() ?? 0,
        version: config.version,
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  // Render / ters vekil (proxy) 60sn keep-alive havuzuyla uyum: erken ECONNRESET / 502 kopmalarını önler
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const io = new SocketIOServer(httpServer, {
    transports: ['websocket', 'polling'],
    pingInterval: config.socketPingIntervalMs,
    pingTimeout: config.socketPingTimeoutMs,
    maxHttpBufferSize: config.socketMaxHttpBufferBytes,
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, corsConfig)) {
          callback(null, true);
          return;
        }
        logger.warn('cors_origin_rejected', { origin: origin ?? 'unknown' });
        callback(null, false);
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  const roomService = new RoomService(resolvedRegistry, config, {
    onRoomCreated: (roomCode, playerCount) => {
      logger.info('room_created', {
        roomCode,
        playerCount,
        totalRooms: roomService.getRoomCount(),
      });
    },
    onRoomUpdated: (roomCode, state) => {
      io.to(roomCode).emit(SERVER_EVENTS.ROOM_STATE, state);
    },
    onGameStateUpdated: (roomCode, publicPayload, privatePayloadsBySocketId) => {
      io.to(roomCode).emit(SERVER_EVENTS.GAME_PUBLIC_STATE, publicPayload);
      for (const [targetSocketId, privatePayload] of privatePayloadsBySocketId.entries()) {
        io.to(targetSocketId).emit(SERVER_EVENTS.GAME_PRIVATE_STATE, privatePayload);
      }
    },
    onGameStream: (roomCode, senderSocketId, payload) => {
      if (senderSocketId) {
        io.to(roomCode).except(senderSocketId).emit(SERVER_EVENTS.GAME_STREAM, payload);
      } else {
        io.to(roomCode).emit(SERVER_EVENTS.GAME_STREAM, payload);
      }
    },
    onGameStreamSnapshot: (targetSocketId, payload) => {
      io.to(targetSocketId).emit(SERVER_EVENTS.GAME_STREAM_SNAPSHOT, payload);
    },
    onPlayerKicked: (targetSocketId, reason) => {
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        for (const roomName of targetSocket.rooms) {
          if (roomName !== targetSocket.id) {
            void targetSocket.leave(roomName);
          }
        }
        targetSocket.emit(SERVER_EVENTS.ROOM_KICKED, { reason });
      }
    },
    onRoomNotice: (roomCode, message) => {
      io.to(roomCode).emit(SERVER_EVENTS.ROOM_NOTICE, { message });
    },
    onRoomReaction: (roomCode, payload) => {
      io.to(roomCode).emit(SERVER_EVENTS.ROOM_REACTION, payload);
    },
    onLobbyRandomPick: (roomCode, payload) => {
      io.to(roomCode).emit(SERVER_EVENTS.LOBBY_RANDOM_PICK, payload);
    },
    onRoomDeleted: (roomCode, reason) => {
      logger.info('room_deleted', {
        roomCode,
        reason: reason ?? 'expired',
        totalRooms: roomService.getRoomCount(),
      });
    },
  });

  const rateLimiter = new RateLimiter({
    maxEvents: config.rateLimitMaxEvents,
    windowMs: config.rateLimitWindowMs,
    burst: config.rateLimitBurst,
  });

  const streamRateLimiter = new RateLimiter({
    maxEvents: config.streamRateLimitMaxEvents,
    windowMs: config.streamRateLimitWindowMs,
    burst: config.streamRateLimitBurst,
  });

  const abuseGuard = new AbuseGuard({
    maxConnectionsPerIp: config.maxConnectionsPerIp,
    roomCreateMax: config.ipRoomCreateMax,
    roomCreateWindowMs: config.ipRoomCreateWindowMs,
    failedJoinMax: config.ipFailedJoinMax,
    failedJoinWindowMs: config.ipFailedJoinWindowMs,
  });

  serverRef.roomService = roomService;

  io.on('connection', (socket) => {
    const clientIp = extractClientIp({
      forwardedFor: socket.handshake.headers['x-forwarded-for'],
      remoteAddress: socket.handshake.address,
      trustProxyHops: config.trustProxyHops,
    });

    if (!abuseGuard.onConnect(clientIp)) {
      logger.warn('ip_connection_limit_exceeded', {
        clientIp,
        connections: io.engine.clientsCount,
      });
      socket.emit(SERVER_EVENTS.SERVER_ERROR, {
        code: ERROR_CODES.TOO_MANY_CONNECTIONS,
        message: DEFAULT_ERROR_MESSAGES.TOO_MANY_CONNECTIONS,
      });
      socket.disconnect(true);
      return;
    }

    logger.info('socket_connected', { connections: io.engine.clientsCount });

    registerSocketHandlers({
      io,
      socket,
      clientIp,
      roomService,
      rateLimiter,
      streamRateLimiter,
      abuseGuard,
      onClientDisconnect: () => {
        logger.info('socket_disconnected', { connections: io.engine.clientsCount });
      },
    });
  });

  return {
    httpServer,
    io,
    roomService,
    abuseGuard,
    config,
    start: () =>
      new Promise<number>((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(config.port, config.host, () => {
          httpServer.off('error', reject);
          const address = httpServer.address();
          const boundPort = typeof address === 'object' && address ? address.port : config.port;
          logger.info('server_started', {
            host: config.host,
            port: boundPort,
            nodeEnv: config.nodeEnv,
            version: config.version,
          });
          resolve(boundPort);
        });
      }),
    close: async (options = {}) => {
      const notifyClients = options.notifyClients ?? true;
      const timeoutMs = options.timeoutMs ?? 8_000;

      if (notifyClients) {
        io.emit(SERVER_EVENTS.SERVER_SHUTTING_DOWN, {
          message: 'Sunucu yeniden başlatılıyor, lütfen birkaç saniye bekleyin.',
        });
      }

      roomService.destroy();

      await Promise.race([
        new Promise<void>((resolve) => {
          void io.close(() => {
            if (httpServer.listening) {
              httpServer.close(() => resolve());
            } else {
              resolve();
            }
          });
        }),
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, timeoutMs);
          timer.unref();
        }),
      ]);

      logger.info('server_stopped');
    },
  };
}
