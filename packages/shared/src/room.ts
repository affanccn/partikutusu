import type { PlayerAvatarId, PlayerColorId } from './appearance';
import type { ErrorPayload } from './errors';
import type { GameTag } from './gameMetadata';
import type { KingdomWarKingdomId } from './kingdomWarGame';
import type { GameMatchFormat, PublicTournamentState } from './tournament';

export { PLAYER_COLOR_IDS, type PlayerColorId } from './appearance';

export const DEFAULT_MAX_PLAYERS = 12;
export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NICKNAME_LENGTH = 16;

export type RoomPhase = 'lobby' | 'playing';

export interface PublicPlayer {
  id: string;
  nickname: string;
  avatar: PlayerAvatarId;
  color: PlayerColorId;
  kingdomId?: KingdomWarKingdomId;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  isBot?: boolean;
}

export interface GameSummary {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  tags: readonly GameTag[];
  estimatedMinutes: number;
  matchFormat: GameMatchFormat;
}

export interface PublicRoomState {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  selectedGameId: string;
  lastPlayedGameId?: string | null;
  gameSettings: unknown;
  profanityFilterEnabled?: boolean;
  availableGames: GameSummary[];
  players: PublicPlayer[];
  tournament: PublicTournamentState | null;
}

export type AckResponse<T = undefined> = { ok: true; data: T } | { ok: false; error: ErrorPayload };

export interface CreateOrJoinRoomAckData {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  room: PublicRoomState;
}

export interface GamePublicStatePayload<TPublic = unknown> {
  gameId: string;
  state: TPublic;
  isFinished: boolean;
  activePlayerIds?: string[];
}

export interface GamePrivateStatePayload<TPrivate = unknown> {
  gameId: string;
  state: TPrivate;
  isSpectator?: boolean;
}

export interface GameStreamPayload<TStream = unknown> {
  gameId: string;
  payload: TStream;
}

export interface GameStreamSnapshotPayload<TSnapshot = unknown> {
  gameId: string;
  snapshot: TSnapshot;
}

export interface ReconnectRoomAckData {
  room: PublicRoomState;
  gamePublic?: GamePublicStatePayload;
  gamePrivate?: GamePrivateStatePayload;
  gameStreamSnapshot?: GameStreamSnapshotPayload;
}

export interface RoomKickedPayload {
  reason: string;
}

export interface RoomNoticePayload {
  message: string;
}
