import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import type { SpoonerismDifficulty } from './spoonerismItems';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const SPOONERISM_GAME_ID = 'spoonerism';
export const SPOONERISM_MIN_PLAYERS = 2;
export const SPOONERISM_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const SPOONERISM_MIN_PLAYERS_TO_CONTINUE = 2;
export const SPOONERISM_TOTAL_ROUNDS = 8;
export const SPOONERISM_SOLVE_DURATION_MS = 35_000;
export const SPOONERISM_REVEAL_DURATION_MS = 8_000;

export const spoonerismSettingsSchema = z.object({
  difficulty: z
    .enum(['easy', 'medium', 'hard'], {
      errorMap: () => ({ message: 'Zorluk kolay, orta veya zor olmalıdır.' }),
    })
    .default('medium'),
  roundCount: z.union([z.literal(6), z.literal(8), z.literal(12)]).default(8),
  solveDurationSeconds: z.union([z.literal(25), z.literal(35), z.literal(50)]).default(35),
});

export type SpoonerismSettings = z.infer<typeof spoonerismSettingsSchema>;

export const DEFAULT_SPOONERISM_SETTINGS: SpoonerismSettings = {
  difficulty: 'medium',
  roundCount: 8,
  solveDurationSeconds: 35,
};

export const spoonerismGuessSchema = z
  .string({ required_error: 'Tahmin metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(2, 'Tahmin en az 2 karakter olmalıdır.').max(60, 'Tahmin çok uzun.'));

export const spoonerismGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    text: spoonerismGuessSchema,
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type SpoonerismGameAction = z.infer<typeof spoonerismGameActionSchema>;

export type SpoonerismGamePhase = 'SOLVING' | 'REVEAL' | 'GAME_OVER';

export interface SpoonerismPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface SpoonerismSolverInfo {
  playerId: string;
  nickname: string;
  rank: number;
  pointsAwarded: number;
}

export interface SpoonerismRoundReveal {
  answer: string;
  solvers: SpoonerismSolverInfo[];
}

export interface SpoonerismGamePublicState {
  phase: SpoonerismGamePhase;
  roundIndex: number;
  totalRounds: number;
  difficulty: SpoonerismDifficulty;
  scrambled: string;
  hintPattern: string | null;
  hintRevealed: boolean;
  phaseEndsAt: number | null;
  serverNow: number;
  players: SpoonerismPublicPlayer[];
  solvedPlayerIds: string[];
  solvedCount: number;
  totalActiveCount: number;
  reveal: SpoonerismRoundReveal | null;
  statusMessage: string | null;
}

export interface SpoonerismGamePrivateState {
  hasSolved: boolean;
  myRank: number | null;
  myPointsThisRound: number;
  wrongAttempts: number;
}
