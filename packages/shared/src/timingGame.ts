import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const TIMING_GAME_ID = 'timing';
export const TIMING_MIN_PLAYERS = 2;
export const TIMING_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const TIMING_MIN_PLAYERS_TO_CONTINUE = 2;
export const TIMING_TOTAL_ROUNDS = 6;
export const TIMING_COUNTDOWN_MS = 3_000;
export const TIMING_REVEAL_DURATION_MS = 10_000;
export const TIMING_MAX_OVERRUN_MS = 8_000;
export const TIMING_TOLERANCE_MS = 50;

export const timingSettingsSchema = z.object({
  roundCount: z.union([z.literal(4), z.literal(6), z.literal(8)]).default(6),
});

export type TimingSettings = z.infer<typeof timingSettingsSchema>;

export const DEFAULT_TIMING_SETTINGS: TimingSettings = {
  roundCount: 6,
};

export const timingGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('STOP'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type TimingGameAction = z.infer<typeof timingGameActionSchema>;

export type TimingGamePhase = 'COUNTDOWN' | 'RUNNING' | 'REVEAL' | 'GAME_OVER';

export interface TimingPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface TimingRevealEntry {
  playerId: string;
  nickname: string;
  elapsedMs: number | null;
  diffMs: number | null;
  rank: number | null;
  pointsAwarded: number;
}

export interface TimingGamePublicState {
  phase: TimingGamePhase;
  roundIndex: number;
  totalRounds: number;
  targetMs: number;
  hideAfterMs: number;
  startedAt: number | null;
  phaseEndsAt: number | null;
  serverNow: number;
  players: TimingPublicPlayer[];
  stoppedCount: number;
  totalActiveCount: number;
  reveal: TimingRevealEntry[] | null;
  statusMessage: string | null;
}

export interface TimingGamePrivateState {
  hasStopped: boolean;
  myElapsedMs: number | null;
}
