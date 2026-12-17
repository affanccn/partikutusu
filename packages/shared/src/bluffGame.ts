import { z } from 'zod';
import { FORBIDDEN_TEXT_CHARS_RE, normalizeTurkishText } from './textUtils';

export const BLUFF_GAME_ID = 'bluff-game';
export const BLUFF_MIN_PLAYERS = 3;
export const BLUFF_MAX_PLAYERS = 12;

export const BLUFF_INTRO_MS = 4_000;
export const BLUFF_SELECT_DURATION_MS = 30_000;
export const BLUFF_REVEAL_DURATION_MS = 12_000;
export const BLUFF_MIN_LIE_LENGTH = 1;
export const BLUFF_MAX_LIE_LENGTH = 40;
export const BLUFF_MAX_OPTIONS = 13;

export const normalizeBluffAnswer = normalizeTurkishText;

export const bluffLieTextSchema = z
  .string({ required_error: 'Yalan metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(BLUFF_MIN_LIE_LENGTH, `Yalan en az ${BLUFF_MIN_LIE_LENGTH} karakter olmalıdır.`)
      .max(BLUFF_MAX_LIE_LENGTH, `Yalan en fazla ${BLUFF_MAX_LIE_LENGTH} karakter olabilir.`),
  );

export const bluffGameSettingsSchema = z.object({
  questionCount: z
    .union([z.literal(5), z.literal(7), z.literal(10)], {
      errorMap: () => ({ message: 'Soru sayısı 5, 7 veya 10 olmalıdır.' }),
    })
    .default(7),
  writingDurationSeconds: z
    .union([z.literal(30), z.literal(45), z.literal(60)], {
      errorMap: () => ({ message: 'Yazma süresi 30, 45 veya 60 saniye olmalıdır.' }),
    })
    .default(45),
  selectingDurationSeconds: z
    .union([z.literal(20), z.literal(30), z.literal(45)], {
      errorMap: () => ({ message: 'Seçim süresi 20, 30 veya 45 saniye olmalıdır.' }),
    })
    .default(30),
});

export type BluffGameSettings = z.infer<typeof bluffGameSettingsSchema>;

export const DEFAULT_BLUFF_GAME_SETTINGS: BluffGameSettings = {
  questionCount: 7,
  writingDurationSeconds: 45,
  selectingDurationSeconds: 30,
};

export const bluffGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_LIE'),
    text: bluffLieTextSchema,
  }),
  z.object({
    type: z.literal('SELECT_ANSWER'),
    optionId: z.string().trim().min(1, 'Bir seçenek seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_QUESTION'),
  }),
]);

export type BluffGameAction = z.infer<typeof bluffGameActionSchema>;

export type BluffGamePhase = 'QUESTION_INTRO' | 'WRITING' | 'SELECTING' | 'REVEAL' | 'GAME_OVER';

export interface BluffPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface BluffPublicOption {
  id: string;
  text: string;
}

export interface BluffRevealOption {
  id: string;
  text: string;
  isCorrect: boolean;
  ownerIds: string[];
  ownerNicknames: string[];
  voterIds: string[];
  voterNicknames: string[];
}

export interface BluffQuestionReveal {
  correctAnswer: string;
  options: BluffRevealOption[];
  roundPointsByPlayerId: Record<string, number>;
}

export interface BluffGamePublicState {
  phase: BluffGamePhase;
  currentQuestionIndex: number;
  totalQuestions: number;
  questionCategory: string;
  questionText: string;
  phaseEndsAt: number | null;
  serverNow: number;
  players: BluffPublicPlayer[];
  submittedCount: number;
  selectedCount: number;
  totalActivePlayers: number;
  options: BluffPublicOption[];
  reveal: BluffQuestionReveal | null;
  statusMessage: string | null;
}

export interface BluffGamePrivateState {
  myLie: string | null;
  hasSubmittedLie: boolean;
  ownOptionId: string | null;
  mySelectedOptionId: string | null;
}
