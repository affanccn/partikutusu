import type { ErrorPayload } from './errors';

export const DEFAULT_MAX_PLAYERS = 12;
export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NICKNAME_LENGTH = 16;

export const PLAYER_COLOR_IDS = [
  'amber',
  'rose',
  'violet',
  'emerald',
  'cyan',
  'fuchsia',
  'orange',
  'sky',
  'lime',
  'pink',
] as const;

export type PlayerColorId = (typeof PLAYER_COLOR_IDS)[number];

export type RoomPhase = 'lobby' | 'playing';

export interface PublicPlayer {
  id: string;
  nickname: string;
  color: PlayerColorId;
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
}

export interface PublicRoomState {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  selectedGameId: string;
  gameSettings: unknown;
  profanityFilterEnabled?: boolean;
  availableGames: GameSummary[];
  players: PublicPlayer[];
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
}

export interface GamePrivateStatePayload<TPrivate = unknown> {
  gameId: string;
  state: TPrivate;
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
