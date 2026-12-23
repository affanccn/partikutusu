'use client';

import {
  CLIENT_EVENTS,
  ERROR_CODES,
  SERVER_EVENTS,
  type CreateOrJoinRoomAckData,
  type ErrorPayload,
  type GameDurationFilter,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamPayload,
  type GameStreamSnapshotPayload,
  type GameTag,
  type KingdomWarKingdomId,
  type LobbyRandomPickPayload,
  type PlayerAvatarId,
  type PlayerColorId,
  type PublicRoomState,
  type ReconnectRoomAckData,
  type RoomKickedPayload,
  type RoomNoticePayload,
} from '@parti/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearRoomSession,
  getRoomSession,
  saveRoomSession,
  type RoomSession,
} from '../lib/sessionStorage';
import { emitWithAck, forceReconnectNow, getServerUrlResolution, getSocket } from '../lib/socket';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface ConnectionState {
  status: ConnectionStatus;
  isWakingUp: boolean;
  hasTimedOut: boolean;
  configError: string | null;
  mixedContentWarning: string | null;
  retryNow: () => void;
}

const COLD_START_WAKE_NOTICE_MS = 4_000;
const COLD_START_TIMEOUT_MS = 65_000;
const TERMINAL_RECONNECT_ERRORS = new Set<string>([
  ERROR_CODES.ROOM_NOT_FOUND,
  ERROR_CODES.KICKED_FROM_ROOM,
  ERROR_CODES.PLAYER_NOT_FOUND,
  ERROR_CODES.INVALID_SESSION,
  ERROR_CODES.UNAUTHORIZED,
]);

export function useConnectionState(): ConnectionState {
  const resolution = getServerUrlResolution();
  const configError = resolution.ok ? null : resolution.error;
  const mixedContentWarning = resolution.ok ? resolution.mixedContentWarning : null;

  const [status, setStatus] = useState<ConnectionStatus>(() => {
    if (!resolution.ok) {
      return 'disconnected';
    }
    return 'connecting';
  });
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [hasTimedOut, setHasTimedOut] = useState(false);
  const wakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (wakeTimerRef.current) {
      clearTimeout(wakeTimerRef.current);
      wakeTimerRef.current = null;
    }
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  }, []);

  const armColdStartTimers = useCallback(() => {
    clearTimers();
    wakeTimerRef.current = setTimeout(() => {
      setIsWakingUp(true);
    }, COLD_START_WAKE_NOTICE_MS);
    timeoutTimerRef.current = setTimeout(() => {
      setHasTimedOut(true);
    }, COLD_START_TIMEOUT_MS);
  }, [clearTimers]);

  const retryNow = useCallback(() => {
    if (configError) {
      return;
    }
    setHasTimedOut(false);
    setStatus('reconnecting');
    armColdStartTimers();
    forceReconnectNow();
  }, [armColdStartTimers, configError]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) {
      setStatus('disconnected');
      clearTimers();
      return;
    }

    const updateConnected = () => {
      setStatus('connected');
      setIsWakingUp(false);
      setHasTimedOut(false);
      clearTimers();
    };
    const updateReconnecting = () => {
      setStatus('reconnecting');
    };
    const updateDisconnected = () => {
      setStatus(socket.active ? 'reconnecting' : 'disconnected');
      if (!wakeTimerRef.current) {
        armColdStartTimers();
      }
    };

    if (socket.connected) {
      updateConnected();
    } else {
      setStatus('connecting');
      armColdStartTimers();
    }

    const onWakeSignal = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (!socket.connected) {
        retryNow();
      }
    };

    const handleReconnectFailed = () => {
      setStatus('disconnected');
      setHasTimedOut(true);
    };

    socket.on('connect', updateConnected);
    socket.on('disconnect', updateDisconnected);
    socket.io.on('reconnect_attempt', updateReconnecting);
    socket.io.on('reconnect_failed', handleReconnectFailed);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onWakeSignal);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', onWakeSignal);
      window.addEventListener('online', onWakeSignal);
    }

    return () => {
      clearTimers();
      socket.off('connect', updateConnected);
      socket.off('disconnect', updateDisconnected);
      socket.io.off('reconnect_attempt', updateReconnecting);
      socket.io.off('reconnect_failed', handleReconnectFailed);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onWakeSignal);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', onWakeSignal);
        window.removeEventListener('online', onWakeSignal);
      }
    };
  }, [armColdStartTimers, clearTimers, retryNow]);

  return {
    status,
    isWakingUp,
    hasTimedOut,
    configError,
    mixedContentWarning,
    retryNow,
  };
}

