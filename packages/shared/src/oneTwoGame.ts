import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const ONE_TWO_GAME_ID = 'one-two';
export const ONE_TWO_MIN_PLAYERS = 3;
export const ONE_TWO_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const ONE_TWO_MIN_PLAYERS_TO_CONTINUE = 2;
export const ONE_TWO_TOTAL_HANDS = 5;
export const ONE_TWO_COUNTDOWN_MS = 3_000;
export const ONE_TWO_WAVE_DURATION_MS = 12_000;
export const ONE_TWO_COLLISION_MS = 300;
export const ONE_TWO_WAVE_RESULT_MS = 3_500;
export const ONE_TWO_HAND_RESULT_MS = 8_000;

export const oneTwoSettingsSchema = z.object({
  totalHands: z.union([z.literal(3), z.literal(5), z.literal(7)]).default(5),
  waveDurationSeconds: z.union([z.literal(8), z.literal(12), z.literal(16)]).default(12),
});

export type OneTwoSettings = z.infer<typeof oneTwoSettingsSchema>;

export const DEFAULT_ONE_TWO_SETTINGS: OneTwoSettings = {
  totalHands: 5,
  waveDurationSeconds: 12,
};

export const oneTwoGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PRESS'),
  }),
  z.object({
    type: z.literal('NEXT_HAND'),
  }),
]);

export type OneTwoGameAction = z.infer<typeof oneTwoGameActionSchema>;

export type OneTwoGamePhase = 'COUNTDOWN' | 'ACTIVE' | 'WAVE_RESULT' | 'HAND_RESULT' | 'GAME_OVER';

export interface OneTwoPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  isEliminatedInHand: boolean;
  score: number;
}

export interface OneTwoPressRecord {
  playerId: string;
  nickname: string;
  pressedOffsetMs: number | null;
  eliminatedThisWave: boolean;
}

export interface OneTwoWaveSummary {
  reason: 'collision' | 'last_presser' | 'timeout';
  collidedPlayerIds: string[];
  eliminatedIds: string[];
  eliminatedNicknames: string[];
  survivorIds: string[];
  handWinnerId: string | null;
  handWinnerNickname: string | null;
  records: OneTwoPressRecord[];
}

export interface OneTwoGamePublicState {
  phase: OneTwoGamePhase;
  handIndex: number;
  totalHands: number;
  waveNumber: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: OneTwoPublicPlayer[];
  pressedCount: number;
  aliveCount: number;
  lastSummary: OneTwoWaveSummary | null;
  statusMessage: string | null;
}

export interface OneTwoGamePrivateState {
  isEliminatedInHand: boolean;
  hasPressedThisWave: boolean;
}
