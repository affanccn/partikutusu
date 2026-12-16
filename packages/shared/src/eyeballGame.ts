import { z } from 'zod';

export const EYEBALL_GAME_ID = 'eyeball';
export const EYEBALL_MIN_PLAYERS = 2;
export const EYEBALL_MAX_PLAYERS = 12;
export const EYEBALL_MIN_PLAYERS_TO_CONTINUE = 2;
export const EYEBALL_REVEAL_DURATION_MS = 9_000;
export const EYEBALL_DOT_PREVIEW_MS = 5_000;

export const eyeballSettingsSchema = z.object({
  roundCount: z
    .union([z.literal(5), z.literal(8), z.literal(10)], {
      errorMap: () => ({ message: 'Tur sayısı 5, 8 veya 10 olmalıdır.' }),
    })
    .default(5),
  roundDurationSeconds: z
    .union([z.literal(15), z.literal(25), z.literal(35)], {
      errorMap: () => ({ message: 'Tur süresi 15, 25 veya 35 saniye olmalıdır.' }),
    })
    .default(25),
});

export type EyeballSettings = z.infer<typeof eyeballSettingsSchema>;

export const DEFAULT_EYEBALL_SETTINGS: EyeballSettings = {
  roundCount: 5,
  roundDurationSeconds: 25,
};

export type EyeballChallengeKind = 'ANGLE' | 'MIDPOINT' | 'CIRCLE' | 'COUNT_DOTS' | 'BALL_LANDING';

export interface EyeballPoint {
  x: number;
  y: number;
}

export type EyeballPublicPrompt =
  | {
      kind: 'ANGLE';
      targetAngleDeg: number;
      baseAngleDeg: number;
    }
  | {
      kind: 'MIDPOINT';
      ax: number;
      ay: number;
      bx: number;
      by: number;
    }
  | {
      kind: 'CIRCLE';
      cx: number;
      cy: number;
      targetRadius: number;
    }
  | {
      kind: 'COUNT_DOTS';
      dots: EyeballPoint[];
      hideDotsAt: number;
    }
  | {
      kind: 'BALL_LANDING';
      startX: number;
      startY: number;
      groundY: number;
      visiblePoints: EyeballPoint[];
    };

export type EyeballSubmission =
  | { kind: 'ANGLE'; angleDeg: number }
  | { kind: 'MIDPOINT'; x: number; y: number }
  | { kind: 'CIRCLE'; points: EyeballPoint[] }
  | { kind: 'COUNT_DOTS'; count: number }
  | { kind: 'BALL_LANDING'; x: number };

export const eyeballGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_ANGLE'),
    angleDeg: z
      .number({ invalid_type_error: 'Açı bir sayı olmalıdır.' })
      .min(0, 'Açı en az 0 derece olmalıdır.')
      .max(180, 'Açı en fazla 180 derece olabilir.'),
  }),
  z.object({
    type: z.literal('SUBMIT_MIDPOINT'),
    x: z.number().min(0).max(1000),
    y: z.number().min(0).max(600),
  }),
  z.object({
    type: z.literal('SUBMIT_CIRCLE'),
    points: z
      .array(
        z.object({
          x: z.number().min(0).max(1000),
          y: z.number().min(0).max(600),
        }),
      )
      .min(12, 'Tam bir daire çizmek için parmağını/fareni biraz daha sürükle.')
      .max(90),
  }),
  z.object({
    type: z.literal('SUBMIT_COUNT'),
    count: z
      .number({ invalid_type_error: 'Sayı girilmelidir.' })
      .int('Tam sayı girilmelidir.')
      .min(1, 'En az 1 nokta girebilirsin.')
      .max(200, 'En fazla 200 girebilirsin.'),
  }),
  z.object({
    type: z.literal('SUBMIT_LANDING'),
    x: z.number().min(0).max(1000),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type EyeballGameAction = z.infer<typeof eyeballGameActionSchema>;

export type EyeballGamePhase = 'PLAYING' | 'REVEAL' | 'GAME_OVER';

export interface EyeballPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export type EyeballRevealSolution =
  | { kind: 'ANGLE'; targetAngleDeg: number; baseAngleDeg: number }
  | { kind: 'MIDPOINT'; mx: number; my: number }
  | { kind: 'CIRCLE'; cx: number; cy: number; targetRadius: number }
  | { kind: 'COUNT_DOTS'; exactCount: number }
  | { kind: 'BALL_LANDING'; targetX: number; groundY: number; fullPoints: EyeballPoint[] };

export interface EyeballRevealEntry {
  playerId: string;
  nickname: string;
  submission: EyeballSubmission;
  pointsAwarded: number;
  errorLabel: string;
  isBest: boolean;
}

export interface EyeballRoundReveal {
  solution: EyeballRevealSolution;
  entries: EyeballRevealEntry[];
}

export interface EyeballGamePublicState {
  phase: EyeballGamePhase;
  roundIndex: number;
  totalRounds: number;
  prompt: EyeballPublicPrompt;
  submittedCount: number;
  totalActiveCount: number;
  reveal: EyeballRoundReveal | null;
  players: EyeballPublicPlayer[];
  phaseEndsAt: number | null;
  serverNow: number;
  statusMessage: string | null;
}

export interface EyeballGamePrivateState {
  hasSubmitted: boolean;
  mySubmission: EyeballSubmission | null;
}
