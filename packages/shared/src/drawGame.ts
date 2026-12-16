import { z } from 'zod';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const DRAW_GAME_ID = 'draw-game';
export const DRAW_MIN_PLAYERS = 2;
export const DRAW_MAX_PLAYERS = 12;

export const DRAW_WORD_PICK_MS = 10_000;
export const DRAW_TURN_RESULT_MS = 6_000;
export const DRAW_DISCONNECT_GRACE_MS = 15_000;
export const DRAW_MAX_POINTS_PER_BATCH = 200;
export const DRAW_MAX_POINTS_PER_TURN = 20_000;
export const DRAW_MAX_GUESS_FEED = 40;
export const DRAW_MIN_GUESS_LENGTH = 1;
export const DRAW_MAX_GUESS_LENGTH = 30;
export const DRAW_LOGICAL_WIDTH = 1000;
export const DRAW_LOGICAL_HEIGHT = 750;

export const DRAW_PALETTE = [
  '#111827',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
  '#ffffff',
] as const;

export const DRAW_BRUSH_SIZES = ['sm', 'md', 'lg'] as const;
export type DrawBrushSize = (typeof DRAW_BRUSH_SIZES)[number];
export type DrawTool = 'pen' | 'eraser';

export const drawGameSettingsSchema = z.object({
  roundCount: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], {
      errorMap: () => ({ message: 'Tur sayısı 1, 2, 3 veya 4 olmalıdır.' }),
    })
    .default(2),
  drawDurationSeconds: z
    .union([z.literal(45), z.literal(60), z.literal(80), z.literal(100), z.literal(120)], {
      errorMap: () => ({ message: 'Çizim süresi 45, 60, 80, 100 veya 120 saniye olmalıdır.' }),
    })
    .default(80),
});

export type DrawGameSettings = z.infer<typeof drawGameSettingsSchema>;

export const DEFAULT_DRAW_GAME_SETTINGS: DrawGameSettings = {
  roundCount: 2,
  drawDurationSeconds: 80,
};

export const drawGuessTextSchema = z
  .string({ required_error: 'Tahmin metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(DRAW_MIN_GUESS_LENGTH, `Tahmin en az ${DRAW_MIN_GUESS_LENGTH} karakter olmalıdır.`)
      .max(DRAW_MAX_GUESS_LENGTH, `Tahmin en fazla ${DRAW_MAX_GUESS_LENGTH} karakter olabilir.`),
  );

export const drawGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PICK_WORD'),
    word: z.string().trim().min(1, 'Bir kelime seçilmelidir.'),
  }),
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    text: drawGuessTextSchema,
  }),
]);

export type DrawGameAction = z.infer<typeof drawGameActionSchema>;

export const drawPointSchema = z.object({
  x: z.number().int().min(0).max(1000),
  y: z.number().int().min(0).max(1000),
});

export type DrawPoint = z.infer<typeof drawPointSchema>;

export const drawStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('STROKE_START'),
    turnId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
    tool: z.enum(['pen', 'eraser']),
    color: z.enum(DRAW_PALETTE),
    size: z.enum(DRAW_BRUSH_SIZES),
    points: z.array(drawPointSchema).min(1).max(DRAW_MAX_POINTS_PER_BATCH),
  }),
  z.object({
    type: z.literal('STROKE_APPEND'),
    turnId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
    points: z.array(drawPointSchema).min(1).max(DRAW_MAX_POINTS_PER_BATCH),
  }),
  z.object({
    type: z.literal('STROKE_END'),
    turnId: z.number().int().positive(),
    strokeId: z.string().trim().min(1).max(64),
  }),
  z.object({
    type: z.literal('UNDO'),
    turnId: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('CLEAR'),
    turnId: z.number().int().positive(),
  }),
]);

export type DrawStreamEvent = z.infer<typeof drawStreamEventSchema>;

export interface DrawStroke {
  id: string;
  tool: DrawTool;
  color: (typeof DRAW_PALETTE)[number];
  size: DrawBrushSize;
  points: DrawPoint[];
}

export interface DrawCanvasSnapshot {
  turnId: number;
  strokes: DrawStroke[];
}

export type DrawGamePhase = 'WORD_PICK' | 'DRAWING' | 'TURN_RESULT' | 'GAME_OVER';

export interface DrawPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  hasGuessed: boolean;
  score: number;
}

export interface DrawGuessEntry {
  id: string;
  playerId: string;
  nickname: string;
  kind: 'guess' | 'correct';
  text: string;
}

export interface DrawCorrectGuesserInfo {
  playerId: string;
  nickname: string;
  order: number;
  points: number;
}

export interface DrawTurnResult {
  word: string;
  drawerId: string;
  drawerNickname: string;
  reason: string;
  correctGuessers: DrawCorrectGuesserInfo[];
  turnPointsByPlayerId: Record<string, number>;
}

export interface DrawGamePublicState {
  phase: DrawGamePhase;
  turnId: number;
  currentRound: number;
  totalRounds: number;
  currentDrawerId: string | null;
  wordCategory: string | null;
  wordMask: string | null;
  phaseEndsAt: number | null;
  serverNow: number;
  players: DrawPublicPlayer[];
  guesses: DrawGuessEntry[];
  turnResult: DrawTurnResult | null;
  statusMessage: string | null;
}

export interface DrawGamePrivateState {
  isDrawer: boolean;
  wordChoices: string[];
  chosenWord: string | null;
  hasGuessed: boolean;
  closeGuessMessage: string | null;
}
