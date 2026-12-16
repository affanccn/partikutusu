import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const NAME_CITY_GAME_ID = 'name-city';
export const NAME_CITY_MIN_PLAYERS = 2;
export const NAME_CITY_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const NAME_CITY_MIN_PLAYERS_TO_CONTINUE = 2;
export const NAME_CITY_TOTAL_ROUNDS = 5;
export const NAME_CITY_FILL_DURATION_MS = 75_000;
export const NAME_CITY_STOP_COUNTDOWN_MS = 10_000;
export const NAME_CITY_REVIEW_DURATION_MS = 30_000;
export const NAME_CITY_REVEAL_DURATION_MS = 10_000;

export const nameCitySettingsSchema = z.object({
  roundCount: z.union([z.literal(3), z.literal(5), z.literal(7)]).default(5),
  fillDurationSeconds: z
    .union([z.literal(60), z.literal(75), z.literal(90), z.literal(120)])
    .default(75),
  reviewDurationSeconds: z.union([z.literal(20), z.literal(30), z.literal(45)]).default(30),
});

export type NameCitySettings = z.infer<typeof nameCitySettingsSchema>;

export const DEFAULT_NAME_CITY_SETTINGS: NameCitySettings = {
  roundCount: 5,
  fillDurationSeconds: 75,
  reviewDurationSeconds: 30,
};

/**
 * Ğ, Ö, Ü, J, Ç, Ş, I gibi zor harfler hariç 22 harf.
 */
export const NAME_CITY_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'İ',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'R',
  'S',
  'T',
  'U',
  'V',
  'Y',
  'Z',
] as const;

export const NAME_CITY_CATEGORIES = ['isim', 'sehir', 'hayvan', 'bitki', 'esya'] as const;
export type NameCityCategory = (typeof NAME_CITY_CATEGORIES)[number];

export const NAME_CITY_CATEGORY_LABELS: Record<NameCityCategory, string> = {
  isim: 'İsim',
  sehir: 'Şehir',
  hayvan: 'Hayvan',
  bitki: 'Bitki',
  esya: 'Eşya',
};

const nameCityFieldSchema = z
  .string()
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().max(40, 'Cevap en fazla 40 karakter olabilir.'));

export const nameCityEntriesSchema = z.object({
  isim: nameCityFieldSchema,
  sehir: nameCityFieldSchema,
  hayvan: nameCityFieldSchema,
  bitki: nameCityFieldSchema,
  esya: nameCityFieldSchema,
});

export type NameCityEntries = z.infer<typeof nameCityEntriesSchema>;

export const EMPTY_NAME_CITY_ENTRIES: NameCityEntries = {
  isim: '',
  sehir: '',
  hayvan: '',
  bitki: '',
  esya: '',
};

export const nameCityGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_ENTRIES'),
    entries: nameCityEntriesSchema,
    callStop: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('TOGGLE_CHALLENGE'),
    targetPlayerId: z.string().trim().min(1),
    category: z.enum(NAME_CITY_CATEGORIES),
  }),
  z.object({
    type: z.literal('APPROVE_REVIEW'),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type NameCityGameAction = z.infer<typeof nameCityGameActionSchema>;

export type NameCityGamePhase = 'FILLING' | 'COUNTDOWN' | 'REVIEW' | 'REVEAL' | 'GAME_OVER';

export interface NameCityPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface NameCityReviewEntry {
  playerId: string;
  nickname: string;
  entries: NameCityEntries;
  challengesByCategory: Record<NameCityCategory, string[]>;
}

export interface NameCityCategoryScoreDetail {
  text: string;
  points: number;
  rejectedByChallenge: boolean;
  wrongLetter: boolean;
}

export interface NameCityRevealPlayerResult {
  playerId: string;
  nickname: string;
  details: Record<NameCityCategory, NameCityCategoryScoreDetail>;
  roundPoints: number;
}

export interface NameCityGamePublicState {
  phase: NameCityGamePhase;
  roundIndex: number;
  totalRounds: number;
  letter: string;
  stopCallerNickname: string | null;
  phaseEndsAt: number | null;
  serverNow: number;
  players: NameCityPublicPlayer[];
  submittedCount: number;
  approvedCount: number;
  totalActiveCount: number;
  reviewEntries: NameCityReviewEntry[];
  revealResults: NameCityRevealPlayerResult[];
  statusMessage: string | null;
}

export interface NameCityGamePrivateState {
  myEntries: NameCityEntries;
  hasSubmitted: boolean;
  hasApprovedReview: boolean;
}
