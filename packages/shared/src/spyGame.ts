import { z } from 'zod';

export const SPY_GAME_ID = 'spy-game';
export const SPY_MIN_PLAYERS = 3;
export const SPY_MAX_PLAYERS = 12;

export const SPY_ROLE_REVEAL_MS = 8_000;
export const SPY_VOTE_DURATION_MS = 30_000;
export const SPY_GUESS_DURATION_MS = 20_000;
export const SPY_VOTE_LOCK_MS = 30_000;

export const spyGameSettingsSchema = z.object({
  roundCount: z
    .number({ invalid_type_error: 'Tur sayısı bir sayı olmalıdır.' })
    .int('Tur sayısı tam sayı olmalıdır.')
    .min(1, 'Tur sayısı en az 1 olmalıdır.')
    .max(5, 'Tur sayısı en fazla 5 olabilir.')
    .default(3),
  questionDurationMinutes: z
    .union([z.literal(3), z.literal(5), z.literal(8)], {
      errorMap: () => ({ message: 'Soru turu süresi 3, 5 veya 8 dakika olmalıdır.' }),
    })
    .default(5),
  spyCount: z
    .union([z.literal(1), z.literal(2)], {
      errorMap: () => ({ message: 'Ajan sayısı 1 veya 2 olmalıdır.' }),
    })
    .default(1),
  voteDurationSeconds: z
    .union([z.literal(20), z.literal(30), z.literal(45)], {
      errorMap: () => ({ message: 'Oylama süresi 20, 30 veya 45 saniye olmalıdır.' }),
    })
    .default(30),
});

export type SpyGameSettings = z.infer<typeof spyGameSettingsSchema>;

export const DEFAULT_SPY_GAME_SETTINGS: SpyGameSettings = {
  roundCount: 3,
  questionDurationMinutes: 5,
  spyCount: 1,
  voteDurationSeconds: 30,
};

export const spyGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ASK_QUESTION'),
    targetPlayerId: z.string().trim().min(1, 'Hedef oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('START_VOTE'),
  }),
  z.object({
    type: z.literal('SPY_GUESS_LOCATION'),
    location: z.string().trim().min(1, 'Mekan seçilmelidir.'),
  }),
  z.object({
    type: z.literal('CAST_VOTE'),
    targetPlayerId: z.string().trim().min(1, 'Oy verilecek oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    location: z.string().trim().min(1, 'Mekan seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type SpyGameAction = z.infer<typeof spyGameActionSchema>;

export type SpyGamePhase =
  'ROLE_REVEAL' | 'QUESTIONING' | 'VOTING' | 'GUESS' | 'ROUND_RESULT' | 'GAME_OVER';

export interface SpyGamePublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isEliminated: boolean;
  isRemoved: boolean;
  score: number;
}

export interface SpyVoteEntry {
  voterId: string;
  voterNickname: string;
  targetId: string;
  targetNickname: string;
}

export interface SpyRoundResult {
  winner: 'spies' | 'citizens';
  reason: string;
  location: string;
  spyIds: string[];
  votes: SpyVoteEntry[];
  roundPointsByPlayerId: Record<string, number>;
}

export interface SpyGamePublicState {
  phase: SpyGamePhase;
  currentRound: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  voteLockEndsAt: number | null;
  serverNow: number;
  players: SpyGamePublicPlayer[];
  locations: readonly string[];
  currentQuestionerId: string | null;
  currentAnswererId: string | null;
  disallowedTargetIdForQuestioner: string | null;
  votedCount: number;
  totalEligibleVoters: number;
  guessingSpyId: string | null;
  roundResult: SpyRoundResult | null;
  statusMessage: string | null;
}

export interface SpyGamePrivateState {
  isSpy: boolean;
  location: string | null;
  fellowSpyIds: string[];
  hasUsedVoteCall: boolean;
  myVoteTargetId: string | null;
}
