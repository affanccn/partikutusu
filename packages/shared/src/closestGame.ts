import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const CLOSEST_GAME_ID = 'closest';
export const CLOSEST_MIN_PLAYERS = 2;
export const CLOSEST_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const CLOSEST_MIN_PLAYERS_TO_CONTINUE = 2;
export const CLOSEST_TOTAL_ROUNDS = 6;
export const CLOSEST_GUESS_DURATION_MS = 35_000;
export const CLOSEST_VOTE_DURATION_MS = 25_000;
export const CLOSEST_REVEAL_DURATION_MS = 12_000;
export const CLOSEST_MIN_NUMBER = -1_000_000_000;
export const CLOSEST_MAX_NUMBER = 1_000_000_000;

export const closestSettingsSchema = z.object({
  roundCount: z.union([z.literal(4), z.literal(6), z.literal(8), z.literal(10)]).default(6),
  guessDurationSeconds: z.union([z.literal(25), z.literal(35), z.literal(50)]).default(35),
  voteDurationSeconds: z.union([z.literal(20), z.literal(25), z.literal(35)]).default(25),
});

export type ClosestSettings = z.infer<typeof closestSettingsSchema>;

export const DEFAULT_CLOSEST_SETTINGS: ClosestSettings = {
  roundCount: 6,
  guessDurationSeconds: 35,
  voteDurationSeconds: 25,
};

export const closestGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    value: z
      .number({
        required_error: 'Tahmin değeri zorunludur.',
        invalid_type_error: 'Tahmin geçerli bir sayı olmalıdır.',
      })
      .finite('Tahmin geçerli bir sayı olmalıdır.')
      .min(CLOSEST_MIN_NUMBER, 'Tahmin çok küçük.')
      .max(CLOSEST_MAX_NUMBER, 'Tahmin çok büyük.'),
  }),
  z.object({
    type: z.literal('VOTE_SLOT'),
    slotId: z.string().trim().min(1, 'Bir tahmin seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type ClosestGameAction = z.infer<typeof closestGameActionSchema>;

export type ClosestGamePhase = 'GUESSING' | 'VOTING' | 'REVEAL' | 'GAME_OVER';

export interface ClosestPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface ClosestPublicSlot {
  id: string;
  value: number;
}

export interface ClosestRevealSlot {
  id: string;
  value: number;
  diff: number;
  isClosest: boolean;
  ownerIds: string[];
  ownerNicknames: string[];
  voterIds: string[];
  voterNicknames: string[];
}

export interface ClosestRoundReveal {
  correctAnswer: number;
  unit: string;
  slots: ClosestRevealSlot[];
  roundPointsByPlayerId: Record<string, number>;
}

export interface ClosestGamePublicState {
  phase: ClosestGamePhase;
  roundIndex: number;
  totalRounds: number;
  question: string;
  unit: string;
  phaseEndsAt: number | null;
  serverNow: number;
  players: ClosestPublicPlayer[];
  submittedCount: number;
  votedCount: number;
  totalActiveCount: number;
  slots: ClosestPublicSlot[];
  reveal: ClosestRoundReveal | null;
  statusMessage: string | null;
}

export interface ClosestGamePrivateState {
  myGuess: number | null;
  hasSubmittedGuess: boolean;
  ownSlotId: string | null;
  myVotedSlotId: string | null;
  hasVoted: boolean;
}
