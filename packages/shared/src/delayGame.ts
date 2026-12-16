import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const DELAY_GAME_ID = 'delay';
export const DELAY_MIN_PLAYERS = 2;
export const DELAY_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const DELAY_MIN_PLAYERS_TO_CONTINUE = 2;
export const DELAY_DURATION_MS = 60_000;

export const delaySettingsSchema = z.object({
  durationSeconds: z.union([z.literal(45), z.literal(60), z.literal(90)]).default(60),
});

export type DelaySettings = z.infer<typeof delaySettingsSchema>;

export const DEFAULT_DELAY_SETTINGS: DelaySettings = {
  durationSeconds: 60,
};

export const delayAnswerTextSchema = z
  .string({ required_error: 'Cevap metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Bir cevap yazmalısın.').max(60, 'Cevap en fazla 60 karakter olabilir.'));

export const delayGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ADVANCE_FIRST'),
  }),
  z.object({
    type: z.literal('SUBMIT_ANSWER'),
    text: delayAnswerTextSchema,
  }),
]);

export type DelayGameAction = z.infer<typeof delayGameActionSchema>;

export type DelayGamePhase = 'PLAYING' | 'GAME_OVER';

export interface DelayPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
  answeredCount: number;
}

export interface DelayGamePublicState {
  phase: DelayGamePhase;
  phaseEndsAt: number | null;
  serverNow: number;
  players: DelayPublicPlayer[];
  statusMessage: string | null;
}

export interface DelayGamePrivateState {
  currentQuestionIndex: number;
  currentQuestionText: string | null;
  isFirstQuestion: boolean;
  correctCount: number;
  wrongCount: number;
  lastFeedback: 'correct' | 'wrong' | null;
  finishedAll: boolean;
}
