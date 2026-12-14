import { z } from 'zod';
import {
  DRAW_BRUSH_SIZES,
  DRAW_MAX_POINTS_PER_BATCH,
  DRAW_PALETTE,
  drawPointSchema,
  type DrawStroke,
} from './drawGame';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const TELEPHONE_GAME_ID = 'telephone-game';
export const TELEPHONE_MIN_PLAYERS = 3;
export const TELEPHONE_MAX_PLAYERS = 12;
export const TELEPHONE_MIN_PLAYERS_TO_CONTINUE = 2;

export const TELEPHONE_CHAIN_LENGTH_MAP = {
  short: 3,
  medium: 5,
  long: 7,
} as const;

export type TelephoneChainLength = keyof typeof TELEPHONE_CHAIN_LENGTH_MAP;

export const TELEPHONE_WRITE_DURATION_OPTIONS = [30, 45, 60] as const;
export const TELEPHONE_MIN_DRAW_DURATION_SECONDS = 30;
export const TELEPHONE_MAX_DRAW_DURATION_SECONDS = 600;
export const TELEPHONE_DRAW_DURATION_OPTIONS = [60, 90, 120, 180, 240, 300] as const;

export const TELEPHONE_MIN_TEXT_LENGTH = 2;
export const TELEPHONE_MAX_TEXT_LENGTH = 100;
export const TELEPHONE_MAX_POINTS_ACTIVE = 6_000;
export const TELEPHONE_MAX_POINTS_CUMULATIVE = 20_000;
export const TELEPHONE_REVEAL_HOST_AUTO_MS = 45_000;
export const TELEPHONE_REVEAL_OFFLINE_AUTO_MS = 15_000;
export const TELEPHONE_TIMEOUT_TEXT = '(süre doldu)';
export const TELEPHONE_LEFT_TEXT = '(oyuncu ayrıldı)';

export function computeTelephoneStepCount(
  chainLength: TelephoneChainLength,
  playerCount: number,
): number {
  const requested = TELEPHONE_CHAIN_LENGTH_MAP[chainLength];
  const maxOdd = playerCount % 2 === 1 ? playerCount : playerCount - 1;
  return Math.min(requested, Math.max(3, maxOdd));
}

export const telephoneGameSettingsSchema = z.object({
  chainLength: z
    .enum(['short', 'medium', 'long'], {
      errorMap: () => ({ message: 'Zincir uzunluğu kısa, orta veya uzun olmalıdır.' }),
    })
    .default('medium'),
  writeDurationSeconds: z
    .union([z.literal(30), z.literal(45), z.literal(60)], {
      errorMap: () => ({ message: 'Yazma süresi 30, 45 veya 60 saniye olmalıdır.' }),
    })
    .default(45),
  drawDurationSeconds: z
    .number({
      required_error: 'Çizim süresi zorunludur.',
      invalid_type_error: 'Çizim süresi bir sayı olmalıdır.',
    })
    .int('Çizim süresi tam sayı olmalıdır.')
    .min(
      TELEPHONE_MIN_DRAW_DURATION_SECONDS,
      `Çizim süresi en az ${TELEPHONE_MIN_DRAW_DURATION_SECONDS} saniye olmalıdır.`,
    )
    .max(
      TELEPHONE_MAX_DRAW_DURATION_SECONDS,
      `Çizim süresi en fazla ${TELEPHONE_MAX_DRAW_DURATION_SECONDS} saniye olabilir.`,
    )
    .default(90),
});

export type TelephoneGameSettings = z.infer<typeof telephoneGameSettingsSchema>;

export const DEFAULT_TELEPHONE_GAME_SETTINGS: TelephoneGameSettings = {
  chainLength: 'medium',
  writeDurationSeconds: 45,
  drawDurationSeconds: 90,
};

export const telephoneTextSchema = z
  .string({ required_error: 'Metin zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(
        TELEPHONE_MIN_TEXT_LENGTH,
        `Metin en az ${TELEPHONE_MIN_TEXT_LENGTH} karakter olmalıdır.`,
      )
      .max(
        TELEPHONE_MAX_TEXT_LENGTH,
        `Metin en fazla ${TELEPHONE_MAX_TEXT_LENGTH} karakter olabilir.`,
      ),
  );

export const telephoneGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_TEXT'),
    text: telephoneTextSchema,
  }),
  z.object({
    type: z.literal('FINISH_DRAWING'),
  }),
  z.object({
    type: z.literal('NEXT_REVEAL'),
  }),
]);

export type TelephoneGameAction = z.infer<typeof telephoneGameActionSchema>;

export const telephoneStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('STROKE_START'),
    stepId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
    tool: z.enum(['pen', 'eraser']),
    color: z.enum(DRAW_PALETTE),
    size: z.enum(DRAW_BRUSH_SIZES),
    points: z.array(drawPointSchema).min(1).max(DRAW_MAX_POINTS_PER_BATCH),
  }),
  z.object({
    type: z.literal('STROKE_APPEND'),
    stepId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
    points: z.array(drawPointSchema).min(1).max(DRAW_MAX_POINTS_PER_BATCH),
  }),
  z.object({
    type: z.literal('STROKE_END'),
    stepId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
  }),
  z.object({
    type: z.literal('UNDO'),
    stepId: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('CLEAR'),
    stepId: z.number().int().positive(),
  }),
]);

export type TelephoneStreamEvent = z.infer<typeof telephoneStreamEventSchema>;

export type TelephoneStreamSnapshot =
  | {
      mode: 'draft';
      snapshotKey: string;
      stepId: number;
      strokes: DrawStroke[];
    }
  | {
      mode: 'source';
      snapshotKey: string;
      stepId: number;
      strokes: DrawStroke[];
    }
  | {
      mode: 'reveal';
      snapshotKey: string;
      stepId: number;
      chainIndex: number;
      itemIndex: number;
      drawingsByItemIndex: Record<number, DrawStroke[]>;
    };

export type TelephoneGamePhase = 'WRITE_FIRST' | 'DRAW' | 'GUESS' | 'REVEAL' | 'GAME_OVER';

export interface TelephonePublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface TelephoneRevealItem {
  itemIndex: number;
  kind: 'text' | 'drawing';
  authorId: string;
  authorNickname: string;
  text: string | null;
}

export interface TelephoneRevealPublic {
  chainIndex: number;
  totalChains: number;
  chainOwnerId: string;
  chainOwnerNickname: string;
  itemIndex: number;
  totalItems: number;
  openedItems: TelephoneRevealItem[];
  isLastItemInChain: boolean;
  isLastChain: boolean;
  snapshotKey: string;
}

export interface TelephoneGamePublicState {
  phase: TelephoneGamePhase;
  stepIndex: number;
  stepId: number;
  totalSteps: number;
  phaseEndsAt: number | null;
  serverNow: number;
  doneCount: number;
  totalActiveCount: number;
  snapshotKey: string | null;
  players: TelephonePublicPlayer[];
  reveal: TelephoneRevealPublic | null;
  statusMessage: string | null;
}

export type TelephoneTaskKind = 'write_first' | 'draw' | 'guess' | 'reveal' | 'game_over';

export interface TelephoneGamePrivateState {
  taskKind: TelephoneTaskKind;
  isDone: boolean;
  sourceText: string | null;
  hasSourceDrawing: boolean;
  expectedSnapshotKey: string | null;
  mySubmittedText: string | null;
}
