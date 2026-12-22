import {
  CLIENT_EVENTS,
  DEFAULT_ERROR_MESSAGES,
  ERROR_CODES,
  createRoomSchema,
  devAddBotSchema,
  devRemoveBotsSchema,
  gameActionSchema,
  gameStreamSchema,
  joinRoomSchema,
  kickPlayerSchema,
  leaveRoomSchema,
  randomPickSchema,
  reconnectRoomSchema,
  returnToLobbySchema,
  selectGameSchema,
  selectKingdomSchema,
  sendReactionSchema,
  setAppearanceSchema,
  setColorSchema,
  setProfanityFilterSchema,
  setReadySchema,
  startGameSchema,
  tournamentContinueSchema,
  tournamentEndEarlySchema,
  tournamentRematchSchema,
  tournamentStartSchema,
  transferHostSchema,
  updateGameSettingsSchema,
  type CreateOrJoinRoomAckData,
  type LobbyRandomPickPayload,
  type ReconnectRoomAckData,
} from '@parti/shared';
import type { Server, Socket } from 'socket.io';
import type { AbuseGuard } from '../abuseGuard';
import { logger } from '../logger';
import { AppError, type RoomService } from '../rooms/roomService';
import type { RateLimiter } from './rateLimiter';
import { registerValidatedHandler, type ValidatedHandlerHooks } from './safeHandler';

export interface RegisterHandlersDeps {
  io: Server;
  socket: Socket;
  clientIp: string;
  roomService: RoomService;
  rateLimiter: RateLimiter;
  streamRateLimiter: RateLimiter;
  abuseGuard: AbuseGuard;
  onClientDisconnect?: () => void;
}

