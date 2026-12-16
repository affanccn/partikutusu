export const ROOM_REACTION_EMOJIS = ['😂', '🔥', '👏', '😮', '😭', '❤️', '🤔', '🎉'] as const;

export type RoomReactionEmoji = (typeof ROOM_REACTION_EMOJIS)[number];

export const REACTION_MIN_INTERVAL_MS = 300;
export const REACTION_WINDOW_MS = 10_000;
export const REACTION_MAX_PER_WINDOW = 8;

export interface RoomReactionPayload {
  playerId: string;
  emoji: RoomReactionEmoji;
  ts: number;
}
