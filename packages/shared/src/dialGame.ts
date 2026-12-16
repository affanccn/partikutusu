import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const DIAL_GAME_ID = 'dial';
export const DIAL_MIN_PLAYERS = 3;
export const DIAL_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const DIAL_MIN_PLAYERS_TO_CONTINUE = 2;
export const DIAL_CLUE_DURATION_MS = 45_000;
export const DIAL_GUESS_DURATION_MS = 40_000;
export const DIAL_REVEAL_DURATION_MS = 12_000;
export const DIAL_MIN_VALUE = 0;
export const DIAL_MAX_VALUE = 100;

export const dialSettingsSchema = z.object({
  roundsPerPlayer: z.union([z.literal(1), z.literal(2)]).default(1),
  clueDurationSeconds: z.union([z.literal(30), z.literal(45), z.literal(60)]).default(45),
  guessDurationSeconds: z.union([z.literal(30), z.literal(40), z.literal(60)]).default(40),
});

export type DialSettings = z.infer<typeof dialSettingsSchema>;

export const DEFAULT_DIAL_SETTINGS: DialSettings = {
  roundsPerPlayer: 1,
  clueDurationSeconds: 45,
  guessDurationSeconds: 40,
};

export const dialClueSchema = z
  .string({ required_error: 'İpucu kelimesi zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'İpucunda geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(1, 'İpucu en az 1 karakter olmalıdır.')
      .max(30, 'İpucu en fazla 30 karakter olabilir.')
      .refine((value) => !/\s/.test(value), 'İpucu tek bir kelime olmalıdır (boşluk içeremez).'),
  );

export const dialGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_CLUE'),
    clue: dialClueSchema,
  }),
  z.object({
    type: z.literal('LOCK_GUESS'),
    value: z.number().int().min(DIAL_MIN_VALUE).max(DIAL_MAX_VALUE),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type DialGameAction = z.infer<typeof dialGameActionSchema>;

export type DialGamePhase = 'CLUE' | 'GUESSING' | 'REVEAL' | 'GAME_OVER';

export interface DialPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface DialRevealGuess {
  playerId: string;
  nickname: string;
  value: number | null;
  diff: number | null;
  pointsAwarded: number;
}

export interface DialRoundReveal {
  targetValue: number;
  clue: string | null;
  guesses: DialRevealGuess[];
  narratorPoints: number;
}

export interface DialGamePublicState {
  phase: DialGamePhase;
  roundIndex: number;
  totalRounds: number;
  narratorId: string;
  narratorNickname: string;
  leftLabel: string;
  rightLabel: string;
  clue: string | null;
  phaseEndsAt: number | null;
  serverNow: number;
  players: DialPublicPlayer[];
  lockedCount: number;
  totalGuessers: number;
  reveal: DialRoundReveal | null;
  statusMessage: string | null;
}

export interface DialGamePrivateState {
  isNarrator: boolean;
  targetValue: number | null;
  myGuess: number | null;
  hasLockedGuess: boolean;
}
