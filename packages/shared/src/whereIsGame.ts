import { z } from 'zod';
import { TURKEY_MAP_BOUNDS } from './whereIsLocations';

export const WHERE_IS_GAME_ID = 'where-is';
export const WHERE_IS_MIN_PLAYERS = 2;
export const WHERE_IS_MAX_PLAYERS = 12;
export const WHERE_IS_MIN_PLAYERS_TO_CONTINUE = 2;
export const WHERE_IS_REVEAL_DURATION_MS = 10_000;

export const whereIsSettingsSchema = z.object({
  roundCount: z
    .union([z.literal(5), z.literal(8), z.literal(12)], {
      errorMap: () => ({ message: 'Tur sayısı 5, 8 veya 12 olmalıdır.' }),
    })
    .default(8),
  pinDurationSeconds: z
    .union([z.literal(20), z.literal(30), z.literal(45)], {
      errorMap: () => ({ message: 'İşaretleme süresi 20, 30 veya 45 saniye olmalıdır.' }),
    })
    .default(30),
});

export type WhereIsSettings = z.infer<typeof whereIsSettingsSchema>;

export const DEFAULT_WHERE_IS_SETTINGS: WhereIsSettings = {
  roundCount: 8,
  pinDurationSeconds: 30,
};

export const whereIsGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLACE_PIN'),
    lat: z
      .number({ invalid_type_error: 'Enlem sayı olmalıdır.' })
      .min(TURKEY_MAP_BOUNDS.latMin, 'İşaret harita sınırları içinde olmalıdır.')
      .max(TURKEY_MAP_BOUNDS.latMax, 'İşaret harita sınırları içinde olmalıdır.'),
    lng: z
      .number({ invalid_type_error: 'Boylam sayı olmalıdır.' })
      .min(TURKEY_MAP_BOUNDS.lngMin, 'İşaret harita sınırları içinde olmalıdır.')
      .max(TURKEY_MAP_BOUNDS.lngMax, 'İşaret harita sınırları içinde olmalıdır.'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type WhereIsGameAction = z.infer<typeof whereIsGameActionSchema>;

export type WhereIsGamePhase = 'PINNING' | 'REVEAL' | 'GAME_OVER';

export interface WhereIsPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface WhereIsRevealGuess {
  playerId: string;
  nickname: string;
  lat: number;
  lng: number;
  distanceKm: number;
  pointsAwarded: number;
  isClosest: boolean;
}

export interface WhereIsRoundReveal {
  targetLat: number;
  targetLng: number;
  region: string;
  guesses: WhereIsRevealGuess[];
}

export interface WhereIsGamePublicState {
  phase: WhereIsGamePhase;
  roundIndex: number;
  totalRounds: number;
  locationName: string;
  locationCategory: string;
  submittedCount: number;
  totalActiveCount: number;
  reveal: WhereIsRoundReveal | null;
  players: WhereIsPublicPlayer[];
  phaseEndsAt: number | null;
  serverNow: number;
  statusMessage: string | null;
}

export interface WhereIsGamePrivateState {
  hasPlacedPin: boolean;
  myPin: { lat: number; lng: number } | null;
}
