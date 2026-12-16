import { z } from 'zod';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';
import { WHO_AM_I_CATEGORIES } from './whoAmICharacters';

export const WHO_AM_I_GAME_ID = 'who-am-i';
export const WHO_AM_I_MIN_PLAYERS = 3;
export const WHO_AM_I_MAX_PLAYERS = 12;
export const WHO_AM_I_MIN_PLAYERS_TO_CONTINUE = 2;

export const whoAmISettingsSchema = z.object({
  category: z.enum(['all', ...WHO_AM_I_CATEGORIES]).default('all'),
  turnDurationSeconds: z
    .union([z.literal(45), z.literal(60), z.literal(90)], {
      errorMap: () => ({ message: 'Sıra süresi 45, 60 veya 90 saniye olmalıdır.' }),
    })
    .default(60),
  maxWrongGuesses: z
    .union([z.literal(2), z.literal(3), z.literal(5)], {
      errorMap: () => ({ message: 'Maksimum yanlış tahmin hakkı 2, 3 veya 5 olmalıdır.' }),
    })
    .default(3),
});

export type WhoAmISettings = z.infer<typeof whoAmISettingsSchema>;

export const DEFAULT_WHO_AM_I_SETTINGS: WhoAmISettings = {
  category: 'all',
  turnDurationSeconds: 60,
  maxWrongGuesses: 3,
};

export const whoAmIGuessTextSchema = z
  .string({ required_error: 'Tahmin metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(1, 'Tahmin en az 1 karakter olmalıdır.')
      .max(50, 'Tahmin en fazla 50 karakter olabilir.'),
  );

export const whoAmIGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    text: whoAmIGuessTextSchema,
  }),
  z.object({
    type: z.literal('END_TURN'),
  }),
  z.object({
    type: z.literal('HOST_APPROVE_GUESS'),
  }),
]);

export type WhoAmIGameAction = z.infer<typeof whoAmIGameActionSchema>;

export type WhoAmIGamePhase = 'PLAYING' | 'GAME_OVER';

export interface WhoAmIPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  category: string;
  solvedRank: number | null;
  wrongGuesses: number;
  isEliminated: boolean;
  score: number;
  revealedCharacter: string | null;
}

export interface WhoAmILogEntry {
  id: string;
  text: string;
}

export interface WhoAmIGamePublicState {
  phase: WhoAmIGamePhase;
  currentTurnPlayerId: string | null;
  players: WhoAmIPublicPlayer[];
  maxWrongGuesses: number;
  recentLog: WhoAmILogEntry[];
  phaseEndsAt: number | null;
  serverNow: number;
  statusMessage: string | null;
}

export interface WhoAmIOtherCharacter {
  name: string;
  category: string;
}

export interface WhoAmIGamePrivateState {
  myCategory: string;
  myRevealedCharacter: string | null;
  otherCharactersByPlayerId: Record<string, WhoAmIOtherCharacter>;
  wrongGuesses: number;
  solvedRank: number | null;
  isEliminated: boolean;
}
