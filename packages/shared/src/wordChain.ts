import { z } from 'zod';

export const WORD_CHAIN_GAME_ID = 'word-chain';
export const WORD_CHAIN_MIN_PLAYERS = 2;
export const WORD_CHAIN_MAX_PLAYERS = 12;
export const WORD_CHAIN_MIN_PLAYERS_TO_CONTINUE = 1;

export const WORD_CHAIN_INITIAL_DURATION_OPTIONS = [10, 15, 20] as const;
export const WORD_CHAIN_ROUND_COUNT_OPTIONS = [1, 3, 5] as const;

export const WORD_CHAIN_MIN_DURATION_SECONDS = 7;
export const WORD_CHAIN_SPEEDUP_STEP_WORDS = 10;
export const WORD_CHAIN_CHALLENGE_DURATION_MS = 10_000;
export const WORD_CHAIN_ROUND_RESULT_DURATION_MS = 20_000;
export const WORD_CHAIN_TIMEOUT_TOLERANCE_MS = 300;
export const WORD_CHAIN_MAX_CHALLENGES = 2;
export const WORD_CHAIN_HISTORY_LIMIT = 30;
export const WORD_CHAIN_MIN_ALIVE_FOR_CHALLENGE = 3;

export type WordChainPhase = 'PLAYING' | 'CHALLENGE_VOTE' | 'ROUND_RESULT' | 'GAME_OVER';

export type WordChainEliminationReason =
  'timeout' | 'duplicate_word' | 'challenge_rejected' | 'left_room';

export type WordChainChallengeVoteChoice = 'valid' | 'invalid';

export const wordChainSettingsSchema = z.object({
  initialDurationSeconds: z
    .union([z.literal(10), z.literal(15), z.literal(20)], {
      errorMap: () => ({ message: 'Başlangıç süresi 10, 15 veya 20 saniye olmalıdır.' }),
    })
    .default(15),
  speedUp: z.boolean().default(true),
  roundCount: z
    .union([z.literal(1), z.literal(3), z.literal(5)], {
      errorMap: () => ({ message: 'Tur sayısı 1, 3 veya 5 olmalıdır.' }),
    })
    .default(1),
});

export type WordChainSettings = z.infer<typeof wordChainSettingsSchema>;

export const DEFAULT_WORD_CHAIN_SETTINGS: WordChainSettings = {
  initialDurationSeconds: 15,
  speedUp: true,
  roundCount: 1,
};

export const wordChainActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_WORD'),
    word: z
      .string({ required_error: 'Kelime girilmelidir.' })
      .min(1, 'Kelime boş olamaz.')
      .max(60, 'Kelime çok uzun.'),
  }),
  z.object({
    type: z.literal('CHALLENGE_WORD'),
  }),
  z.object({
    type: z.literal('VOTE_CHALLENGE'),
    vote: z.enum(['valid', 'invalid']),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type WordChainAction = z.infer<typeof wordChainActionSchema>;

export interface WordChainEntry {
  id: string;
  word: string;
  normalizedWord: string;
  playerId: string;
  nickname: string;
}

export interface WordChainPublicPlayer {
  id: string;
  nickname: string;
  isAlive: boolean;
  isConnected: boolean;
  isRemoved: boolean;
  totalScore: number;
  roundScore: number;
  eliminationOrder: number | null;
  eliminationReason: WordChainEliminationReason | null;
}

export interface WordChainActiveChallenge {
  word: string;
  wordPlayerId: string;
  wordPlayerNickname: string;
  challengerId: string;
  challengerNickname: string;
  votedCount: number;
  eligibleCount: number;
}

export interface WordChainLastEvent {
  id: number;
  kind: 'eliminated' | 'challenge_passed' | 'challenge_rejected' | 'challenge_cancelled';
  message: string;
  playerId?: string;
}

export interface WordChainRoundRanking {
  playerId: string;
  nickname: string;
  rank: number;
  pointsAwarded: number;
  totalScore: number;
  eliminationReason: WordChainEliminationReason | null;
}

export interface WordChainRoundResult {
  round: number;
  winnerId: string | null;
  winnerNickname: string | null;
  rankings: WordChainRoundRanking[];
}

export interface WordChainStanding {
  playerId: string;
  nickname: string;
  totalScore: number;
}

export interface WordChainGameOver {
  winnerIds: string[];
  standings: WordChainStanding[];
}

export interface WordChainPublicState {
  phase: WordChainPhase;
  round: number;
  roundCount: number;
  serverNow: number;
  phaseEndsAt: number | null;
  currentTurnDurationMs: number;
  startingLetter: string;
  requiredLetter: string;
  currentTurnPlayerId: string | null;
  players: WordChainPublicPlayer[];
  chain: WordChainEntry[];
  totalWordCount: number;
  canChallengeLastWord: boolean;
  activeChallenge: WordChainActiveChallenge | null;
  lastEvent: WordChainLastEvent | null;
  roundResult: WordChainRoundResult | null;
  gameOver: WordChainGameOver | null;
  statusMessage: string | null;
}

export interface WordChainPrivateState {
  remainingChallenges: number;
  myChallengeVote: WordChainChallengeVoteChoice | null;
  isAlive: boolean;
  isEligibleVoter: boolean;
  canChallengeNow: boolean;
  cannotChallengeReason: string | null;
}
