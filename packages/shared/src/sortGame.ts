import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const SORT_GAME_ID = 'sort';
export const SORT_MIN_PLAYERS = 2;
export const SORT_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const SORT_MIN_PLAYERS_TO_CONTINUE = 2;
export const SORT_TOTAL_ROUNDS = 5;
export const SORT_DURATION_MS = 60_000;
export const SORT_REVEAL_DURATION_MS = 12_000;
export const SORT_ITEM_COUNT = 5;

export const sortSettingsSchema = z.object({
  roundCount: z.union([z.literal(3), z.literal(5), z.literal(8)]).default(5),
  sortDurationSeconds: z.union([z.literal(45), z.literal(60), z.literal(90)]).default(60),
});

export type SortSettings = z.infer<typeof sortSettingsSchema>;

export const DEFAULT_SORT_SETTINGS: SortSettings = {
  roundCount: 5,
  sortDurationSeconds: 60,
};

export const sortGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('LOCK_ORDER'),
    orderedIds: z
      .array(z.string().trim().min(1))
      .length(SORT_ITEM_COUNT, 'Tam 5 öğe sıralanmalıdır.'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type SortGameAction = z.infer<typeof sortGameActionSchema>;

export type SortGamePhase = 'SORTING' | 'REVEAL' | 'GAME_OVER';

export interface SortPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface SortPublicItem {
  id: string;
  label: string;
}

export interface SortRevealItem {
  id: string;
  label: string;
  displayValue: string;
}

export interface SortRevealPlayerResult {
  playerId: string;
  nickname: string;
  orderedIds: string[] | null;
  exactMatches: number;
  adjacentPairs: number;
  perfectBonus: number;
  pointsAwarded: number;
}

export interface SortRoundReveal {
  correctItems: SortRevealItem[];
  playerResults: SortRevealPlayerResult[];
}

export interface SortGamePublicState {
  phase: SortGamePhase;
  roundIndex: number;
  totalRounds: number;
  criteria: string;
  items: SortPublicItem[];
  phaseEndsAt: number | null;
  serverNow: number;
  players: SortPublicPlayer[];
  lockedCount: number;
  totalActiveCount: number;
  reveal: SortRoundReveal | null;
  statusMessage: string | null;
}

export interface SortGamePrivateState {
  myOrder: string[] | null;
  hasLocked: boolean;
}