export function registerSocketHandlers(deps: RegisterHandlersDeps): void {
  const {
    io,
    socket,
    clientIp,
    roomService,
    rateLimiter,
    streamRateLimiter,
    abuseGuard,
    onClientDisconnect,
  } = deps;

  const handlerHooks: ValidatedHandlerHooks = {
    onRateLimited: (eventName) => {
      logger.warn('rate_limit_exceeded', { eventName, clientIp });
    },
    onUnexpectedError: (eventName, error) => {
      logger.error('socket_handler_error', {
        eventName,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    },
  };

  const syncSocketRoomMembership = (nextRoomCode: string): void => {
    for (const roomName of socket.rooms) {
      if (roomName !== socket.id && roomName !== nextRoomCode) {
        void socket.leave(roomName);
      }
    }
    void socket.join(nextRoomCode);
  };

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.ROOM_CREATE,
    createRoomSchema,
    (input): CreateOrJoinRoomAckData => {
      if (!abuseGuard.consumeRoomCreate(clientIp)) {
        logger.warn('room_create_rate_limited', { clientIp });
        throw new AppError(
          ERROR_CODES.ROOM_CREATE_RATE_LIMITED,
          DEFAULT_ERROR_MESSAGES.ROOM_CREATE_RATE_LIMITED,
        );
      }
      const result = roomService.createRoom(input.nickname, socket.id, {
        avatar: input.avatar,
        color: input.color,
      });
      syncSocketRoomMembership(result.roomCode);
      return result;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.ROOM_JOIN,
    joinRoomSchema,
    (input): CreateOrJoinRoomAckData => {
      if (abuseGuard.isJoinBlocked(clientIp)) {
        logger.warn('join_attempt_blocked', { clientIp });
        throw new AppError(
          ERROR_CODES.JOIN_ATTEMPT_RATE_LIMITED,
          DEFAULT_ERROR_MESSAGES.JOIN_ATTEMPT_RATE_LIMITED,
        );
      }
      try {
        const result = roomService.joinRoom(input.roomCode, input.nickname, socket.id, {
          avatar: input.avatar,
          color: input.color,
        });
        syncSocketRoomMembership(result.roomCode);
        return result;
      } catch (error) {
        if (error instanceof AppError && error.code === ERROR_CODES.ROOM_NOT_FOUND) {
          abuseGuard.recordFailedJoin(clientIp);
        }
        throw error;
      }
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.ROOM_RECONNECT,
    reconnectRoomSchema,
    (input): ReconnectRoomAckData => {
      if (abuseGuard.isJoinBlocked(clientIp)) {
        logger.warn('reconnect_attempt_blocked', { clientIp });
        throw new AppError(
          ERROR_CODES.JOIN_ATTEMPT_RATE_LIMITED,
          DEFAULT_ERROR_MESSAGES.JOIN_ATTEMPT_RATE_LIMITED,
        );
      }
      try {
        const result = roomService.reconnectPlayer(
          input.roomCode,
          input.playerId,
          input.sessionToken,
          socket.id,
        );
        syncSocketRoomMembership(result.room.code);
        return result;
      } catch (error) {
        if (
          error instanceof AppError &&
          (error.code === ERROR_CODES.ROOM_NOT_FOUND || error.code === ERROR_CODES.INVALID_SESSION)
        ) {
          abuseGuard.recordFailedJoin(clientIp);
        }
        throw error;
      }
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.ROOM_LEAVE,
    leaveRoomSchema,
    () => {
      const context = roomService.getSocketContext(socket.id);
      roomService.leaveRoom(socket.id);
      if (context) {
        void socket.leave(context.room.code);
      }
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SET_READY,
    setReadySchema,
    (input) => {
      roomService.setReady(socket.id, input.isReady);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SET_COLOR,
    setColorSchema,
    (input) => {
      roomService.setPlayerColor(socket.id, input.color);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SET_APPEARANCE,
    setAppearanceSchema,
    (input) => {
      roomService.setPlayerAppearance(socket.id, input);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SELECT_KINGDOM,
    selectKingdomSchema,
    (input) => {
      roomService.setPlayerKingdom(socket.id, input.kingdomId);
      return undefined;
    },
    handlerHooks,
  );

  socket.on(CLIENT_EVENTS.ROOM_REACTION_SEND, (rawPayload: unknown) => {
    const parsed = sendReactionSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    roomService.sendReaction(socket.id, parsed.data.emoji);
  });

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_RANDOM_PICK,
    randomPickSchema,
    (input): LobbyRandomPickPayload => roomService.pickRandomGame(socket.id, input),
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.TOURNAMENT_START,
    tournamentStartSchema,
    (input) => {
      roomService.startTournament(socket.id, input.gameIds);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.TOURNAMENT_CONTINUE,
    tournamentContinueSchema,
    () => {
      roomService.continueTournament(socket.id);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.TOURNAMENT_END_EARLY,
    tournamentEndEarlySchema,
    () => {
      roomService.endTournamentEarly(socket.id);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.TOURNAMENT_REMATCH,
    tournamentRematchSchema,
    () => {
      roomService.rematchTournament(socket.id);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_TRANSFER_HOST,
    transferHostSchema,
    (input) => {
      roomService.transferHost(socket.id, input.targetPlayerId);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SET_PROFANITY_FILTER,
    setProfanityFilterSchema,
    (input) => {
      roomService.setProfanityFilter(socket.id, input.enabled);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_DEV_ADD_BOT,
    devAddBotSchema,
    (input) => {
      roomService.addDevBot(socket.id, input.count);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_DEV_REMOVE_BOTS,
    devRemoveBotsSchema,
    () => {
      roomService.removeDevBots(socket.id);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_SELECT_GAME,
    selectGameSchema,
    (input) => {
      roomService.selectGame(socket.id, input.gameId);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_UPDATE_SETTINGS,
    updateGameSettingsSchema,
    (input) => {
      roomService.updateGameSettings(socket.id, input.settings);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.LOBBY_KICK,
    kickPlayerSchema,
    (input) => {
      roomService.kickPlayer(socket.id, input.targetPlayerId);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.GAME_START,
    startGameSchema,
    (input) => {
      roomService.startGame(socket.id, input?.settings, input?.matchPlayerIds);
      return undefined;
    },
    handlerHooks,
  );

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.GAME_ACTION,
    gameActionSchema,
    (input) => {
      roomService.handleGameAction(socket.id, input.action);
      return undefined;
    },
    handlerHooks,
  );

  socket.on(CLIENT_EVENTS.GAME_STREAM, (rawPayload: unknown) => {
    if (!streamRateLimiter.consume(socket.id)) {
      roomService.recordDroppedStream();
      return;
    }
    const parsed = gameStreamSchema.safeParse(rawPayload);
    if (!parsed.success) {
      roomService.recordDroppedStream();
      return;
    }
    roomService.handleGameStream(socket.id, parsed.data.payload);
  });

  registerValidatedHandler(
    socket,
    rateLimiter,
    CLIENT_EVENTS.GAME_RETURN_TO_LOBBY,
    returnToLobbySchema,
    () => {
      roomService.returnToLobby(socket.id);
      return undefined;
    },
    handlerHooks,
  );

  socket.on('disconnect', () => {
    rateLimiter.remove(socket.id);
    streamRateLimiter.remove(socket.id);
    abuseGuard.onDisconnect(clientIp);
    roomService.handleDisconnect(socket.id);
    onClientDisconnect?.();
  });

  void io;
}
