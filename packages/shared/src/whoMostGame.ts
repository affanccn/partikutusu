import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const WHO_MOST_GAME_ID = 'who-most';
export const WHO_MOST_MIN_PLAYERS = 3;
export const WHO_MOST_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const WHO_MOST_MIN_PLAYERS_TO_CONTINUE = 2;
export const WHO_MOST_TOTAL_ROUNDS = 8;
export const WHO_MOST_VOTE_DURATION_MS = 35_000;
export const WHO_MOST_REVEAL_DURATION_MS = 10_000;

export const whoMostSettingsSchema = z.object({
  roundCount: z.union([z.literal(5), z.literal(8), z.literal(12)]).default(8),
  voteDurationSeconds: z.union([z.literal(25), z.literal(35), z.literal(50)]).default(35),
});

export type WhoMostSettings = z.infer<typeof whoMostSettingsSchema>;

export const DEFAULT_WHO_MOST_SETTINGS: WhoMostSettings = {
  roundCount: 8,
  voteDurationSeconds: 35,
};

export const whoMostGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_VOTE'),
    voteTargetId: z.string().trim().min(1, 'Bir kişi seçilmelidir.'),
    predictedWinnerId: z.string().trim().min(1, 'Çoğunluk tahmini seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type WhoMostGameAction = z.infer<typeof whoMostGameActionSchema>;

export type WhoMostGamePhase = 'VOTING' | 'REVEAL' | 'GAME_OVER';

export interface WhoMostPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface WhoMostVoteCount {
  playerId: string;
  nickname: string;
  count: number;
}

export interface WhoMostTitleAward {
  roundIndex: number;
  question: string;
  title: string;
  winnerIds: string[];
  winnerNicknames: string[];
}

export interface WhoMostRoundReveal {
  voteCounts: WhoMostVoteCount[];
  winnerIds: string[];
  winnerNicknames: string[];
  title: string;
  correctPredictorIds: string[];
  correctPredictorNicknames: string[];
}

export interface WhoMostGamePublicState {
  phase: WhoMostGamePhase;
  roundIndex: number;
  totalRounds: number;
  question: string;
  title: string;
  phaseEndsAt: number | null;
  serverNow: number;
  players: WhoMostPublicPlayer[];
  submittedCount: number;
  totalActiveCount: number;
  reveal: WhoMostRoundReveal | null;
  awards: WhoMostTitleAward[];
  statusMessage: string | null;
}

export interface WhoMostGamePrivateState {
  myVoteTargetId: string | null;
  myPredictedWinnerId: string | null;
  hasSubmitted: boolean;
}
