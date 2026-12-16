import crypto from 'node:crypto';
import {
  DEFAULT_ERROR_MESSAGES,
  DEFAULT_MAX_PLAYERS,
  ERROR_CODES,
  PLAYER_COLOR_IDS,
  containsProfanity,
  type CreateOrJoinRoomAckData,
  type ErrorCode,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamSnapshotPayload,
  type PlayerColorId,
  type PublicPlayer,
  type PublicRoomState,
  type ReconnectRoomAckData,
} from '@parti/shared';
import { decideBotDecision } from '../bots/botAI';
import { BOT_DISPLAY_NAMES } from '../bots/botContent';
import type { ServerConfig } from '../config';
import type { AnyGameModule, GameRegistry } from '../games/registry';
import { captureServerException } from '../monitoring';
import { RoomCapacityError, RoomStore } from './roomStore';
import type { RoomServiceHooks, ServerPlayer, ServerRoom } from './types';

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
  }
}

function normalizeNickname(nickname: string): string {
  return nickname.trim().toLocaleLowerCase('tr-TR');
}

function safeTokenCompare(expected: string, actual: string): boolean {
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  const actualHash = crypto.createHash('sha256').update(actual).digest();
  return crypto.timingSafeEqual(expectedHash, actualHash);
}

const NON_TEXT_PAYLOAD_KEYS = new Set([
  'type',
  'id',
  'playerId',
  'targetPlayerId',
  'cardId',
  'roomCode',
  'sessionToken',
  'gameId',
  'strokeId',
  'color',
  'chosenColor',
  'tool',
  'size',
  'turnId',
  'stepId',
  'optionId',
  'answerId',
  'storyId',
  'locationName',
  'direction',
]);

