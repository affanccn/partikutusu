import crypto from 'node:crypto';
import {
  BACKROOMS_GAME_ID,
  DEFAULT_ERROR_MESSAGES,
  DEFAULT_MAX_PLAYERS,
  DEFAULT_PLAYER_AVATAR,
  ERROR_CODES,
  KINGDOM_WAR_KINGDOM_IDS,
  PLAYER_AVATARS,
  PLAYER_COLOR_IDS,
  ROOM_REACTION_EMOJIS,
  SKY_DROP_GAME_ID,
  TOURNAMENT_BETWEEN_DURATION_MS,
  TOURNAMENT_INTRO_DURATION_MS,
  TOURNAMENT_MAX_GAMES,
  TOURNAMENT_MIN_GAMES,
  buildStandingsFromScores,
  buildTwoPlayerMatchSchedule,
  calculateTournamentRoundPoints,
  computeTournamentWinnerIds,
  containsProfanity,
  isValidPlayerAvatar,
  isValidPlayerColor,
  matchesDurationFilter,
  sortTournamentParticipants,
  type CreateOrJoinRoomAckData,
  type ErrorCode,
  type GameDurationFilter,
  type GameFinalStanding,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamSnapshotPayload,
  type GameTag,
  type KingdomWarKingdomId,
  type LobbyRandomPickPayload,
  type PlayerAvatarId,
  type PlayerColorId,
  type PublicPlayer,
  type PublicRoomState,
  type PublicTournamentState,
  type ReconnectRoomAckData,
  type RoomReactionEmoji,
  type TournamentGameEntry,
  type TournamentParticipantState,
} from '@parti/shared';
import { decideBotDecision } from '../bots/botAI';
import { BOT_DISPLAY_NAMES } from '../bots/botContent';
import type { ServerConfig } from '../config';
import type { AnyGameModule, GameRegistry } from '../games/registry';
import { captureServerException } from '../monitoring';
import { ReactionRateLimiter } from '../socket/reactionRateLimiter';
import { RoomCapacityError, RoomStore } from './roomStore';
import type { RoomServiceHooks, ServerPlayer, ServerRoom, ServerTournamentState } from './types';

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
  private readonly reactionRateLimiter = new ReactionRateLimiter();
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

  createRoom(
    nickname: string,
    socketId: string,
    appearance?: { avatar?: string; color?: string },
  ): CreateOrJoinRoomAckData {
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
    const player = this.createPlayer(trimmedNickname, socketId, undefined, false, appearance);

    const defaultGameId = this.registry.getDefaultGameId();
    const room: ServerRoom = {
      code,
      phase: 'lobby',
      hostPlayerId: player.id,
      maxPlayers: DEFAULT_MAX_PLAYERS,
      selectedGameId: defaultGameId,
      lastPlayedGameId: null,
      gameSettings: this.getDefaultGameSettings(defaultGameId),
      profanityFilterEnabled: true,
      players: new Map([[player.id, player]]),
      kickedPlayerIds: new Set(),
      kickedSocketIds: new Set(),
      kickedNormalizedNicknames: new Set(),
      gameState: null,
      activeMatchPlayerIds: null,
      lastEmittedSnapshotKey: null,
      tournament: null,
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

  joinRoom(
    roomCode: string,
    nickname: string,
    socketId: string,
    appearance?: { avatar?: string; color?: string },
  ): CreateOrJoinRoomAckData {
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

    const selectedGame = this.registry.get(room.selectedGameId);
    const roomCapacity =
      selectedGame?.id === BACKROOMS_GAME_ID || selectedGame?.id === SKY_DROP_GAME_ID
        ? Math.min(room.maxPlayers, selectedGame.maxPlayers)
        : room.maxPlayers;
    if (room.players.size >= roomCapacity) {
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
    const usedAvatars = new Set(Array.from(room.players.values()).map((p) => p.avatar));
    const player = this.createPlayer(
      trimmedNickname,
      socketId,
      usedColors,
      false,
      appearance,
      usedAvatars,
    );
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
    if (!isValidPlayerAvatar(player.avatar)) {
      player.avatar = DEFAULT_PLAYER_AVATAR;
    }
    if (!isValidPlayerColor(player.color)) {
      player.color = PLAYER_COLOR_IDS[0];
    }
    this.socketIndex.set(socketId, { roomCode: room.code, playerId: player.id });

    let returnedHookMutatedState = false;
    let gamePublic: GamePublicStatePayload | undefined;
    let gamePrivate: GamePrivateStatePayload | undefined;
    let gameStreamSnapshot: GameStreamSnapshotPayload | undefined;

    const isGameRunning =
      room.phase === 'playing' &&
      room.gameState !== null &&
      (!room.tournament || room.tournament.phase === 'PLAYING_GAME');

    if (isGameRunning) {
      const module = this.registry.get(room.selectedGameId);
      if (module) {
        const activeIds = room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
        const isSpectator = activeIds !== null && !activeIds.includes(player.id);
        try {
          if (wasDisconnected && !isSpectator && typeof module.onPlayerReturn === 'function') {
            room.gameState = module.onPlayerReturn(room.gameState, player.id);
            returnedHookMutatedState = true;
          }
          gamePublic = {
            gameId: module.id,
            state: module.getPublicState(room.gameState),
            isFinished: module.isFinished(room.gameState),
            ...(activeIds ? { activePlayerIds: [...activeIds] } : {}),
          };
          gamePrivate = isSpectator
            ? {
                gameId: module.id,
                state: null,
                isSpectator: true,
              }
            : {
                gameId: module.id,
                state: module.getPrivateState(room.gameState, player.id),
              };
          if (!isSpectator && typeof module.getStreamSnapshot === 'function') {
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
      const activeIds = room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
      const isParticipant = !activeIds || activeIds.includes(player.id);
      const module = this.registry.get(room.selectedGameId);
      if (isParticipant && module && typeof module.onPlayerLeave === 'function') {
        try {
          const nextState = module.onPlayerLeave(room.gameState, player.id, false);
          if (nextState !== room.gameState) {
            room.gameState = nextState;
            this.emitGameStates(room);
            if (module.isFinished(nextState)) {
              this.stopGameTickLoop(room);
              this.stopBotLoop(room);
              if (room.tournament && room.tournament.phase === 'PLAYING_GAME') {
                this.onActiveGameFinishedInTournament(room, module);
              }
            }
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
      this.clearTournamentTimer(room);
      room.tournament = null;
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
    this.setPlayerAppearance(socketId, { color });
  }

  setPlayerAppearance(
    socketId: string,
    input: { avatar?: PlayerAvatarId; color?: PlayerColorId },
  ): void {
    const { room, player } = this.requireContext(socketId);
    const canEditInTournament =
      room.tournament !== null &&
      (room.tournament.phase === 'INTRO' || room.tournament.phase === 'BETWEEN_GAMES');

    if (room.phase !== 'lobby' && !canEditInTournament) {
      throw new AppError(
        ERROR_CODES.GAME_ALREADY_STARTED,
        'Avatar ve renk yalnızca lobide veya oyunlar arasında değiştirilebilir.',
      );
    }

    if (input.color !== undefined && input.color !== player.color) {
      for (const other of room.players.values()) {
        if (other.id !== player.id && other.color === input.color) {
          throw new AppError(ERROR_CODES.COLOR_TAKEN);
        }
      }
      player.color = input.color;
    }

    if (input.avatar !== undefined) {
      player.avatar = input.avatar;
    }

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  setPlayerKingdom(socketId: string, kingdomId: KingdomWarKingdomId): void {
    const { room, player } = this.requireContext(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(
        ERROR_CODES.GAME_ALREADY_STARTED,
        'Krallık seçimi yalnızca lobide değiştirilebilir.',
      );
    }
    player.kingdomId = kingdomId;
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  sendReaction(socketId: string, emoji: RoomReactionEmoji, now: number = Date.now()): boolean {
    const context = this.getSocketContext(socketId);
    if (!context) {
      return false;
    }
    if (!ROOM_REACTION_EMOJIS.includes(emoji)) {
      return false;
    }
    const { room, player } = context;
    if (!this.reactionRateLimiter.consume(player.id, now)) {
      return false;
    }
    this.hooks.onRoomReaction?.(room.code, {
      playerId: player.id,
      emoji,
      ts: now,
    });
    return true;
  }

  pickRandomGame(
    socketId: string,
    filter: { duration?: GameDurationFilter; tag?: GameTag | 'any' } = {},
    rng: () => number = Math.random,
  ): LobbyRandomPickPayload {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    const duration = filter.duration ?? 'any';
    const tag = filter.tag ?? 'any';
    const connectedCount = Array.from(room.players.values()).filter((p) => p.isConnected).length;
    if (connectedCount < 2) {
      throw new AppError(
        ERROR_CODES.NOT_ENOUGH_PLAYERS,
        'Rastgele oyun seçimi için odada en az 2 bağlı oyuncu gerekiyor.',
      );
    }

    const candidates = this.registry.listSummaries().filter((g) => {
      if (g.maxPlayers < 2) return false;
      if (g.matchFormat === 'two-player-match') {
        if (connectedCount < 2) return false;
      } else if (connectedCount < g.minPlayers || connectedCount > g.maxPlayers) {
        return false;
      }
      if (room.lastPlayedGameId && g.id === room.lastPlayedGameId) return false;
      if (!matchesDurationFilter(g.estimatedMinutes, duration)) return false;
      if (tag !== 'any' && !g.tags.includes(tag)) return false;
      return true;
    });

    if (candidates.length === 0) {
      throw new AppError(
        ERROR_CODES.INVALID_ACTION,
        `Seçili filtre ve ${connectedCount} oyuncu için uygun başka oyun bulunamadı.`,
      );
    }

    const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
    const picked = candidates[idx]!;
    const payload: LobbyRandomPickPayload = {
      pickedGameId: picked.id,
      candidates: candidates.map((c) => c.id),
      pickedAt: Date.now(),
      filter: { duration, tag },
    };

    this.hooks.onLobbyRandomPick?.(room.code, payload);
    return payload;
  }

  startTournament(
    socketId: string,
    gameIds: readonly string[],
    options: { introDurationMs?: number; betweenDurationMs?: number } = {},
  ): void {
    const { room } = this.requireHost(socketId);
    if (room.phase !== 'lobby') {
      throw new AppError(ERROR_CODES.GAME_ALREADY_STARTED);
    }
    if (gameIds.length < TOURNAMENT_MIN_GAMES || gameIds.length > TOURNAMENT_MAX_GAMES) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Turnuva için ${TOURNAMENT_MIN_GAMES} ile ${TOURNAMENT_MAX_GAMES} arasında oyun seçilmelidir.`,
      );
    }

    const connectedPlayers = Array.from(room.players.values()).filter((p) => p.isConnected);
    if (connectedPlayers.length < 2) {
      throw new AppError(
        ERROR_CODES.NOT_ENOUGH_PLAYERS,
        'Turnuva başlatmak için en az 2 bağlı oyuncu gerekiyor.',
      );
    }

    const unreadyPlayer = connectedPlayers.find((p) => p.id !== room.hostPlayerId && !p.isReady);
    if (unreadyPlayer) {
      throw new AppError(ERROR_CODES.PLAYERS_NOT_READY);
    }

    const entries: TournamentGameEntry[] = [];
    for (let i = 0; i < gameIds.length; i += 1) {
      const gid = gameIds[i]!;
      const mod = this.registry.get(gid);
      if (!mod) {
        throw new AppError(ERROR_CODES.GAME_NOT_FOUND, `Seçilen oyun bulunamadı: ${gid}`);
      }
      const format = mod.matchFormat ?? 'all-players';
      if (format === 'two-player-match') {
        if (connectedPlayers.length < 2 || mod.minPlayers > 2 || mod.maxPlayers < 2) {
          throw new AppError(
            ERROR_CODES.NOT_ENOUGH_PLAYERS,
            `${mod.name} mevcut oyuncu sayısıyla başlatılamaz.`,
          );
        }
      } else {
        if (connectedPlayers.length < mod.minPlayers) {
          throw new AppError(
            ERROR_CODES.NOT_ENOUGH_PLAYERS,
            `${mod.name} en az ${mod.minPlayers} kişi ister.`,
          );
        }
        if (connectedPlayers.length > mod.maxPlayers) {
          throw new AppError(
            ERROR_CODES.TOO_MANY_PLAYERS,
            `${mod.name} en fazla ${mod.maxPlayers} kişi destekler.`,
          );
        }
      }
      entries.push({
        index: i,
        gameId: mod.id,
        gameName: mod.name,
        matchFormat: format,
        status: 'pending',
      });
    }

    const introDurationMs = options.introDurationMs ?? TOURNAMENT_INTRO_DURATION_MS;
    const betweenDurationMs = options.betweenDurationMs ?? TOURNAMENT_BETWEEN_DURATION_MS;
    const now = Date.now();

    const participants: TournamentParticipantState[] = connectedPlayers.map((p) => ({
      playerId: p.id,
      nickname: p.nickname,
      totalPoints: 0,
      gameWins: 0,
      lastGameRank: null,
      hasLeft: false,
    }));

    room.tournament = {
      phase: 'INTRO',
      currentGameIndex: 0,
      games: entries,
      participants,
      subMatchSchedule: [],
      activeSubMatchIndex: 0,
      subMatchPoints: {},
      activePlayerIds: null,
      winnerIds: [],
      phaseEndsAt: now + introDurationMs,
      phaseTimer: null,
      statusMessage: `${entries.length} oyunluk turnuva başlıyor!`,
      introDurationMs,
      betweenDurationMs,
    };

    room.gameState = null;
    room.lastEmittedSnapshotKey = null;
    room.botMemory.clear();
    room.phase = 'playing';

    this.scheduleTournamentAdvance(room, introDurationMs);
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  continueTournament(socketId: string): void {
    const { room } = this.requireHost(socketId);
    if (!room.tournament) {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Aktif bir turnuva bulunmuyor.');
    }
    if (room.tournament.phase !== 'INTRO' && room.tournament.phase !== 'BETWEEN_GAMES') {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Turnuva şu anda bekleme ekranında değil.');
    }
    this.clearTournamentTimer(room);
    this.launchNextTournamentGame(room);
  }

  endTournamentEarly(socketId: string): void {
    const { room } = this.requireHost(socketId);
    if (!room.tournament) {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Aktif bir turnuva bulunmuyor.');
    }
    if (room.tournament.phase === 'FINAL') {
      return;
    }

    this.stopGameTickLoop(room);
    this.stopBotLoop(room);
    this.clearTournamentTimer(room);
    room.botMemory.clear();
    room.gameState = null;
    room.lastEmittedSnapshotKey = null;

    const t = room.tournament;
    for (const g of t.games) {
      if (g.status === 'playing' || g.status === 'pending') {
        g.status = 'skipped';
        g.skipReason = 'Turnuva erken sonlandırıldı.';
      }
    }
    t.activePlayerIds = null;
    t.phase = 'FINAL';
    t.phaseEndsAt = null;
    t.winnerIds = computeTournamentWinnerIds(t.participants);
    t.statusMessage = 'Turnuva oda kurucusu tarafından erken sonlandırıldı.';

    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  rematchTournament(socketId: string): void {
    const { room } = this.requireHost(socketId);
    if (!room.tournament || room.tournament.phase !== 'FINAL') {
      throw new AppError(
        ERROR_CODES.INVALID_ACTION,
        'Rövanş yalnızca turnuva tamamlandığında başlatılabilir.',
      );
    }

    const previousGameIds = room.tournament.games.map((g) => g.gameId);
    const introDurationMs = room.tournament.introDurationMs;
    const betweenDurationMs = room.tournament.betweenDurationMs;

    this.clearTournamentTimer(room);
    room.tournament = null;
    room.gameState = null;
    room.phase = 'lobby';
    for (const p of room.players.values()) {
      p.isReady = true;
    }

    this.startTournament(socketId, previousGameIds, { introDurationMs, betweenDurationMs });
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
    const selectedGame = this.registry.get(room.selectedGameId);
    const roomCapacity =
      selectedGame && selectedGame.matchFormat !== 'two-player-match'
        ? Math.min(room.maxPlayers, selectedGame.maxPlayers)
        : room.maxPlayers;
    if (room.players.size >= roomCapacity) {
      throw new AppError(ERROR_CODES.ROOM_FULL);
    }
    if (this.getTotalPlayerCount() >= this.config.maxTotalPlayers) {
      throw new AppError(ERROR_CODES.SERVER_CAPACITY_EXHAUSTED);
    }

    const safeCount = Math.max(1, Math.min(11, Math.floor(count)));
    let added = 0;

    for (let i = 0; i < safeCount; i += 1) {
      if (room.players.size >= roomCapacity) {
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
      const usedAvatars = new Set(Array.from(room.players.values()).map((p) => p.avatar));
      const bot = this.createPlayer(botName, null, usedColors, true, undefined, usedAvatars);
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
      this.clearTournamentTimer(room);
      room.tournament = null;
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

  startGame(
    socketId: string,
    rawSettings?: unknown,
    requestedMatchPlayerIds?: readonly [string, string],
  ): void {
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

    const isTwoPlayerMatch = module.matchFormat === 'two-player-match';
    if (!isTwoPlayerMatch && connectedPlayers.length > module.maxPlayers) {
      throw new AppError(
        ERROR_CODES.TOO_MANY_PLAYERS,
        `Bu oyun en fazla ${module.maxPlayers} oyuncu ile oynanabilir.`,
      );
    }

    const unreadyPlayer = connectedPlayers.find((p) => p.id !== room.hostPlayerId && !p.isReady);
    if (unreadyPlayer) {
      throw new AppError(ERROR_CODES.PLAYERS_NOT_READY);
    }

    let participatingPlayers = connectedPlayers;
    let activeMatchPlayerIds: string[] | null = null;
    if (isTwoPlayerMatch && connectedPlayers.length > 2) {
      if (requestedMatchPlayerIds) {
        const [idA, idB] = requestedMatchPlayerIds;
        if (idA === idB) {
          throw new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            '2 kişilik maç için iki farklı oyuncu seçilmelidir.',
          );
        }
        const pA = connectedPlayers.find((p) => p.id === idA);
        const pB = connectedPlayers.find((p) => p.id === idB);
        if (!pA || !pB) {
          throw new AppError(
            ERROR_CODES.PLAYER_NOT_FOUND,
            'Seçilen maç oyuncularından biri odada bağlı değil.',
          );
        }
        participatingPlayers = [pA, pB];
      } else {
        const shuffled = [...connectedPlayers].sort(() => Math.random() - 0.5);
        participatingPlayers = shuffled.slice(0, 2);
      }
      activeMatchPlayerIds = participatingPlayers.map((p) => p.id);
    }

    const playerInfos = participatingPlayers.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      avatar: p.avatar,
      color: p.color,
      kingdomId: p.kingdomId,
    }));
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
    room.lastPlayedGameId = module.id;
    room.activeMatchPlayerIds = activeMatchPlayerIds;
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

    const activeIds = room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
    if (activeIds && !activeIds.includes(player.id)) {
      throw new AppError(ERROR_CODES.INVALID_ACTION, 'Bu eşleşmede izleyici modundasın.');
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
      if (room.tournament && room.tournament.phase === 'PLAYING_GAME') {
        this.emitGameStates(room);
        this.onActiveGameFinishedInTournament(room, module);
        return;
      }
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
    const activeIds = room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
    if (activeIds && !activeIds.includes(player.id)) {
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
      if (module.isFinished(room.gameState)) {
        this.stopGameTickLoop(room);
        this.stopBotLoop(room);
        this.emitGameStates(room);
        if (room.tournament && room.tournament.phase === 'PLAYING_GAME') {
          this.onActiveGameFinishedInTournament(room, module);
        }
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
    this.clearTournamentTimer(room);
    room.tournament = null;
    room.activeMatchPlayerIds = null;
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
    requested?: { avatar?: string; color?: string },
    usedAvatars?: ReadonlySet<PlayerAvatarId>,
  ): ServerPlayer {
    this.joinSequence += 1;

    let color: PlayerColorId;
    if (
      requested?.color &&
      isValidPlayerColor(requested.color) &&
      (!usedColors || !usedColors.has(requested.color))
    ) {
      color = requested.color;
    } else {
      const availableColor = usedColors
        ? PLAYER_COLOR_IDS.find((c) => !usedColors.has(c))
        : PLAYER_COLOR_IDS[0];
      color =
        availableColor ?? PLAYER_COLOR_IDS[(this.joinSequence - 1) % PLAYER_COLOR_IDS.length]!;
    }

    let avatar: PlayerAvatarId;
    if (requested?.avatar && isValidPlayerAvatar(requested.avatar)) {
      avatar = requested.avatar;
    } else {
      const availableAvatar = usedAvatars
        ? PLAYER_AVATARS.find((a) => !usedAvatars.has(a))
        : PLAYER_AVATARS[(this.joinSequence - 1) % PLAYER_AVATARS.length];
      avatar = availableAvatar ?? PLAYER_AVATARS[(this.joinSequence - 1) % PLAYER_AVATARS.length]!;
    }

    return {
      id: crypto.randomUUID(),
      sessionToken: crypto.randomBytes(24).toString('hex'),
      nickname,
      normalizedNickname: normalizeNickname(nickname),
      avatar,
      color,
      kingdomId: KINGDOM_WAR_KINGDOM_IDS[(this.joinSequence - 1) % KINGDOM_WAR_KINGDOM_IDS.length]!,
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
      this.clearTournamentTimer(room);
      room.tournament = null;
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
    this.reactionRateLimiter.remove(playerId);

    if (room.tournament) {
      const participant = room.tournament.participants.find((p) => p.playerId === playerId);
      if (participant) {
        participant.hasLeft = true;
      }

      if (room.tournament.phase === 'PLAYING_GAME' && room.gameState !== null) {
        const t = room.tournament;
        const activeIds = t.activePlayerIds;
        if (activeIds && activeIds.includes(playerId)) {
          // two-player-match sırasında eşleşmedeki oyuncu ayrıldı -> diğer oyuncuya hükmen galibiyet
          const winnerId = activeIds.find((id) => id !== playerId);
          this.stopGameTickLoop(room);
          this.stopBotLoop(room);
          room.gameState = null;
          const standings: GameFinalStanding[] = [];
          if (winnerId) {
            standings.push({ playerId: winnerId, rank: 1 });
          }
          standings.push({ playerId, rank: 2 });
          this.resolveTournamentSubMatch(room, standings);
          return;
        }

        const module = this.registry.get(room.selectedGameId);
        if (module) {
          const minToContinue = module.minPlayersToContinue ?? module.minPlayers;
          if (!module.isFinished(room.gameState) && room.players.size < minToContinue) {
            this.stopGameTickLoop(room);
            this.stopBotLoop(room);
            room.gameState = null;
            const entry = t.games[t.currentGameIndex];
            if (entry) {
              entry.status = 'skipped';
              entry.skipReason = `Oyuncu sayısı ${minToContinue}'ün altına düştüğü için atlandı.`;
            }
            this.hooks.onRoomNotice?.(
              room.code,
              `${module.name} aktif oyuncu sayısı yetersiz kaldığı için atlandı.`,
            );
            t.currentGameIndex += 1;
            t.activePlayerIds = null;
            if (room.players.size < 2 || t.currentGameIndex >= t.games.length) {
              this.finishTournament(room);
            } else {
              this.enterTournamentBetweenGames(room);
            }
            return;
          }

          if (typeof module.onPlayerLeave === 'function') {
            try {
              const nextState = module.onPlayerLeave(room.gameState, playerId, true);
              if (nextState !== room.gameState) {
                room.gameState = nextState;
                this.emitGameStates(room);
                if (module.isFinished(nextState)) {
                  this.stopGameTickLoop(room);
                  this.stopBotLoop(room);
                  this.onActiveGameFinishedInTournament(room, module);
                }
              }
            } catch (error) {
              captureServerException('roomService.handlePermanentPlayerRemoval', error, {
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
        return;
      }

      if (room.players.size < 2 && room.tournament.phase !== 'FINAL') {
        this.finishTournament(room, 'Yeterli oyuncu kalmadığı için turnuva sona erdi.');
      }
      return;
    }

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
    this.clearTournamentTimer(room);
    room.tournament = null;
    room.activeMatchPlayerIds = null;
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

  private scheduleTournamentAdvance(room: ServerRoom, delayMs: number): void {
    this.clearTournamentTimer(room);
    const t = room.tournament;
    if (!t) return;
    t.phaseTimer = setTimeout(() => {
      const current = this.store.get(room.code);
      if (!current || !current.tournament) return;
      current.tournament.phaseTimer = null;
      if (current.tournament.phase === 'INTRO' || current.tournament.phase === 'BETWEEN_GAMES') {
        this.launchNextTournamentGame(current);
      }
    }, delayMs);
  }

  private clearTournamentTimer(room: ServerRoom): void {
    if (room.tournament?.phaseTimer) {
      clearTimeout(room.tournament.phaseTimer);
      room.tournament.phaseTimer = null;
    }
  }

  private launchNextTournamentGame(room: ServerRoom): void {
    const t = room.tournament;
    if (!t) return;
    this.clearTournamentTimer(room);

    while (t.currentGameIndex < t.games.length) {
      const entry = t.games[t.currentGameIndex]!;
      const mod = this.registry.get(entry.gameId);
      const activePlayers = Array.from(room.players.values()).filter((p) =>
        t.participants.some((tp) => tp.playerId === p.id && !tp.hasLeft),
      );

      if (!mod) {
        entry.status = 'skipped';
        entry.skipReason = 'Oyun modülü bulunamadı.';
        t.currentGameIndex += 1;
        continue;
      }

      const format = mod.matchFormat ?? 'all-players';
      const canPlay =
        format === 'two-player-match'
          ? activePlayers.length >= 2 && mod.minPlayers <= 2 && mod.maxPlayers >= 2
          : activePlayers.length >= mod.minPlayers && activePlayers.length <= mod.maxPlayers;

      if (!canPlay) {
        entry.status = 'skipped';
        entry.skipReason =
          activePlayers.length < mod.minPlayers
            ? `En az ${mod.minPlayers} oyuncu gerektiği için atlandı (kalan: ${activePlayers.length}).`
            : `En fazla ${mod.maxPlayers} oyuncu desteklediği için atlandı.`;
        this.hooks.onRoomNotice?.(
          room.code,
          `${mod.name} mevcut oyuncu sayısı (${activePlayers.length}) nedeniyle atlandı.`,
        );
        t.currentGameIndex += 1;
        continue;
      }

      entry.status = 'playing';
      room.selectedGameId = mod.id;
      room.lastPlayedGameId = mod.id;
      room.gameSettings = this.getDefaultGameSettings(mod.id);
      room.lastEmittedSnapshotKey = null;
      room.botMemory.clear();

      if (format === 'two-player-match') {
        const pairs = buildTwoPlayerMatchSchedule(activePlayers.map((p) => p.id));
        t.subMatchSchedule = pairs.map((pair, idx) => ({
          index: idx,
          totalMatches: pairs.length,
          playerIds: pair,
          status: 'pending',
          winnerIds: [],
          isDraw: false,
        }));
        t.activeSubMatchIndex = 0;
        t.subMatchPoints = {};
        for (const p of activePlayers) {
          t.subMatchPoints[p.id] = 0;
        }
        this.launchCurrentTournamentSubMatch(room, mod);
        return;
      }

      t.subMatchSchedule = [];
      t.activeSubMatchIndex = 0;
      t.subMatchPoints = {};
      t.activePlayerIds = null;
      t.phase = 'PLAYING_GAME';
      t.phaseEndsAt = null;
      t.statusMessage = null;

      const playerInfos = activePlayers.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        color: p.color,
        kingdomId: p.kingdomId,
      }));
      const parsedSettings = this.getDefaultGameSettings(mod.id);

      try {
        room.gameState = mod.createInitialState(
          playerInfos,
          parsedSettings !== null ? parsedSettings : undefined,
        );
      } catch (error) {
        captureServerException('roomService.launchNextTournamentGame', error, {
          roomCode: room.code,
          gameId: mod.id,
        });
        entry.status = 'skipped';
        entry.skipReason = 'Oyun başlatılamadığı için atlandı.';
        t.currentGameIndex += 1;
        continue;
      }

      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
      this.emitGameStates(room);

      if (typeof mod.onTick === 'function' && !mod.isFinished(room.gameState)) {
        this.startGameTickLoop(room, mod);
      }
      if (this.hasBots(room) && !mod.isFinished(room.gameState)) {
        this.startBotLoop(room);
      }
      return;
    }

    this.finishTournament(room);
  }

  private launchCurrentTournamentSubMatch(room: ServerRoom, mod: AnyGameModule): void {
    const t = room.tournament;
    if (!t) return;

    while (t.activeSubMatchIndex < t.subMatchSchedule.length) {
      const match = t.subMatchSchedule[t.activeSubMatchIndex]!;
      const pA = room.players.get(match.playerIds[0]);
      const pB = room.players.get(match.playerIds[1]);

      if (!pA && !pB) {
        match.status = 'completed';
        match.isDraw = true;
        t.activeSubMatchIndex += 1;
        continue;
      }
      if (!pA || !pB) {
        const winner = pA ?? pB!;
        match.status = 'completed';
        match.winnerIds = [winner.id];
        match.isDraw = false;
        t.subMatchPoints[winner.id] = (t.subMatchPoints[winner.id] ?? 0) + 1;
        t.activeSubMatchIndex += 1;
        continue;
      }

      match.status = 'playing';
      t.activePlayerIds = [pA.id, pB.id];
      t.phase = 'PLAYING_GAME';
      t.phaseEndsAt = null;
      t.statusMessage = `Eşleşme ${match.index + 1}/${match.totalMatches}: ${pA.nickname} vs ${pB.nickname}`;
      room.lastEmittedSnapshotKey = null;
      room.botMemory.clear();

      const playerInfos = [pA, pB].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        color: p.color,
      }));
      const parsedSettings = this.getDefaultGameSettings(mod.id);
      room.gameState = mod.createInitialState(
        playerInfos,
        parsedSettings !== null ? parsedSettings : undefined,
      );

      this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
      this.emitGameStates(room);

      if (typeof mod.onTick === 'function' && !mod.isFinished(room.gameState)) {
        this.startGameTickLoop(room, mod);
      }
      if (this.hasBots(room) && !mod.isFinished(room.gameState)) {
        this.startBotLoop(room);
      }
      return;
    }

    // Tüm 2 kişilik eşleşmeler bitti -> toplam maç puanlarından genel oyun sıralaması çıkar
    const entries = Object.entries(t.subMatchPoints).map(([playerId, score]) => ({
      playerId,
      score,
    }));
    const overallStandings = buildStandingsFromScores(entries);
    this.completeTournamentGameWithStandings(room, overallStandings);
  }

  private resolveTournamentSubMatch(room: ServerRoom, standings: GameFinalStanding[]): void {
    const t = room.tournament;
    if (!t) return;
    const match = t.subMatchSchedule[t.activeSubMatchIndex];
    if (!match) return;

    const topRank = standings.reduce((min, s) => Math.min(min, s.rank), Number.POSITIVE_INFINITY);
    const winners = standings.filter((s) => s.rank === topRank).map((s) => s.playerId);
    const isDraw = winners.length > 1 || winners.length === 0;

    match.status = 'completed';
    match.winnerIds = winners;
    match.isDraw = isDraw;

    if (isDraw) {
      for (const pid of match.playerIds) {
        if (t.subMatchPoints[pid] !== undefined) {
          t.subMatchPoints[pid] = (t.subMatchPoints[pid] ?? 0) + 0.5;
        }
      }
    } else {
      const winnerId = winners[0]!;
      t.subMatchPoints[winnerId] = (t.subMatchPoints[winnerId] ?? 0) + 1;
    }

    t.activeSubMatchIndex += 1;
    const mod = this.registry.get(room.selectedGameId);
    if (mod && t.activeSubMatchIndex < t.subMatchSchedule.length) {
      this.launchCurrentTournamentSubMatch(room, mod);
      return;
    }

    const entries = Object.entries(t.subMatchPoints).map(([playerId, score]) => ({
      playerId,
      score,
    }));
    const overallStandings = buildStandingsFromScores(entries);
    this.completeTournamentGameWithStandings(room, overallStandings);
  }

  private onActiveGameFinishedInTournament(room: ServerRoom, mod: AnyGameModule): void {
    const t = room.tournament;
    if (!t || t.phase !== 'PLAYING_GAME' || room.gameState === null) {
      return;
    }

    const standings = mod.getFinalStandings(room.gameState);
    room.gameState = null;
    room.lastEmittedSnapshotKey = null;

    if (
      (mod.matchFormat ?? 'all-players') === 'two-player-match' &&
      t.subMatchSchedule.length > 0
    ) {
      this.resolveTournamentSubMatch(room, standings);
      return;
    }

    this.completeTournamentGameWithStandings(room, standings);
  }

  private completeTournamentGameWithStandings(
    room: ServerRoom,
    standings: GameFinalStanding[],
  ): void {
    const t = room.tournament;
    if (!t) return;

    const entry = t.games[t.currentGameIndex];
    const activeStandings = standings.filter((s) =>
      t.participants.some((p) => p.playerId === s.playerId && !p.hasLeft),
    );
    const totalCount = t.participants.length;
    const pointsMap = calculateTournamentRoundPoints(activeStandings, totalCount);
    const rankMap = new Map(activeStandings.map((s) => [s.playerId, s.rank]));

    const roundResults = t.participants.map((participant) => {
      if (participant.hasLeft || !pointsMap.has(participant.playerId)) {
        return {
          playerId: participant.playerId,
          rank: null,
          pointsEarned: 0,
        };
      }
      const rank = rankMap.get(participant.playerId) ?? null;
      const earned = pointsMap.get(participant.playerId) ?? 0;
      participant.totalPoints = Math.round((participant.totalPoints + earned) * 10) / 10;
      if (rank === 1) {
        participant.gameWins += 1;
      }
      if (rank !== null) {
        participant.lastGameRank = rank;
      }
      return {
        playerId: participant.playerId,
        rank,
        pointsEarned: earned,
      };
    });

    if (entry) {
      entry.status = 'completed';
      entry.results = roundResults;
    }

    t.activePlayerIds = null;
    t.subMatchSchedule = [];
    t.activeSubMatchIndex = 0;
    t.subMatchPoints = {};
    t.currentGameIndex += 1;

    if (room.players.size < 2 || t.currentGameIndex >= t.games.length) {
      this.finishTournament(room);
    } else {
      this.enterTournamentBetweenGames(room);
    }
  }

  private enterTournamentBetweenGames(room: ServerRoom): void {
    const t = room.tournament;
    if (!t) return;
    t.phase = 'BETWEEN_GAMES';
    t.phaseEndsAt = Date.now() + t.betweenDurationMs;
    const nextGame = t.games[t.currentGameIndex];
    t.statusMessage = nextGame
      ? `Sıradaki oyun: ${nextGame.gameName}`
      : 'Turnuva sonuçları hazırlanıyor...';
    this.scheduleTournamentAdvance(room, t.betweenDurationMs);
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
  }

  private finishTournament(room: ServerRoom, customMessage?: string): void {
    const t = room.tournament;
    if (!t) return;
    this.stopGameTickLoop(room);
    this.stopBotLoop(room);
    this.clearTournamentTimer(room);
    room.gameState = null;
    t.activePlayerIds = null;
    t.phase = 'FINAL';
    t.phaseEndsAt = null;
    t.winnerIds = computeTournamentWinnerIds(t.participants);
    t.statusMessage = customMessage ?? 'Turnuva tamamlandı! İşte final podyumu.';
    this.hooks.onRoomUpdated?.(room.code, this.toPublicRoomState(room));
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
      const activeBotMatchIds =
        room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
      if (activeBotMatchIds && !activeBotMatchIds.includes(player.id)) {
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
      this.emitGameStates(room);
      if (room.tournament && room.tournament.phase === 'PLAYING_GAME') {
        this.onActiveGameFinishedInTournament(room, module);
      }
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
            if (current.tournament && current.tournament.phase === 'PLAYING_GAME') {
              this.onActiveGameFinishedInTournament(current, activeModule);
            }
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
    }, module.tickIntervalMs ?? this.config.gameTickMs);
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
    this.clearTournamentTimer(room);
    room.botMemory.clear();
    for (const player of room.players.values()) {
      this.reactionRateLimiter.remove(player.id);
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
      const activeIds = room.tournament?.activePlayerIds ?? room.activeMatchPlayerIds ?? null;
      const publicPayload: GamePublicStatePayload = {
        gameId: module.id,
        state: module.getPublicState(room.gameState),
        isFinished: module.isFinished(room.gameState),
        ...(activeIds ? { activePlayerIds: [...activeIds] } : {}),
      };

      const privatePayloadsBySocketId = new Map<string, GamePrivateStatePayload>();
      for (const player of room.players.values()) {
        if (player.isConnected && player.socketId && !player.isBot) {
          const isSpectator = activeIds !== null && !activeIds.includes(player.id);
          privatePayloadsBySocketId.set(
            player.socketId,
            isSpectator
              ? {
                  gameId: module.id,
                  state: null,
                  isSpectator: true,
                }
              : {
                  gameId: module.id,
                  state: module.getPrivateState(room.gameState, player.id),
                },
          );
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

  private toPublicTournamentState(t: ServerTournamentState | null): PublicTournamentState | null {
    if (!t) {
      return null;
    }
    const activeSubMatch =
      t.subMatchSchedule.length > 0 && t.activeSubMatchIndex < t.subMatchSchedule.length
        ? t.subMatchSchedule[t.activeSubMatchIndex]!
        : null;

    return {
      phase: t.phase,
      currentGameIndex: t.currentGameIndex,
      totalGames: t.games.length,
      games: t.games.map((g) => ({
        ...g,
        results: g.results ? [...g.results] : undefined,
      })),
      participants: sortTournamentParticipants(t.participants),
      activeSubMatch: activeSubMatch ? { ...activeSubMatch } : null,
      subMatchSchedule: t.subMatchSchedule.map((m) => ({ ...m })),
      subMatchPoints: { ...t.subMatchPoints },
      winnerIds: [...t.winnerIds],
      phaseEndsAt: t.phaseEndsAt,
      serverNow: Date.now(),
      statusMessage: t.statusMessage,
    };
  }

  private toPublicRoomState(room: ServerRoom): PublicRoomState {
    const players: PublicPlayer[] = Array.from(room.players.values())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((player) => ({
        id: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        color: player.color,
        kingdomId: player.kingdomId,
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
      lastPlayedGameId: room.lastPlayedGameId,
      gameSettings: room.gameSettings,
      profanityFilterEnabled: room.profanityFilterEnabled,
      availableGames: this.registry.listSummaries(),
      players,
      tournament: this.toPublicTournamentState(room.tournament),
    };
  }
}
