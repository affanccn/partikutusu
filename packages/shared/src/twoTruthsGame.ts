import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const TWO_TRUTHS_GAME_ID = 'two-truths';
export const TWO_TRUTHS_MIN_PLAYERS = 3;
export const TWO_TRUTHS_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const TWO_TRUTHS_MIN_PLAYERS_TO_CONTINUE = 2;
export const TWO_TRUTHS_WRITING_DURATION_MS = 90_000;
export const TWO_TRUTHS_VOTING_DURATION_MS = 35_000;
export const TWO_TRUTHS_REVEAL_DURATION_MS = 10_000;
export const TWO_TRUTHS_MIN_TEXT = 2;
export const TWO_TRUTHS_MAX_TEXT = 100;

export const twoTruthsSettingsSchema = z.object({
  writingDurationSeconds: z.union([z.literal(60), z.literal(90), z.literal(120)]).default(90),
  votingDurationSeconds: z.union([z.literal(25), z.literal(35), z.literal(50)]).default(35),
});

export type TwoTruthsSettings = z.infer<typeof twoTruthsSettingsSchema>;

export const DEFAULT_TWO_TRUTHS_SETTINGS: TwoTruthsSettings = {
  writingDurationSeconds: 90,
  votingDurationSeconds: 35,
};

export const twoTruthsStatementSchema = z
  .string({ required_error: 'İfade metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(TWO_TRUTHS_MIN_TEXT, `İfade en az ${TWO_TRUTHS_MIN_TEXT} karakter olmalıdır.`)
      .max(TWO_TRUTHS_MAX_TEXT, `İfade en fazla ${TWO_TRUTHS_MAX_TEXT} karakter olabilir.`),
  );

export const twoTruthsGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_TRIO'),
    statements: z.tuple([
      twoTruthsStatementSchema,
      twoTruthsStatementSchema,
      twoTruthsStatementSchema,
    ]),
    lieIndex: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  }),
  z.object({
    type: z.literal('VOTE_LIE'),
    statementId: z.string().trim().min(1, 'Bir ifade seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_TURN'),
  }),
]);

export type TwoTruthsGameAction = z.infer<typeof twoTruthsGameActionSchema>;

export type TwoTruthsGamePhase = 'WRITING' | 'VOTING' | 'REVEAL' | 'GAME_OVER';

export interface TwoTruthsPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface TwoTruthsPublicStatement {
  id: string;
  text: string;
}

export interface TwoTruthsRevealStatement {
  id: string;
  text: string;
  isLie: boolean;
  voterIds: string[];
  voterNicknames: string[];
}

export interface TwoTruthsTurnReveal {
  authorId: string;
  authorNickname: string;
  lieStatementId: string;
  statements: TwoTruthsRevealStatement[];
  fooledCount: number;
  roundPointsByPlayerId: Record<string, number>;
}

export interface TwoTruthsGamePublicState {
  phase: TwoTruthsGamePhase;
  turnIndex: number;
  totalTurns: number;
  currentAuthorId: string | null;
  currentAuthorNickname: string | null;
  statements: TwoTruthsPublicStatement[];
  phaseEndsAt: number | null;
  serverNow: number;
  players: TwoTruthsPublicPlayer[];
  submittedCount: number;
  totalActiveCount: number;
  votedCount: number;
  totalVoters: number;
  reveal: TwoTruthsTurnReveal | null;
  statusMessage: string | null;
}

export interface TwoTruthsGamePrivateState {
  hasSubmittedTrio: boolean;
  myStatements: [string, string, string] | null;
  myLieIndex: 0 | 1 | 2 | null;
  isCurrentAuthor: boolean;
  myVotedStatementId: string | null;
}
