import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const FAUCET_GAME_ID = 'faucet';
export const FAUCET_MIN_PLAYERS = 2;
export const FAUCET_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const FAUCET_MIN_PLAYERS_TO_CONTINUE = 2;
export const FAUCET_TOTAL_ROUNDS = 6;
export const FAUCET_FILL_WINDOW_MS = 25_000;
export const FAUCET_REVEAL_DURATION_MS = 10_000;
export const FAUCET_OVERFLOW_TOLERANCE_PERCENT = 1.5;

export const faucetSettingsSchema = z.object({
  roundCount: z.union([z.literal(4), z.literal(6), z.literal(8)]).default(6),
  fillWindowSeconds: z.union([z.literal(20), z.literal(25), z.literal(35)]).default(25),
});

export type FaucetSettings = z.infer<typeof faucetSettingsSchema>;

export const DEFAULT_FAUCET_SETTINGS: FaucetSettings = {
  roundCount: 6,
  fillWindowSeconds: 25,
};

export const faucetGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('START_POUR'),
  }),
  z.object({
    type: z.literal('STOP_POUR'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type FaucetGameAction = z.infer<typeof faucetGameActionSchema>;

export type FaucetGamePhase = 'FILLING' | 'REVEAL' | 'GAME_OVER';

export interface FaucetPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface FaucetRevealEntry {
  playerId: string;
  nickname: string;
  fillPercent: number | null;
  overflowed: boolean;
  diffToFull: number | null;
  rank: number | null;
  pointsAwarded: number;
}

export interface FaucetGamePublicState {
  phase: FaucetGamePhase;
  roundIndex: number;
  totalRounds: number;
  fillDurationMs: number;
  curtainPercent: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: FaucetPublicPlayer[];
  finishedCount: number;
  totalActiveCount: number;
  reveal: FaucetRevealEntry[] | null;
  statusMessage: string | null;
}

export interface FaucetGamePrivateState {
  isPouring: boolean;
  pourStartedAt: number | null;
  hasFinished: boolean;
}
