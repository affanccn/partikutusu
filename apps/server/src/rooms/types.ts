import type {
  GamePrivateStatePayload,
  GamePublicStatePayload,
  GameStreamPayload,
  GameStreamSnapshotPayload,
  PlayerColorId,
  PublicRoomState,
  RoomPhase,
} from '@parti/shared';

export interface ServerPlayer {
  id: string;
  sessionToken: string;
  nickname: string;
  normalizedNickname: string;
  color: PlayerColorId;
  isReady: boolean;
  isConnected: boolean;
  isBot?: boolean;
  socketId: string | null;
  joinedAt: number;
  disconnectedAt: number | null;
  reconnectTimer: NodeJS.Timeout | null;
}

export interface ServerRoom {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  maxPlayers: number;
  selectedGameId: string;
  gameSettings: unknown;
  profanityFilterEnabled: boolean;
  players: Map<string, ServerPlayer>;
  kickedPlayerIds: Set<string>;
  kickedSocketIds: Set<string>;
  kickedNormalizedNicknames: Set<string>;
  gameState: unknown | null;
  lastEmittedSnapshotKey: string | null;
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
  onRoomCreated?: (roomCode: string, playerCount: number) => void;
  onRoomDeleted?: (roomCode: string, reason?: string) => void;
}
