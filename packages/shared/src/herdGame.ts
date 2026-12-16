import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const HERD_GAME_ID = 'herd';
export const HERD_MIN_PLAYERS = 3;
export const HERD_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const HERD_MIN_PLAYERS_TO_CONTINUE = 2;
export const HERD_TOTAL_ROUNDS = 8;
export const HERD_CHOOSE_DURATION_MS = 30_000;
export const HERD_REVEAL_DURATION_MS = 10_000;

export const herdSettingsSchema = z.object({
  roundCount: z.union([z.literal(5), z.literal(8), z.literal(12)]).default(8),
  chooseDurationSeconds: z.union([z.literal(20), z.literal(30), z.literal(45)]).default(30),
});

export type HerdSettings = z.infer<typeof herdSettingsSchema>;

export const DEFAULT_HERD_SETTINGS: HerdSettings = {
  roundCount: 8,
  chooseDurationSeconds: 30,
};

export const herdGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SELECT_OPTION'),
    optionIndex: z.number().int().min(0).max(3),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type HerdGameAction = z.infer<typeof herdGameActionSchema>;

export type HerdGamePhase = 'CHOOSING' | 'REVEAL' | 'GAME_OVER';

export interface HerdPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface HerdRevealSelection {
  playerId: string;
  nickname: string;
  optionIndex: number | null;
  pointsAwarded: number;
  isBlackSheep: boolean;
}

export interface HerdRoundReveal {
  optionCounts: number[];
  majorityOptionIndices: number[];
  selections: HerdRevealSelection[];
}

export interface HerdGamePublicState {
  phase: HerdGamePhase;
  roundIndex: number;
  totalRounds: number;
  question: string;
  options: string[];
  phaseEndsAt: number | null;
  serverNow: number;
  players: HerdPublicPlayer[];
  submittedCount: number;
  totalActiveCount: number;
  reveal: HerdRoundReveal | null;
  statusMessage: string | null;
}

export interface HerdGamePrivateState {
  myOptionIndex: number | null;
  hasSubmitted: boolean;
}
