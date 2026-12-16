import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from '../partyPackConstants';

export const HIGHER_LOWER_GAME_ID = 'higher-lower';
export const HIGHER_LOWER_MIN_PLAYERS = 2;
export const HIGHER_LOWER_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const HIGHER_LOWER_MIN_PLAYERS_TO_CONTINUE = 2;
export const HIGHER_LOWER_MIXED_CATEGORY_ID = 'karisik';
export const HIGHER_LOWER_REVEAL_DURATION_MS = 4_500;
export const HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY = 25;

export const HIGHER_LOWER_GROUPS = [
  { id: 'cografya', label: 'Coğrafya', emoji: '🌍' },
  { id: 'mimari', label: 'Mimari & Yapılar', emoji: '🏛️' },
  { id: 'hayvanlar', label: 'Hayvanlar', emoji: '🦁' },
  { id: 'uzay-bilim', label: 'Uzay & Bilim', emoji: '🪐' },
  { id: 'film-dizi', label: 'Film & Dizi', emoji: '🎬' },
  { id: 'muzik', label: 'Müzik', emoji: '🎵' },
  { id: 'spor', label: 'Spor', emoji: '⚽' },
  { id: 'tarih-kultur', label: 'Tarih & Kültür', emoji: '📜' },
  { id: 'yiyecek-gunluk', label: 'Yiyecek & Günlük Hayat', emoji: '🍽️' },
  { id: 'teknoloji', label: 'Teknoloji', emoji: '📱' },
] as const;

export type HigherLowerGroupId = (typeof HIGHER_LOWER_GROUPS)[number]['id'];

export type HigherLowerFormatStyle =
  | 'compact'
  | 'integer'
  | 'decimal1'
  | 'year'
  | 'currency-usd'
  | 'currency-millions-usd'
  | 'imdb'
  | 'duration-sec';

export type HigherLowerChoice = 'higher' | 'lower';

export interface HigherLowerCategoryMeta {
  readonly id: string;
  readonly title: string;
  readonly emoji: string;
  readonly group: HigherLowerGroupId;
  readonly question: string;
  readonly higherLabel: string;
  readonly lowerLabel: string;
  readonly unit: string;
  readonly formatStyle: HigherLowerFormatStyle;
  readonly sourceLabel: string;
  readonly asOf: number;
  readonly isApproximate: boolean;
  readonly minRatio: number;
  readonly minDiff?: number;
  readonly minItems: number;
  readonly itemCount: number;
}

export interface HigherLowerItem {
  readonly id: string;
  readonly name: string;
  readonly value: number;
  readonly emoji?: string;
  readonly flag?: string;
  readonly note?: string;
}

export interface HigherLowerCategoryData {
  readonly meta: HigherLowerCategoryMeta;
  readonly items: readonly HigherLowerItem[];
}

export const higherLowerItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  value: z.number().finite().positive('Değer sonlu ve pozitif olmalıdır.'),
  emoji: z.string().trim().min(1).max(16).optional(),
  flag: z.string().trim().min(1).max(16).optional(),
  note: z.string().trim().min(1).max(160).optional(),
});

export const higherLowerSettingsSchema = z.object({
  categoryId: z.string().trim().min(1).default(HIGHER_LOWER_MIXED_CATEGORY_ID),
  lives: z.number().int().min(1).max(5).default(3),
  turnDurationSeconds: z
    .union([z.literal(8), z.literal(10), z.literal(15), z.literal(20)])
    .default(10),
  maxRounds: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(30)]).default(20),
});

export type HigherLowerSettings = z.infer<typeof higherLowerSettingsSchema>;

export const DEFAULT_HIGHER_LOWER_SETTINGS: HigherLowerSettings = {
  categoryId: HIGHER_LOWER_MIXED_CATEGORY_ID,
  lives: 3,
  turnDurationSeconds: 10,
  maxRounds: 20,
};

export const higherLowerGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    choice: z.enum(['higher', 'lower']),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type HigherLowerGameAction = z.infer<typeof higherLowerGameActionSchema>;

export type HigherLowerGamePhase = 'GUESSING' | 'REVEAL' | 'GAME_OVER';

export interface HigherLowerPublicCard {
  id: string;
  name: string;
  emoji?: string;
  flag?: string;
  note?: string;
}

export interface HigherLowerRevealedCard extends HigherLowerPublicCard {
  value: number;
  formattedValue: string;
}

export interface HigherLowerPublicPlayer {
  id: string;
  nickname: string;
  score: number;
  lives: number;
  maxLives: number;
  currentStreak: number;
  bestStreak: number;
  isAlive: boolean;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface HigherLowerRevealChoice {
  playerId: string;
  nickname: string;
  choice: HigherLowerChoice | null;
  isCorrect: boolean;
  livesAfter: number;
  eliminatedThisRound: boolean;
}

export interface HigherLowerRoundReveal {
  rightValue: number;
  rightFormattedValue: string;
  correctChoice: HigherLowerChoice;
  choices: HigherLowerRevealChoice[];
}

export interface HigherLowerGamePublicState {
  phase: HigherLowerGamePhase;
  roundIndex: number;
  maxRounds: number;
  selectedCategoryId: string;
  categoryId: string;
  categoryTitle: string;
  categoryEmoji: string;
  question: string;
  higherLabel: string;
  lowerLabel: string;
  sourceLabel: string;
  asOf: number;
  isApproximate: boolean;
  leftCard: HigherLowerRevealedCard;
  rightCard: HigherLowerPublicCard;
  submittedCount: number;
  aliveCount: number;
  players: HigherLowerPublicPlayer[];
  reveal: HigherLowerRoundReveal | null;
  winnerIds: string[];
  phaseEndsAt: number | null;
  serverNow: number;
  statusMessage: string | null;
}

export interface HigherLowerGamePrivateState {
  myChoice: HigherLowerChoice | null;
  hasSubmitted: boolean;
  isAlive: boolean;
  lives: number;
  currentStreak: number;
  bestStreak: number;
}
