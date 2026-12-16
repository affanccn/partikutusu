import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const WHO_SAID_GAME_ID = 'who-said';
export const WHO_SAID_MIN_PLAYERS = 3;
export const WHO_SAID_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const WHO_SAID_MIN_PLAYERS_TO_CONTINUE = 2;
export const WHO_SAID_TOTAL_ROUNDS = 6;
export const WHO_SAID_WRITING_DURATION_MS = 45_000;
export const WHO_SAID_MATCHING_DURATION_MS = 50_000;
export const WHO_SAID_REVEAL_DURATION_MS = 12_000;
export const WHO_SAID_MIN_ANSWER = 1;
export const WHO_SAID_MAX_ANSWER = 100;

export const whoSaidSettingsSchema = z.object({
  roundCount: z.union([z.literal(4), z.literal(6), z.literal(8)]).default(6),
  writingDurationSeconds: z.union([z.literal(30), z.literal(45), z.literal(60)]).default(45),
  matchingDurationSeconds: z.union([z.literal(40), z.literal(50), z.literal(75)]).default(50),
});

export type WhoSaidSettings = z.infer<typeof whoSaidSettingsSchema>;

export const DEFAULT_WHO_SAID_SETTINGS: WhoSaidSettings = {
  roundCount: 6,
  writingDurationSeconds: 45,
  matchingDurationSeconds: 50,
};

export const whoSaidAnswerSchema = z
  .string({ required_error: 'Cevap metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(WHO_SAID_MIN_ANSWER, `Cevap en az ${WHO_SAID_MIN_ANSWER} karakter olmalıdır.`)
      .max(WHO_SAID_MAX_ANSWER, `Cevap en fazla ${WHO_SAID_MAX_ANSWER} karakter olabilir.`),
  );

export const whoSaidGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_ANSWER'),
    text: whoSaidAnswerSchema,
  }),
  z.object({
    type: z.literal('SUBMIT_MATCHES'),
    matches: z.record(z.string().trim().min(1), z.string().trim().min(1)),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type WhoSaidGameAction = z.infer<typeof whoSaidGameActionSchema>;

export type WhoSaidGamePhase = 'WRITING' | 'MATCHING' | 'REVEAL' | 'GAME_OVER';

export interface WhoSaidPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface WhoSaidPublicAnswer {
  id: string;
  text: string;
}

export interface WhoSaidCandidateAuthor {
  id: string;
  nickname: string;
}

export interface WhoSaidRevealGuessEntry {
  matcherId: string;
  matcherNickname: string;
  guessedAuthorId: string;
  guessedAuthorNickname: string;
  isCorrect: boolean;
}

export interface WhoSaidRevealAnswer {
  id: string;
  text: string;
  authorId: string;
  authorNickname: string;
  guessedBy: WhoSaidRevealGuessEntry[];
}

export interface WhoSaidRoundReveal {
  answers: WhoSaidRevealAnswer[];
  roundPointsByPlayerId: Record<string, number>;
}

export interface WhoSaidGamePublicState {
  phase: WhoSaidGamePhase;
  roundIndex: number;
  totalRounds: number;
  prompt: string;
  phaseEndsAt: number | null;
  serverNow: number;
  players: WhoSaidPublicPlayer[];
  submittedCount: number;
  matchedCount: number;
  totalActiveCount: number;
  answers: WhoSaidPublicAnswer[];
  candidateAuthors: WhoSaidCandidateAuthor[];
  reveal: WhoSaidRoundReveal | null;
  statusMessage: string | null;
}

export interface WhoSaidGamePrivateState {
  myAnswer: string | null;
  hasSubmittedAnswer: boolean;
  ownAnswerId: string | null;
  myMatches: Record<string, string> | null;
  hasSubmittedMatches: boolean;
}
