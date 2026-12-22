import type {
  GamePrivateStatePayload,
  GamePublicStatePayload,
  GameStreamPayload,
  GameStreamSnapshotPayload,
  KingdomWarKingdomId,
  LobbyRandomPickPayload,
  PlayerAvatarId,
  PlayerColorId,
  PublicRoomState,
  RoomPhase,
  RoomReactionPayload,
  TournamentGameEntry,
  TournamentParticipantState,
  TournamentPhase,
  TournamentSubMatchSummary,
} from '@parti/shared';

export interface ServerPlayer {
  id: string;
  sessionToken: string;
  nickname: string;
  normalizedNickname: string;
  avatar: PlayerAvatarId;
  color: PlayerColorId;
  kingdomId: KingdomWarKingdomId;
  isReady: boolean;
  isConnected: boolean;
  isBot?: boolean;
  socketId: string | null;
  joinedAt: number;
  disconnectedAt: number | null;
  reconnectTimer: NodeJS.Timeout | null;
}

export interface ServerTournamentState {
  phase: TournamentPhase;
  currentGameIndex: number;
  games: TournamentGameEntry[];
  participants: TournamentParticipantState[];
  subMatchSchedule: TournamentSubMatchSummary[];
  activeSubMatchIndex: number;
  subMatchPoints: Record<string, number>;
  activePlayerIds: string[] | null;
  winnerIds: string[];
  phaseEndsAt: number | null;
  phaseTimer: NodeJS.Timeout | null;
  statusMessage: string | null;
  introDurationMs: number;
  betweenDurationMs: number;
}

export interface ServerRoom {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  selectedGameId: string;
  lastPlayedGameId: string | null;
  gameSettings: unknown;
  profanityFilterEnabled: boolean;
  players: Map<string, ServerPlayer>;
  kickedPlayerIds: Set<string>;
  kickedSocketIds: Set<string>;
  kickedNormalizedNicknames: Set<string>;
  gameState: unknown | null;
  activeMatchPlayerIds?: string[] | null;
  lastEmittedSnapshotKey: string | null;
  tournament: ServerTournamentState | null;
  createdAt: number;
  emptyRoomTimer: NodeJS.Timeout | null;
  gameTickTimer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
  botMemory: Map<string, unknown>;
  lastTickAt: number | null;
}

export interface RoomServiceHooks {
  onRoomUpdated?: (roomCode: string, state: PublicRoomState) => void;
  onGameStateUpdated?: (
    roomCode: string,
    publicPayload: GamePublicStatePayload,
    privatePayloadsBySocketId: Map<string, GamePrivateStatePayload>,
  ) => void;
  onGameStream?: (roomCode: string, senderSocketId: string, payload: GameStreamPayload) => void;
  onGameStreamSnapshot?: (targetSocketId: string, payload: GameStreamSnapshotPayload) => void;
  onPlayerKicked?: (socketId: string, reason: string) => void;
  onRoomNotice?: (roomCode: string, message: string) => void;
  onRoomReaction?: (roomCode: string, payload: RoomReactionPayload) => void;
  onLobbyRandomPick?: (roomCode: string, payload: LobbyRandomPickPayload) => void;
  onRoomCreated?: (roomCode: string, playerCount: number) => void;
  onRoomDeleted?: (roomCode: string, reason?: string) => void;
}