function payloadContainsProfanity(value: unknown, depth = 0): boolean {
  if (depth > 4 || value === null || value === undefined) {
    return false;
  }
  if (typeof value === 'string') {
    return containsProfanity(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => payloadContainsProfanity(item, depth + 1));
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (NON_TEXT_PAYLOAD_KEYS.has(key) || key.endsWith('Id') || key.endsWith('Ids')) {
        continue;
      }
      if (payloadContainsProfanity(entry, depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

export class RoomService {
  private readonly store: RoomStore;
  private readonly registry: GameRegistry;
  private readonly config: ServerConfig;
  private readonly hooks: RoomServiceHooks;
  private readonly socketIndex = new Map<string, { roomCode: string; playerId: string }>();
  private joinSequence = 0;
  private droppedStreamCount = 0;

  constructor(
    registry: GameRegistry,
    config: ServerConfig,
    hooks: RoomServiceHooks = {},
    store: RoomStore = new RoomStore(),
  ) {
    this.registry = registry;
    this.config = config;
    this.hooks = hooks;
    this.store = store;
  }

  getRoom(roomCode: string): ServerRoom | undefined {
    return this.store.get(roomCode);
  }

  getPublicRoomState(roomCode: string): PublicRoomState | undefined {
    const room = this.store.get(roomCode);
    return room ? this.toPublicRoomState(room) : undefined;
  }

  getRoomCount(): number {
    return this.store.size();
  }

  getTotalPlayerCount(): number {
    let total = 0;
    for (const room of this.store.values()) {
      total += room.players.size;
    }
    return total;
  }

  getDroppedStreamCount(): number {
    return this.droppedStreamCount;
  }

  recordDroppedStream(): void {
    this.droppedStreamCount += 1;
  }

  getSocketContext(socketId: string): { room: ServerRoom; player: ServerPlayer } | null {
    const entry = this.socketIndex.get(socketId);
    if (!entry) {
      return null;
    }
    const room = this.store.get(entry.roomCode);
    if (!room) {
      this.socketIndex.delete(socketId);
      return null;
    }
    const player = room.players.get(entry.playerId);
    if (!player) {
      this.socketIndex.delete(socketId);
      return null;
    }
    return { room, player };
  }

  createRoom(nickname: string, socketId: string): CreateOrJoinRoomAckData {
    if (this.socketIndex.has(socketId)) {
      this.leaveRoom(socketId);
    }

    if (
      this.store.size() < 10_000 &&
      (this.store.size() >= this.config.maxRooms ||
        this.getTotalPlayerCount() >= this.config.maxTotalPlayers)
    ) {
      throw new AppError(ERROR_CODES.SERVER_CAPACITY_EXHAUSTED);
    }

    let code: string;
    try {
      code = this.store.generateUniqueCode();
    } catch (error) {
      if (error instanceof RoomCapacityError) {
        throw new AppError(ERROR_CODES.ROOM_CAPACITY_EXHAUSTED, error.message);
      }
      throw error;
    }

    const trimmedNickname = nickname.trim().replace(/\s+/g, ' ');
    if (containsProfanity(trimmedNickname)) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Takma adda uygunsuz ifade kullanılamaz.');
    }
    const player = this.createPlayer(trimmedNickname, socketId);

    const defaultGameId = this.registry.getDefaultGameId();
    const room: ServerRoom = {
      code,
      phase: 'lobby',
      hostPlayerId: player.id,
      maxPlayers: DEFAULT_MAX_PLAYERS,
      selectedGameId: defaultGameId,
      gameSettings: this.getDefaultGameSettings(defaultGameId),
      profanityFilterEnabled: true,
      players: new Map([[player.id, player]]),
      kickedPlayerIds: new Set(),
      kickedSocketIds: new Set(),
      kickedNormalizedNicknames: new Set(),
      gameState: null,
      lastEmittedSnapshotKey: null,
      createdAt: Date.now(),
      emptyRoomTimer: null,
      gameTickTimer: null,
      botTimer: null,
      botMemory: new Map(),
      lastTickAt: null,
    };

    this.store.set(room);
    this.socketIndex.set(socketId, { roomCode: room.code, playerId: player.id });

    const publicRoom = this.toPublicRoomState(room);
    this.hooks.onRoomCreated?.(room.code, room.players.size);
    this.hooks.onRoomUpdated?.(room.code, publicRoom);

    return {
      roomCode: room.code,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: publicRoom,
    };
  }

  joinRoom(roomCode: string, nickname: string, socketId: string): CreateOrJoinRoomAckData {
    const existingContext = this.socketIndex.get(socketId);
    if (existingContext && existingContext.roomCode !== roomCode) {
      this.leaveRoom(socketId);
    }

    const room = this.store.get(roomCode);
    if (!room) {
      throw new AppError(ERROR_CODES.ROOM_NOT_FOUND);
    }

    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    if (room.players.size >= room.maxPlayers) {
      throw new AppError(ERROR_CODES.ROOM_FULL);
    }

    if (this.getTotalPlayerCount() >= this.config.maxTotalPlayers) {
      throw new AppError(ERROR_CODES.SERVER_CAPACITY_EXHAUSTED);
    }

    const trimmedNickname = nickname.trim().replace(/\s+/g, ' ');
    if (room.profanityFilterEnabled && containsProfanity(trimmedNickname)) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Takma adda uygunsuz ifade kullanılamaz.');
    }
    const normalized = normalizeNickname(trimmedNickname);
    if (room.kickedSocketIds.has(socketId) || room.kickedNormalizedNicknames.has(normalized)) {
      throw new AppError(ERROR_CODES.KICKED_FROM_ROOM);
    }
    for (const existingPlayer of room.players.values()) {
      if (existingPlayer.normalizedNickname === normalized) {
        throw new AppError(ERROR_CODES.NICKNAME_TAKEN);
      }
    }

    if (existingContext && existingContext.roomCode === roomCode) {
      this.leaveRoom(socketId);
    }

    this.cancelEmptyRoomTimer(room);

    const usedColors = new Set(Array.from(room.players.values()).map((p) => p.color));
    const player = this.createPlayer(trimmedNickname, socketId, usedColors);
    if (room.players.size === 0 || !room.players.has(room.hostPlayerId)) {
      room.hostPlayerId = player.id;
    }

    room.players.set(player.id, player);
    this.socketIndex.set(socketId, { roomCode: room.code, playerId: player.id });

    const publicRoom = this.toPublicRoomState(room);
    this.hooks.onRoomUpdated?.(room.code, publicRoom);

    return {
      roomCode: room.code,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: publicRoom,
    };
  }

  reconnectPlayer(
    roomCode: string,
    playerId: string,
    sessionToken: string,
    socketId: string,
  ): ReconnectRoomAckData {
    const existingContext = this.socketIndex.get(socketId);
    if (
      existingContext &&
      (existingContext.roomCode !== roomCode || existingContext.playerId !== playerId)
    ) {
      this.leaveRoom(socketId);
    }

    const room = this.store.get(roomCode);
    if (!room) {
      throw new AppError(ERROR_CODES.ROOM_NOT_FOUND);
    }

    if (room.kickedPlayerIds.has(playerId) || room.kickedSocketIds.has(socketId)) {
      throw new AppError(ERROR_CODES.KICKED_FROM_ROOM);
    }

    const player = room.players.get(playerId);
    if (!player || !safeTokenCompare(player.sessionToken, sessionToken)) {
      throw new AppError(ERROR_CODES.INVALID_SESSION);
    }

    if (player.socketId && player.socketId !== socketId) {
      this.socketIndex.delete(player.socketId);
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }

    this.cancelEmptyRoomTimer(room);

    const wasDisconnected = !player.isConnected;
    player.isConnected = true;
    player.socketId = socketId;
    player.disconnectedAt = null;
    this.socketIndex.set(socketId, { roomCode: room.code, playerId: player.id });

    let returnedHookMutatedState = false;
    let gamePublic: GamePublicStatePayload | undefined;
    let gamePrivate: GamePrivateStatePayload | undefined;
    let gameStreamSnapshot: GameStreamSnapshotPayload | undefined;

    if (room.phase === 'playing' && room.gameState !== null) {
      const module = this.registry.get(room.selectedGameId);
      if (module) {
        try {
          if (wasDisconnected && typeof module.onPlayerReturn === 'function') {
            room.gameState = module.onPlayerReturn(room.gameState, player.id);
            returnedHookMutatedState = true;
          }
          gamePublic = {
            gameId: module.id,
            state: module.getPublicState(room.gameState),
            isFinished: module.isFinished(room.gameState),
          };
          gamePrivate = {
            gameId: module.id,
            state: module.getPrivateState(room.gameState, player.id),
          };
          if (typeof module.getStreamSnapshot === 'function') {
            const snapshot = module.getStreamSnapshot(room.gameState, player.id);
            if (snapshot !== null) {
              gameStreamSnapshot = {
                gameId: module.id,
                snapshot,
              };
            }
          }
        } catch (error) {
          captureServerException('roomService.reconnectPlayer', error, {
            roomCode: room.code,
            gameId: module.id,
          });
          this.abortGameToLobby(
            room,
            'Oyun durumu geri yüklenirken beklenmeyen bir hata oluştu, lobiye dönüldü.',
          );
          returnedHookMutatedState = false;
        }
      }
    }

    const publicRoom = this.toPublicRoomState(room);
    this.hooks.onRoomUpdated?.(room.code, publicRoom);

    if (returnedHookMutatedState) {
      this.emitGameStates(room);
    }

    return {
      room: publicRoom,
      gamePublic,
      gamePrivate,
      gameStreamSnapshot,
    };
  }

  handleDisconnect(socketId: string): void {
    const context = this.getSocketContext(socketId);
    if (!context) {
      this.socketIndex.delete(socketId);
      return;
    }

    const { room, player } = context;
    this.socketIndex.delete(socketId);

    if (player.socketId !== socketId) {
      return;
    }

    player.isConnected = false;
    player.socketId = null;
    player.disconnectedAt = Date.now();

    if (room.phase === 'playing' && room.gameState !== null) {
      const module = this.registry.get(room.selectedGameId);
      if (module && typeof module.onPlayerLeave === 'function') {
        try {
          const nextState = module.onPlayerLeave(room.gameState, player.id, false);
          if (nextState !== room.gameState) {
            room.gameState = nextState;
            this.emitGameStates(room);
          }
        } catch (error) {
          captureServerException('roomService.handleDisconnect', error, {
            roomCode: room.code,
            gameId: module.id,
          });
          this.abortGameToLobby(
            room,
            'Oyun sırasında beklenmeyen bir hata oluştu, lobiye dönüldü.',
          );
        }
      }
    }

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
    }

    player.reconnectTimer = setTimeout(() => {
      this.finalizeDisconnectedPlayer(room.code, player.id);
    }, this.config.reconnectGraceMs);

    if (this.countConnectedPlayers(room) === 0) {
      this.scheduleEmptyRoomDeletion(room);
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  leaveRoom(socketId: string): void {
    const context = this.getSocketContext(socketId);
    if (!context) {
      this.socketIndex.delete(socketId);
      return;
    }

    const { room, player } = context;
    this.socketIndex.delete(socketId);

    if (player.reconnectTimer) {
      clearTimeout(player.reconnectTimer);
      player.reconnectTimer = null;
    }

    room.players.delete(player.id);

    if (room.hostPlayerId === player.id) {
      room.hostPlayerId = this.selectNextHost(room);
    }

    if (this.countHumanPlayers(room) === 0) {
      this.stopGameTickLoop(room);
      this.stopBotLoop(room);
      room.botMemory.clear();
      room.gameState = null;
      room.phase = 'lobby';
      for (const [id, p] of room.players.entries()) {
        if (p.isBot) {
          room.players.delete(id);
        }
      }
    } else {
      this.handlePermanentPlayerRemoval(room, player.id);
    }

    if (this.countConnectedPlayers(room) === 0) {
      this.scheduleEmptyRoomDeletion(room);
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  setReady(socketId: string, isReady: boolean): void {
    const { room, player } = this.requireContext(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    player.isReady = isReady;
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  setPlayerColor(socketId: string, color: PlayerColorId): void {
    const { room, player } = this.requireContext(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    player.color = color;
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  transferHost(socketId: string, targetPlayerId: string): void {
    const { room, player: host } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    if (targetPlayerId === host.id) {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Zaten oda kurucususun.');
    }

    const target = room.players.get(targetPlayerId);
    if (!target) {
      throw new AppError(ERROR_CODES.PLAYER_NOT_FOUND);
    }

    if (!target.isConnected) {
      throw new AppError(
        ERROR_CODES.INVALID_ACTION,
        'Çevrimdışı bir oyuncuya hostluk devredilemez.',
      );
    }

    room.hostPlayerId = target.id;
    host.isReady = false;
    this.hooks.onRoomNotice?.(
      room.code,
      `Oda kuruculuğu ${target.nickname} oyuncusuna devredildi.`,
    );
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  setProfanityFilter(socketId: string, enabled: boolean): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }
    room.profanityFilterEnabled = enabled;
    this.hooks.onRoomNotice?.(
      room.code,
      enabled ? 'Küfür ve uygunsuz içerik filtresi açıldı.' : 'Küfür filtresi kapatıldı.',
    );
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  addDevBot(socketId: string, count = 1): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }
    if (room.players.size >= room.maxPlayers) {
      throw new AppError(ERROR_CODES.ROOM_FULL);
    }
    if (this.getTotalPlayerCount() >= this.config.maxTotalPlayers) {
      throw new AppError(ERROR_CODES.SERVER_CAPACITY_EXHAUSTED);
    }

    const safeCount = Math.max(1, Math.min(11, Math.floor(count)));
    let added = 0;

    for (let i = 0; i < safeCount; i += 1) {
      if (room.players.size >= room.maxPlayers) {
        break;
      }
      if (this.getTotalPlayerCount() >= this.config.maxTotalPlayers) {
        break;
      }

      const taken = new Set(Array.from(room.players.values()).map((p) => p.normalizedNickname));
      let botName = BOT_DISPLAY_NAMES.find((name) => !taken.has(normalizeNickname(name)));
      if (!botName) {
        let botIdx = 1;
        while (taken.has(normalizeNickname(`Bot ${botIdx}`))) {
          botIdx += 1;
        }
        botName = `Bot ${botIdx}`;
      }

      const usedColors = new Set(Array.from(room.players.values()).map((p) => p.color));
      const bot = this.createPlayer(botName, null, usedColors, true);
      room.players.set(bot.id, bot);
      added += 1;
    }

    if (added > 0) {
      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
    }
  }

  removeDevBots(socketId: string): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    let removed = false;
    for (const [id, player] of room.players.entries()) {
      if (player.isBot) {
        room.players.delete(id);
        removed = true;
      }
    }
    if (removed) {
      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
    }
  }

  selectGame(socketId: string, gameId: string): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    if (!this.registry.get(gameId)) {
      throw new AppError(ERROR_CODES.GAME_NOT_FOUND);
    }

    room.selectedGameId = gameId;
    room.gameSettings = this.getDefaultGameSettings(gameId);
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  updateGameSettings(socketId: string, rawSettings: unknown): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module) {
      throw new AppError(ERROR_CODES.GAME_NOT_FOUND);
    }

    if (!module.settingsSchema) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Seçili oyun için yapılandırılabilir ayar bulunmuyor.',
      );
    }

    const parsed = module.settingsSchema.safeParse(rawSettings);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        parsed.error.issues[0]?.message ?? 'Oyun ayarları geçersiz.',
      );
    }

    room.gameSettings = parsed.data;
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  kickPlayer(socketId: string, targetPlayerId: string): void {
    const { room, player: host } = this.requireHost(socketId);
    if (host.id === targetPlayerId) {
      throw new AppError(ERROR_CODES.CANNOT_KICK_SELF);
    }

    const target = room.players.get(targetPlayerId);
    if (!target) {
      throw new AppError(ERROR_CODES.PLAYER_NOT_FOUND);
    }

    if (target.reconnectTimer) {
      clearTimeout(target.reconnectTimer);
      target.reconnectTimer = null;
    }

    const targetSocketId = target.socketId;
    if (targetSocketId) {
      this.socketIndex.delete(targetSocketId);
      if (!target.isBot) {
        room.kickedSocketIds.add(targetSocketId);
      }
    }

    if (!target.isBot) {
      room.kickedPlayerIds.add(targetPlayerId);
      room.kickedNormalizedNicknames.add(target.normalizedNickname);
    }
    room.players.delete(targetPlayerId);

    if (room.players.size === 0) {
      this.stopGameTickLoop(room);
      this.stopBotLoop(room);
      room.botMemory.clear();
      room.gameState = null;
      room.phase = 'lobby';
    } else {
      this.handlePermanentPlayerRemoval(room, targetPlayerId);
    }

    if (this.countConnectedPlayers(room) === 0) {
      this.scheduleEmptyRoomDeletion(room);
    }

    if (targetSocketId) {
      this.hooks.onPlayerKicked?.(targetSocketId, 'Oda kurucusu tarafından odadan çıkarıldın.');
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  startGame(socketId: string, rawSettings?: unknown): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module) {
      throw new AppError(ERROR_CODES.GAME_NOT_FOUND);
    }

    const connectedPlayers = Array.from(room.players.values()).filter((p) => p.isConnected);
    if (connectedPlayers.length < module.minPlayers) {
      throw new AppError(
        ERROR_CODES.NOT_ENOUGH_PLAYERS,
        `Bu oyun için en az ${module.minPlayers} bağlı oyuncu gerekiyor.`,
      );
    }

    if (connectedPlayers.length > module.maxPlayers) {
      throw new AppError(
        ERROR_CODES.TOO_MANY_PLAYERS,
        `Bu oyun en fazla ${module.maxPlayers} oyuncu ile oynanabilir.`,
      );
    }

    const unreadyPlayer = connectedPlayers.find((p) => p.id !== room.hostPlayerId && !p.isReady);
    if (unreadyPlayer) {
      throw new AppError(ERROR_CODES.PLAYERS_NOT_READY);
    }

    const playerInfos = connectedPlayers.map((p) => ({ id: p.id, nickname: p.nickname }));
    let parsedSettings: unknown = undefined;
    if (module.settingsSchema) {
      const settingsInput = rawSettings !== undefined ? rawSettings : (room.gameSettings ?? {});
      const parsed = module.settingsSchema.safeParse(settingsInput);
      if (!parsed.success) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          parsed.error.issues[0]?.message ?? 'Oyun ayarları geçersiz.',
        );
      }
      if (typeof module.validateSettings === 'function') {
        const validationError = module.validateSettings(playerInfos, parsed.data);
        if (validationError) {
          throw new AppError(ERROR_CODES.VALIDATION_ERROR, validationError);
        }
      }
      parsedSettings = parsed.data;
      room.gameSettings = parsed.data;
    }

    try {
      room.gameState = module.createInitialState(playerInfos, parsedSettings);
    } catch (error) {
      captureServerException('roomService.startGame', error, {
        roomCode: room.code,
        gameId: module.id,
      });
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'Oyun başlatılırken beklenmeyen bir hata oluştu.',
      );
    }
    room.lastEmittedSnapshotKey = null;
    room.botMemory.clear();
    room.phase = 'playing';

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
    this.emitGameStates(room);

    if (typeof module.onTick === 'function' && !module.isFinished(room.gameState)) {
      this.startGameTickLoop(room, module);
    }
    if (this.hasBots(room) && !module.isFinished(room.gameState)) {
      this.startBotLoop(room);
    }
  }

  handleGameAction(socketId: string, rawAction: unknown): void {
    const { room, player } = this.requireContext(socketId);
    if (room.phase !== 'playing' || room.gameState === null) {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Şu anda aktif bir oyun yok.');
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module) {
      throw new AppError(ERROR_CODES.GAME_NOT_FOUND);
    }

    const parsedAction = module.actionSchema.safeParse(rawAction);
    if (!parsedAction.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        parsedAction.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
      );
    }

    if (room.profanityFilterEnabled && payloadContainsProfanity(parsedAction.data)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Metinde uygunsuz ifade tespit edildi. Host lobiden filtreyi kapatabilir.',
      );
    }

    let result: ReturnType<typeof module.handleAction>;
    try {
      result = module.handleAction(room.gameState, player.id, parsedAction.data, {
        hostPlayerId: room.hostPlayerId,
      });
    } catch (error) {
      captureServerException('roomService.handleGameAction', error, {
        roomCode: room.code,
        gameId: module.id,
      });
      this.abortGameToLobby(room, 'Oyun sırasında beklenmeyen bir hata oluştu, lobiye dönüldü.');
      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
      return;
    }

    if (!result.ok) {
      throw new AppError(result.code, result.message);
    }

    room.gameState = result.state;
    if (module.isFinished(room.gameState)) {
      this.stopGameTickLoop(room);
      this.stopBotLoop(room);
    }

    this.emitGameStates(room);
  }

  handleGameStream(socketId: string, rawPayload: unknown): boolean {
    const context = this.getSocketContext(socketId);
    if (!context) {
      this.recordDroppedStream();
      return false;
    }

    const { room, player } = context;
    if (room.phase !== 'playing' || room.gameState === null) {
      this.recordDroppedStream();
      return false;
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module || !module.streamSchema || typeof module.handleStream !== 'function') {
      this.recordDroppedStream();
      return false;
    }

    const parsed = module.streamSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.recordDroppedStream();
      return false;
    }

    try {
      const result = module.handleStream(room.gameState, player.id, parsed.data);
      if (!result.ok) {
        this.recordDroppedStream();
        return false;
      }

      room.gameState = result.state;
      if (result.broadcast !== undefined) {
        this.hooks.onGameStream?.(room.code, socketId, {
          gameId: module.id,
          payload: result.broadcast,
        });
      }
      return true;
    } catch (error) {
      captureServerException('roomService.handleGameStream', error, {
        roomCode: room.code,
        gameId: module.id,
      });
      this.recordDroppedStream();
      return false;
    }
  }

  returnToLobby(socketId: string): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'playing') {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Oda zaten lobide.');
    }

    this.stopGameTickLoop(room);
    this.stopBotLoop(room);
    room.botMemory.clear();
    room.gameState = null;
    room.lastEmittedSnapshotKey = null;
    room.phase = 'lobby';
    for (const player of room.players.values()) {
      player.isReady = Boolean(player.isBot);
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  destroy(): void {
    for (const room of this.store.values()) {
      this.clearRoomTimers(room);
    }
    this.socketIndex.clear();
  }

  private createPlayer(
    nickname: string,
    socketId: string | null,
    usedColors?: ReadonlySet<PlayerColorId>,
    isBot = false,
  ): ServerPlayer {
    this.joinSequence += 1;
    const availableColor = usedColors
      ? PLAYER_COLOR_IDS.find((color) => !usedColors.has(color))
      : PLAYER_COLOR_IDS[0];
    const color =
      availableColor ?? PLAYER_COLOR_IDS[(this.joinSequence - 1) % PLAYER_COLOR_IDS.length]!;
    return {
      id: crypto.randomUUID(),
      sessionToken: crypto.randomBytes(24).toString('hex'),
      nickname,
      normalizedNickname: normalizeNickname(nickname),
      color,
      isReady: isBot,
      isConnected: true,
      isBot,
      socketId,
      joinedAt: this.joinSequence,
      disconnectedAt: null,
      reconnectTimer: null,
    };
  }

  private requireContext(socketId: string): { room: ServerRoom; player: ServerPlayer } {
    const context = this.getSocketContext(socketId);
    if (!context) {
      throw new AppError(ERROR_CODES.UNAUTHORIZED);
    }
    return context;
  }

  private requireHost(socketId: string): { room: ServerRoom; player: ServerPlayer } {
    const context = this.requireContext(socketId);
    if (context.room.hostPlayerId !== context.player.id) {
      throw new AppError(ERROR_CODES.NOT_HOST);
    }
    return context;
  }

  private finalizeDisconnectedPlayer(roomCode: string, playerId: string): void {
    const room = this.store.get(roomCode);
    if (!room) {
      return;
    }

    const player = room.players.get(playerId);
    if (!player || player.isConnected) {
      return;
    }

    player.reconnectTimer = null;
    room.players.delete(playerId);

    if (room.hostPlayerId === playerId) {
      room.hostPlayerId = this.selectNextHost(room);
    }

    if (this.countHumanPlayers(room) === 0) {
      this.stopGameTickLoop(room);
      this.stopBotLoop(room);
      room.botMemory.clear();
      room.gameState = null;
      room.phase = 'lobby';
      for (const [id, p] of room.players.entries()) {
        if (p.isBot) {
          room.players.delete(id);
        }
      }
    } else {
      this.handlePermanentPlayerRemoval(room, playerId);
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  private getDefaultGameSettings(gameId: string): unknown {
    const module = this.registry.get(gameId);
    if (!module?.settingsSchema) {
      return null;
    }
    const parsed = module.settingsSchema.safeParse({});
    return parsed.success ? parsed.data : null;
  }

  private handlePermanentPlayerRemoval(room: ServerRoom, playerId: string): void {
    if (room.phase !== 'playing' || room.gameState === null) {
      return;
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module) {
      return;
    }

    const minToContinue = module.minPlayersToContinue ?? module.minPlayers;
    if (!module.isFinished(room.gameState) && room.players.size < minToContinue) {
      this.abortGameToLobby(
        room,
        `Aktif oyuncu sayısı ${minToContinue}'ün altına düştüğü için oyun sonlandırıldı ve lobiye dönüldü.`,
      );
      return;
    }

    if (typeof module.onPlayerLeave === 'function') {
      try {
        const nextState = module.onPlayerLeave(room.gameState, playerId, true);
        if (nextState !== room.gameState) {
          room.gameState = nextState;
          if (module.isFinished(nextState)) {
            this.stopGameTickLoop(room);
            this.stopBotLoop(room);
          }
          this.emitGameStates(room);
        }
      } catch (error) {
        captureServerException('roomService.handlePermanentPlayerRemoval', error, {
          roomCode: room.code,
          gameId: module.id,
        });
        this.abortGameToLobby(room, 'Oyun sırasında beklenmeyen bir hata oluştu, lobiye dönüldü.');
      }
    }
  }

  private abortGameToLobby(room: ServerRoom, noticeMessage: string): void {
    this.stopGameTickLoop(room);
    this.stopBotLoop(room);
    room.botMemory.clear();
    room.gameState = null;
    room.lastEmittedSnapshotKey = null;
    room.phase = 'lobby';
    for (const player of room.players.values()) {
      player.isReady = Boolean(player.isBot);
    }
    if (room.players.size > 0) {
      this.hooks.onRoomNotice?.(room.code, noticeMessage);
    }
  }

  private selectNextHost(room: ServerRoom): string {
    const players = Array.from(room.players.values())
      .filter((p) => !p.isBot)
      .sort((a, b) => a.joinedAt - b.joinedAt);
    const connected = players.find((p) => p.isConnected);
    return connected?.id ?? players[0]?.id ?? '';
  }

  private countConnectedPlayers(room: ServerRoom): number {
    let count = 0;
    for (const player of room.players.values()) {
      if (player.isConnected && !player.isBot) {
        count += 1;
      }
    }
    return count;
  }

  private countHumanPlayers(room: ServerRoom): number {
    let count = 0;
    for (const player of room.players.values()) {
      if (!player.isBot) {
        count += 1;
      }
    }
    return count;
  }

  private hasBots(room: ServerRoom): boolean {
    for (const player of room.players.values()) {
      if (player.isBot) {
        return true;
      }
    }
    return false;
  }

  stepBotsNow(
    roomCode: string,
    options: { fastMode?: boolean; now?: number; rng?: () => number } = {},
  ): number {
    const room = this.store.get(roomCode);
    if (!room || room.phase !== 'playing' || room.gameState === null) {
      return 0;
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module || module.isFinished(room.gameState)) {
      this.stopBotLoop(room);
      return 0;
    }

    const now = options.now ?? Date.now();
    const rng = options.rng ?? Math.random;
    const fastMode = options.fastMode ?? false;
    let executed = 0;

    for (const player of room.players.values()) {
      if (!player.isBot) {
        continue;
      }
      if (
        room.phase !== 'playing' ||
        room.gameState === null ||
        module.isFinished(room.gameState)
      ) {
        break;
      }

      try {
        const publicState = module.getPublicState(room.gameState);
        const privateState = module.getPrivateState(room.gameState, player.id);
        const decision = decideBotDecision({
          gameId: module.id,
          botId: player.id,
          publicState,
          privateState,
          now,
          memory: room.botMemory,
          rng,
          fastMode,
        });

        if (!decision) {
          continue;
        }

        if (decision.kind === 'stream') {
          if (module.streamSchema && typeof module.handleStream === 'function') {
            for (const rawPayload of decision.payloads) {
              if (room.gameState === null) break;
              const parsed = module.streamSchema.safeParse(rawPayload);
              if (!parsed.success) continue;
              const streamRes = module.handleStream(room.gameState, player.id, parsed.data);
              if (streamRes.ok) {
                room.gameState = streamRes.state;
                executed += 1;
                if (streamRes.broadcast !== undefined) {
                  this.hooks.onGameStream?.(room.code, '', {
                    gameId: module.id,
                    payload: streamRes.broadcast,
                  });
                }
              }
            }
          }
          if (decision.thenAction !== undefined && room.gameState !== null) {
            if (this.applyBotAction(room, player.id, module, decision.thenAction)) {
              executed += 1;
            }
          }
        } else if (this.applyBotAction(room, player.id, module, decision.action)) {
          executed += 1;
        }
      } catch {
        // Bot hamlesi yarış durumunda reddedilirse oyunu etkilemeden bir sonraki tick beklenir
      }
    }

    if (room.gameState !== null && module.isFinished(room.gameState)) {
      this.stopGameTickLoop(room);
      this.stopBotLoop(room);
    }

    return executed;
  }

  private applyBotAction(
    room: ServerRoom,
    botPlayerId: string,
    module: AnyGameModule,
    rawAction: unknown,
  ): boolean {
    if (room.gameState === null) {
      return false;
    }
    const parsedAction = module.actionSchema.safeParse(rawAction);
    if (!parsedAction.success) {
      return false;
    }
    const result = module.handleAction(room.gameState, botPlayerId, parsedAction.data, {
      hostPlayerId: room.hostPlayerId,
    });
    if (!result.ok) {
      return false;
    }
    room.gameState = result.state;
    this.emitGameStates(room);
    return true;
  }

  private startBotLoop(room: ServerRoom): void {
    this.stopBotLoop(room);
    room.botTimer = setInterval(() => {
      const current = this.store.get(room.code);
      if (
        !current ||
        current.phase !== 'playing' ||
        current.gameState === null ||
        !this.hasBots(current)
      ) {
        if (current) {
          this.stopBotLoop(current);
        }
        return;
      }
      this.stepBotsNow(current.code);
    }, 500);
  }

  private stopBotLoop(room: ServerRoom): void {
    if (room.botTimer) {
      clearInterval(room.botTimer);
      room.botTimer = null;
    }
  }

  private scheduleEmptyRoomDeletion(room: ServerRoom): void {
    if (room.emptyRoomTimer) {
      return;
    }

    room.emptyRoomTimer = setTimeout(() => {
      const current = this.store.get(room.code);
      if (!current) {
        return;
      }
      current.emptyRoomTimer = null;
      if (this.countConnectedPlayers(current) > 0) {
        return;
      }

      this.clearRoomTimers(current);
      this.store.delete(current.code);
      this.hooks.onRoomDeleted?.(current.code, 'empty_ttl');
    }, this.config.emptyRoomTtlMs);
  }

  private cancelEmptyRoomTimer(room: ServerRoom): void {
    if (room.emptyRoomTimer) {
      clearTimeout(room.emptyRoomTimer);
      room.emptyRoomTimer = null;
    }
  }

  private startGameTickLoop(room: ServerRoom, module: AnyGameModule): void {
    this.stopGameTickLoop(room);
    if (typeof module.onTick !== 'function') {
      return;
    }

    room.lastTickAt = Date.now();
    room.gameTickTimer = setInterval(() => {
      const current = this.store.get(room.code);
      if (!current || current.phase !== 'playing' || current.gameState === null) {
        this.stopGameTickLoop(room);
        return;
      }

      const activeModule = this.registry.get(current.selectedGameId);
      if (!activeModule || typeof activeModule.onTick !== 'function') {
        this.stopGameTickLoop(current);
        return;
      }

      const now = Date.now();
      const dtMs = Math.max(0, now - (current.lastTickAt ?? now));
      current.lastTickAt = now;

      const prevState = current.gameState;
      try {
        const nextState = activeModule.onTick(prevState, dtMs);
        if (nextState !== prevState) {
          current.gameState = nextState;
          this.emitGameStates(current);
          if (activeModule.isFinished(nextState)) {
            this.stopGameTickLoop(current);
            this.stopBotLoop(current);
          }
        }
      } catch (error) {
        captureServerException('roomService.onTick', error, {
          roomCode: current.code,
          gameId: activeModule.id,
        });
        this.abortGameToLobby(
          current,
          'Oyun zamanlayıcısında beklenmeyen bir hata oluştu, lobiye dönüldü.',
        );
        this.hooks.onRoomUpdated?.(current.code, this.toPublicRoomState(current));
      }
    }, this.config.gameTickMs);
  }

  private stopGameTickLoop(room: ServerRoom): void {
    if (room.gameTickTimer) {
      clearInterval(room.gameTickTimer);
      room.gameTickTimer = null;
    }
    room.lastTickAt = null;
  }

  private clearRoomTimers(room: ServerRoom): void {
    this.cancelEmptyRoomTimer(room);
    this.stopGameTickLoop(room);
    this.stopBotLoop(room);
    room.botMemory.clear();
    for (const player of room.players.values()) {
      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
        player.reconnectTimer = null;
      }
      if (player.socketId) {
        this.socketIndex.delete(player.socketId);
      }
    }
  }

  private emitGameStates(room: ServerRoom): void {
    if (room.phase !== 'playing' || room.gameState === null) {
      return;
    }

    const module = this.registry.get(room.selectedGameId);
    if (!module) {
      return;
    }

    try {
      const publicPayload: GamePublicStatePayload = {
        gameId: module.id,
        state: module.getPublicState(room.gameState),
        isFinished: module.isFinished(room.gameState),
      };

      const privatePayloadsBySocketId = new Map<string, GamePrivateStatePayload>();
      for (const player of room.players.values()) {
        if (player.isConnected && player.socketId && !player.isBot) {
          privatePayloadsBySocketId.set(player.socketId, {
            gameId: module.id,
            state: module.getPrivateState(room.gameState, player.id),
          });
        }
      }

      this.hooks.onGameStateUpdated?.(room.code, publicPayload, privatePayloadsBySocketId);

      if (
        typeof module.getSnapshotKey === 'function' &&
        typeof module.getStreamSnapshot === 'function'
      ) {
        const nextKey = module.getSnapshotKey(room.gameState);
        if (nextKey !== null && nextKey !== room.lastEmittedSnapshotKey) {
          room.lastEmittedSnapshotKey = nextKey;
          for (const player of room.players.values()) {
            if (!player.isConnected || !player.socketId || player.isBot) {
              continue;
            }
            const snapshot = module.getStreamSnapshot(room.gameState, player.id);
            if (snapshot !== null) {
              this.hooks.onGameStreamSnapshot?.(player.socketId, {
                gameId: module.id,
                snapshot,
              });
            }
          }
        }
      }
    } catch (error) {
      captureServerException('roomService.emitGameStates', error, {
        roomCode: room.code,
        gameId: module.id,
      });
      this.abortGameToLobby(
        room,
        'Oyun durumu hazırlanırken beklenmeyen bir hata oluştu, lobiye dönüldü.',
      );
      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
    }
  }

  private toPublicRoomState(room: ServerRoom): PublicRoomState {
    const players: PublicPlayer[] = Array.from(room.players.values())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((player) => ({
        id: player.id,
        nickname: player.nickname,
        color: player.color,
        isHost: player.id === room.hostPlayerId,
        isReady: player.isReady,
        isConnected: player.isConnected,
        isBot: player.isBot,
      }));

    return {
      code: room.code,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      maxPlayers: room.maxPlayers,
      selectedGameId: room.selectedGameId,
      gameSettings: room.gameSettings,
      profanityFilterEnabled: room.profanityFilterEnabled,
      availableGames: this.registry.listSummaries(),
      players,
    };
  }
}
