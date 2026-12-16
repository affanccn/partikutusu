import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const WATER_FIGHT_GAME_ID = 'water-fight';
export const WATER_FIGHT_MIN_PLAYERS = 2;
export const WATER_FIGHT_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const WATER_FIGHT_MIN_PLAYERS_TO_CONTINUE = 2;
export const WATER_FIGHT_GRID_SIZE = 5;
export const WATER_FIGHT_MAX_WET = 3;
export const WATER_FIGHT_PLAN_DURATION_MS = 20_000;
export const WATER_FIGHT_RESULT_DURATION_MS = 6_000;
export const WATER_FIGHT_MAX_TURNS = 20;

export const waterFightSettingsSchema = z.object({
  maxWet: z.union([z.literal(2), z.literal(3), z.literal(5)]).default(3),
  planDurationSeconds: z.union([z.literal(15), z.literal(20), z.literal(30)]).default(20),
});

export type WaterFightSettings = z.infer<typeof waterFightSettingsSchema>;

export const DEFAULT_WATER_FIGHT_SETTINGS: WaterFightSettings = {
  maxWet: 3,
  planDurationSeconds: 20,
};

export type WaterFightMove = 'STAY' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type WaterFightDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export const waterFightGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_MOVE'),
    move: z.enum(['STAY', 'UP', 'DOWN', 'LEFT', 'RIGHT']),
    shootDir: z.enum(['UP', 'DOWN', 'LEFT', 'RIGHT']),
  }),
  z.object({
    type: z.literal('NEXT_TURN'),
  }),
]);

export type WaterFightGameAction = z.infer<typeof waterFightGameActionSchema>;

export type WaterFightGamePhase = 'PLANNING' | 'TURN_RESULT' | 'GAME_OVER';

export interface WaterFightPlayerPublic {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  x: number;
  y: number;
  wetCount: number;
  isAlive: boolean;
  score: number;
}

export interface WaterFightShotEvent {
  shooterId: string;
  shooterNickname: string;
  dir: WaterFightDirection;
  hitPlayerIds: string[];
  hitNicknames: string[];
}

export interface WaterFightTurnSummary {
  turnNumber: number;
  safeMargin: number;
  shots: WaterFightShotEvent[];
  zoneSoakedIds: string[];
  zoneSoakedNicknames: string[];
  newlyEliminatedIds: string[];
  newlyEliminatedNicknames: string[];
}

export interface WaterFightGamePublicState {
  phase: WaterFightGamePhase;
  turnNumber: number;
  maxWet: number;
  safeMargin: number;
  nextShrinkInTurns: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: WaterFightPlayerPublic[];
  submittedCount: number;
  aliveCount: number;
  turnSummary: WaterFightTurnSummary | null;
  statusMessage: string | null;
}

export interface WaterFightGamePrivateState {
  myMove: WaterFightMove | null;
  myShootDir: WaterFightDirection | null;
  hasSubmitted: boolean;
}