export function useConnectionStatus(): ConnectionStatus {
  return useConnectionState().status;
}

export interface UseRoomResult {
  room: PublicRoomState | null;
  gamePublic: GamePublicStatePayload | null;
  gamePrivate: GamePrivateStatePayload | null;
  gameStreamSnapshot: GameStreamSnapshotPayload | null;
  session: RoomSession | null;
  isRestoring: boolean;
  isActionPending: boolean;
  errorMessage: string | null;
  noticeMessage: string | null;
  kickedReason: string | null;
  randomPick: LobbyRandomPickPayload | null;
  clearError: () => void;
  clearNotice: () => void;
  clearRandomPick: () => void;
  joinWithNickname: (
    nickname: string,
    appearance?: { avatar?: PlayerAvatarId; color?: PlayerColorId },
  ) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  setReady: (isReady: boolean) => Promise<void>;
  setColor: (color: PlayerColorId) => Promise<void>;
  setAppearance: (input: { avatar?: PlayerAvatarId; color?: PlayerColorId }) => Promise<void>;
  selectKingdom: (kingdomId: KingdomWarKingdomId) => Promise<void>;
  selectGame: (gameId: string) => Promise<void>;
  pickRandomGame: (filter?: {
    duration?: GameDurationFilter;
    tag?: GameTag | 'any';
  }) => Promise<LobbyRandomPickPayload | null>;
  updateGameSettings: (settings: unknown) => Promise<void>;
  kickPlayer: (targetPlayerId: string) => Promise<void>;
  transferHost: (targetPlayerId: string) => Promise<void>;
  setProfanityFilter: (enabled: boolean) => Promise<void>;
  addDevBot: (count?: number) => Promise<void>;
  removeDevBots: () => Promise<void>;
  startGame: (options?: { settings?: unknown; matchPlayerIds?: [string, string] }) => Promise<void>;
  startTournament: (gameIds: string[]) => Promise<void>;
  continueTournament: () => Promise<void>;
  endTournamentEarly: () => Promise<void>;
  rematchTournament: () => Promise<void>;
  sendGameAction: (action: unknown) => Promise<void>;
  sendGameStream: (payload: unknown) => void;
  subscribeGameStream: (listener: (payload: GameStreamPayload) => void) => () => void;
  returnToLobby: () => Promise<void>;
}

