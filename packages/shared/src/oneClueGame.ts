import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const ONE_CLUE_GAME_ID = 'one-clue';
export const ONE_CLUE_MIN_PLAYERS = 3;
export const ONE_CLUE_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const ONE_CLUE_MIN_PLAYERS_TO_CONTINUE = 2;
export const ONE_CLUE_CLUE_DURATION_MS = 40_000;
export const ONE_CLUE_GUESS_DURATION_MS = 35_000;
export const ONE_CLUE_REVEAL_DURATION_MS = 10_000;

export const oneClueSettingsSchema = z.object({
  roundsPerPlayer: z.union([z.literal(1), z.literal(2)]).default(1),
  clueDurationSeconds: z.union([z.literal(30), z.literal(40), z.literal(60)]).default(40),
  guessDurationSeconds: z.union([z.literal(25), z.literal(35), z.literal(50)]).default(35),
});

export type OneClueSettings = z.infer<typeof oneClueSettingsSchema>;

export const DEFAULT_ONE_CLUE_SETTINGS: OneClueSettings = {
  roundsPerPlayer: 1,
  clueDurationSeconds: 40,
  guessDurationSeconds: 35,
};

export const oneClueSingleWordSchema = z
  .string({ required_error: 'İpucu kelimesi zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(1, 'İpucu en az 1 karakter olmalıdır.')
      .max(30, 'İpucu en fazla 30 karakter olabilir.')
      .refine((value) => !/\s/.test(value), 'İpucu tek bir kelime olmalıdır (boşluk içeremez).'),
  );

export const oneClueGuessSchema = z
  .string({ required_error: 'Tahmin metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Tahmin boş olamaz.').max(40, 'Tahmin çok uzun.'));

export const oneClueGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_CLUE'),
    clue: oneClueSingleWordSchema,
  }),
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    text: oneClueGuessSchema,
  }),
  z.object({
    type: z.literal('PASS_GUESS'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type OneClueGameAction = z.infer<typeof oneClueGameActionSchema>;

export type OneClueGamePhase = 'WRITING_CLUES' | 'GUESSING' | 'REVEAL' | 'GAME_OVER';

export interface OneCluePublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface OneClueSurvivingClue {
  id: string;
  clue: string;
}

export interface OneClueRevealClueItem {
  playerId: string;
  nickname: string;
  clue: string | null;
  eliminated: boolean;
}

export interface OneClueRoundReveal {
  secretWord: string;
  guess: string | null;
  isCorrect: boolean;
  allClues: OneClueRevealClueItem[];
  roundPointsByPlayerId: Record<string, number>;
}

export interface OneClueGamePublicState {
  phase: OneClueGamePhase;
  roundIndex: number;
  totalRounds: number;
  guesserId: string;
  guesserNickname: string;
  submittedClueCount: number;
  totalClueGivers: number;
  survivingClues: OneClueSurvivingClue[];
  eliminatedClueCount: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: OneCluePublicPlayer[];
  reveal: OneClueRoundReveal | null;
  statusMessage: string | null;
}

export interface OneClueGamePrivateState {
  isGuesser: boolean;
  secretWord: string | null;
  myClue: string | null;
  hasSubmittedClue: boolean;
}