export function useRoom(roomCode: string): UseRoomResult {
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [gamePublic, setGamePublic] = useState<GamePublicStatePayload | null>(null);
  const [gamePrivate, setGamePrivate] = useState<GamePrivateStatePayload | null>(null);
  const [gameStreamSnapshot, setGameStreamSnapshot] = useState<GameStreamSnapshotPayload | null>(
    null,
  );
  const streamListenersRef = useRef(new Set<(payload: GameStreamPayload) => void>());
  const [session, setSession] = useState<RoomSession | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(true);
  const [isActionPending, setIsActionPending] = useState<boolean>(false);
  const pendingAckCountRef = useRef<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);
  const [randomPick, setRandomPick] = useState<LobbyRandomPickPayload | null>(null);
  const isReconnectingRef = useRef(false);
  const reconnectRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const clearNotice = useCallback(() => setNoticeMessage(null), []);
  const clearRandomPick = useCallback(() => setRandomPick(null), []);

  const attemptReconnect = useCallback(async () => {
    if (isReconnectingRef.current) {
      return;
    }
    if (!roomCode) {
      setSession(null);
      setIsRestoring(false);
      return;
    }

    const resolution = getServerUrlResolution();
    if (!resolution.ok) {
      setSession(null);
      setIsRestoring(false);
      setErrorMessage(resolution.error);
      return;
    }

    const saved = getRoomSession(roomCode);
    if (!saved) {
      setSession(null);
      setIsRestoring(false);
      return;
    }

    const socket = getSocket();
    if (!socket) {
      setSession(saved);
      setErrorMessage('Sunucu bağlantısı oluşturulamadı.');
      setIsRestoring(false);
      return;
    }

    // Soket henüz bağlı değilse oturumu SİLME; 'connect' olayı geldiğinde otomatik bağlanılacak
    if (!socket.connected) {
      setSession(saved);
      return;
    }

    if (reconnectRetryTimerRef.current) {
      clearTimeout(reconnectRetryTimerRef.current);
      reconnectRetryTimerRef.current = null;
    }

    isReconnectingRef.current = true;
    try {
      setSession(saved);
      const res = await emitWithAck<ReconnectRoomAckData>(
        CLIENT_EVENTS.ROOM_RECONNECT,
        {
          roomCode: saved.roomCode,
          playerId: saved.playerId,
          sessionToken: saved.sessionToken,
        },
        15_000,
      );

      if (res.ok) {
        setRoom(res.data.room);
        setGamePublic(res.data.gamePublic ?? null);
        setGamePrivate(res.data.gamePrivate ?? null);
        setGameStreamSnapshot(res.data.gameStreamSnapshot ?? null);
        setErrorMessage(null);
        setNoticeMessage((prev) =>
          prev === 'Bağlantı yenileniyor, lütfen bekle...' ? null : prev,
        );
      } else if (TERMINAL_RECONNECT_ERRORS.has(res.error.code)) {
        clearRoomSession(roomCode);
        setSession(null);
        setRoom(null);
        setGamePublic(null);
        setGamePrivate(null);
        setGameStreamSnapshot(null);
        if (res.error.code === ERROR_CODES.ROOM_NOT_FOUND) {
          setErrorMessage('Sunucu yenilendi, oda kapandı. Yeni oda kurun.');
        } else if (res.error.code === ERROR_CODES.KICKED_FROM_ROOM) {
          setKickedReason(res.error.message);
          setErrorMessage(res.error.message);
        } else {
          setErrorMessage(res.error.message);
        }
      } else {
        // Geçici ağ/zaman aşımı hatasında oturumu silme; tekrar dene
        setNoticeMessage('Bağlantı yenileniyor, lütfen bekle...');
        reconnectRetryTimerRef.current = setTimeout(() => {
          reconnectRetryTimerRef.current = null;
          if (getSocket()?.connected) {
            void attemptReconnect();
          }
        }, 2_000);
      }
    } finally {
      isReconnectingRef.current = false;
      setIsRestoring(false);
    }
  }, [roomCode]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) {
      return;
    }

    const onRoomState = (nextRoom: PublicRoomState) => {
      if (nextRoom.code !== roomCode) {
        return;
      }
      setRoom(nextRoom);
      if (nextRoom.phase === 'lobby') {
        setGamePublic(null);
        setGamePrivate(null);
        setGameStreamSnapshot(null);
      } else {
        setRandomPick(null);
      }
      if (nextRoom.tournament && nextRoom.tournament.phase !== 'PLAYING_GAME') {
        setGamePublic(null);
        setGamePrivate(null);
        setGameStreamSnapshot(null);
      }
    };

    const onGamePublicState = (payload: GamePublicStatePayload) => {
      setGamePublic(payload);
    };

    const onGamePrivateState = (payload: GamePrivateStatePayload) => {
      setGamePrivate(payload);
    };

    const onGameStream = (payload: GameStreamPayload) => {
      for (const listener of streamListenersRef.current) {
        listener(payload);
      }
    };

    const onGameStreamSnapshot = (payload: GameStreamSnapshotPayload) => {
      setGameStreamSnapshot(payload);
    };

    const onRoomKicked = (payload: RoomKickedPayload) => {
      clearRoomSession(roomCode);
      setSession(null);
      setRoom(null);
      setGamePublic(null);
      setGamePrivate(null);
      setGameStreamSnapshot(null);
      setKickedReason(payload.reason);
    };

    const onServerError = (payload: ErrorPayload) => {
      setErrorMessage(payload.message);
    };

    const onRoomNotice = (payload: RoomNoticePayload) => {
      setNoticeMessage(payload.message);
    };

    const onLobbyRandomPick = (payload: LobbyRandomPickPayload) => {
      setRandomPick(payload);
    };

    const onSocketConnect = () => {
      void attemptReconnect();
    };

    const onServerShuttingDown = (payload: { message?: string }) => {
      setNoticeMessage(payload?.message ?? 'Sunucu yeniden başlatılıyor...');
    };

    const onWakeReconnect = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (!socket.connected) {
        forceReconnectNow();
      } else if (getRoomSession(roomCode)) {
        void attemptReconnect();
      }
    };

    socket.on(SERVER_EVENTS.ROOM_STATE, onRoomState);
    socket.on(SERVER_EVENTS.GAME_PUBLIC_STATE, onGamePublicState);
    socket.on(SERVER_EVENTS.GAME_PRIVATE_STATE, onGamePrivateState);
    socket.on(SERVER_EVENTS.GAME_STREAM, onGameStream);
    socket.on(SERVER_EVENTS.GAME_STREAM_SNAPSHOT, onGameStreamSnapshot);
    socket.on(SERVER_EVENTS.ROOM_KICKED, onRoomKicked);
    socket.on(SERVER_EVENTS.ROOM_NOTICE, onRoomNotice);
    socket.on(SERVER_EVENTS.LOBBY_RANDOM_PICK, onLobbyRandomPick);
    socket.on(SERVER_EVENTS.SERVER_SHUTTING_DOWN, onServerShuttingDown);
    socket.on(SERVER_EVENTS.SERVER_ERROR, onServerError);
    socket.on('connect', onSocketConnect);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onWakeReconnect);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', onWakeReconnect);
      window.addEventListener('online', onWakeReconnect);
    }

    void attemptReconnect();

    return () => {
      if (reconnectRetryTimerRef.current) {
        clearTimeout(reconnectRetryTimerRef.current);
        reconnectRetryTimerRef.current = null;
      }
      socket.off(SERVER_EVENTS.ROOM_STATE, onRoomState);
      socket.off(SERVER_EVENTS.GAME_PUBLIC_STATE, onGamePublicState);
      socket.off(SERVER_EVENTS.GAME_PRIVATE_STATE, onGamePrivateState);
      socket.off(SERVER_EVENTS.GAME_STREAM, onGameStream);
      socket.off(SERVER_EVENTS.GAME_STREAM_SNAPSHOT, onGameStreamSnapshot);
      socket.off(SERVER_EVENTS.ROOM_KICKED, onRoomKicked);
      socket.off(SERVER_EVENTS.ROOM_NOTICE, onRoomNotice);
      socket.off(SERVER_EVENTS.LOBBY_RANDOM_PICK, onLobbyRandomPick);
      socket.off(SERVER_EVENTS.SERVER_SHUTTING_DOWN, onServerShuttingDown);
      socket.off(SERVER_EVENTS.SERVER_ERROR, onServerError);
      socket.off('connect', onSocketConnect);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onWakeReconnect);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', onWakeReconnect);
        window.removeEventListener('online', onWakeReconnect);
      }
    };
  }, [attemptReconnect, roomCode]);

  const runAck = useCallback(async <T>(event: string, payload?: unknown): Promise<T | null> => {
    pendingAckCountRef.current += 1;
    setIsActionPending(true);
    setErrorMessage(null);
    try {
      const res = await emitWithAck<T>(event, payload);
      if (!res.ok) {
        setErrorMessage(res.error.message);
        return null;
      }
      return res.data;
    } finally {
      pendingAckCountRef.current = Math.max(0, pendingAckCountRef.current - 1);
      setIsActionPending(pendingAckCountRef.current > 0);
    }
  }, []);

  const joinWithNickname = useCallback(
    async (
      nickname: string,
      appearance?: { avatar?: PlayerAvatarId; color?: PlayerColorId },
    ): Promise<boolean> => {
      const data = await runAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname,
        ...(appearance?.avatar ? { avatar: appearance.avatar } : {}),
        ...(appearance?.color ? { color: appearance.color } : {}),
      });
      if (!data) {
        return false;
      }

      const nextSession: RoomSession = {
        roomCode: data.roomCode,
        playerId: data.playerId,
        sessionToken: data.sessionToken,
        nickname: nickname.trim(),
      };
      saveRoomSession(nextSession);
      setSession(nextSession);
      setRoom(data.room);
      setKickedReason(null);
      return true;
    },
    [roomCode, runAck],
  );

  const leaveRoom = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.ROOM_LEAVE, {});
    clearRoomSession(roomCode);
    setSession(null);
    setRoom(null);
    setGamePublic(null);
    setGamePrivate(null);
  }, [roomCode, runAck]);

  const setReady = useCallback(
    async (isReady: boolean) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SET_READY, { isReady });
    },
    [runAck],
  );

  const setColor = useCallback(
    async (color: PlayerColorId) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SET_APPEARANCE, { color });
    },
    [runAck],
  );

  const setAppearance = useCallback(
    async (input: { avatar?: PlayerAvatarId; color?: PlayerColorId }) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SET_APPEARANCE, input);
    },
    [runAck],
  );

  const selectKingdom = useCallback(
    async (kingdomId: KingdomWarKingdomId) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SELECT_KINGDOM, { kingdomId });
    },
    [runAck],
  );

  const selectGame = useCallback(
    async (gameId: string) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId });
    },
    [runAck],
  );

  const pickRandomGame = useCallback(
    async (filter?: { duration?: GameDurationFilter; tag?: GameTag | 'any' }) => {
      return runAck<LobbyRandomPickPayload>(CLIENT_EVENTS.LOBBY_RANDOM_PICK, filter ?? {});
    },
    [runAck],
  );

  const updateGameSettings = useCallback(
    async (settings: unknown) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_UPDATE_SETTINGS, { settings });
    },
    [runAck],
  );

  const kickPlayer = useCallback(
    async (targetPlayerId: string) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_KICK, { targetPlayerId });
    },
    [runAck],
  );

  const transferHost = useCallback(
    async (targetPlayerId: string) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_TRANSFER_HOST, { targetPlayerId });
    },
    [runAck],
  );

  const setProfanityFilter = useCallback(
    async (enabled: boolean) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_SET_PROFANITY_FILTER, { enabled });
    },
    [runAck],
  );

  const addDevBot = useCallback(
    async (count = 1) => {
      await runAck<undefined>(CLIENT_EVENTS.LOBBY_DEV_ADD_BOT, { count });
    },
    [runAck],
  );

  const removeDevBots = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.LOBBY_DEV_REMOVE_BOTS, {});
  }, [runAck]);

  const startGame = useCallback(
    async (options?: { settings?: unknown; matchPlayerIds?: [string, string] }) => {
      const payload: Record<string, unknown> = {};
      if (options?.settings !== undefined) {
        payload.settings = options.settings;
      }
      if (options?.matchPlayerIds) {
        payload.matchPlayerIds = options.matchPlayerIds;
      }
      await runAck<undefined>(CLIENT_EVENTS.GAME_START, payload);
    },
    [runAck],
  );

  const startTournament = useCallback(
    async (gameIds: string[]) => {
      await runAck<undefined>(CLIENT_EVENTS.TOURNAMENT_START, { gameIds });
    },
    [runAck],
  );

  const continueTournament = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.TOURNAMENT_CONTINUE, {});
  }, [runAck]);

  const endTournamentEarly = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.TOURNAMENT_END_EARLY, {});
  }, [runAck]);

  const rematchTournament = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.TOURNAMENT_REMATCH, {});
  }, [runAck]);

  const sendGameAction = useCallback(
    async (action: unknown) => {
      await runAck<undefined>(CLIENT_EVENTS.GAME_ACTION, { action });
    },
    [runAck],
  );

  const sendGameStream = useCallback((payload: unknown) => {
    const socket = getSocket();
    if (socket?.connected) {
      socket.emit(CLIENT_EVENTS.GAME_STREAM, { payload });
    }
  }, []);

  const subscribeGameStream = useCallback((listener: (payload: GameStreamPayload) => void) => {
    streamListenersRef.current.add(listener);
    return () => {
      streamListenersRef.current.delete(listener);
    };
  }, []);

  const returnToLobby = useCallback(async () => {
    await runAck<undefined>(CLIENT_EVENTS.GAME_RETURN_TO_LOBBY, {});
  }, [runAck]);

  return {
    room,
    gamePublic,
    gamePrivate,
    gameStreamSnapshot,
    session,
    isRestoring,
    isActionPending,
    errorMessage,
    noticeMessage,
    kickedReason,
    randomPick,
    clearError,
    clearNotice,
    clearRandomPick,
    joinWithNickname,
    leaveRoom,
    setReady,
    setColor,
    setAppearance,
    selectKingdom,
    selectGame,
    pickRandomGame,
    updateGameSettings,
    kickPlayer,
    transferHost,
    setProfanityFilter,
    addDevBot,
    removeDevBots,
    startGame,
    startTournament,
    continueTournament,
    endTournamentEarly,
    rematchTournament,
    sendGameAction,
    sendGameStream,
    subscribeGameStream,
    returnToLobby,
  };
}
