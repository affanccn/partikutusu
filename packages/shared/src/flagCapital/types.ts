import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from '../partyPackConstants';

export const FLAG_CAPITAL_GAME_ID = 'flag-capital';
export const FLAG_CAPITAL_MIN_PLAYERS = 2;
export const FLAG_CAPITAL_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;

export const FLAG_CAPITAL_CONTINENTS = [
  'avrupa',
  'asya',
  'afrika',
  'amerika',
  'okyanusya',
] as const;

export type FlagCapitalContinent = (typeof FLAG_CAPITAL_CONTINENTS)[number];

export const FLAG_CAPITAL_REGIONS = ['dunya', ...FLAG_CAPITAL_CONTINENTS] as const;
export type FlagCapitalRegion = (typeof FLAG_CAPITAL_REGIONS)[number];

export const FLAG_CAPITAL_REGION_LABELS: Readonly<Record<FlagCapitalRegion, string>> = {
  dunya: 'Dünya',
  avrupa: 'Avrupa',
  asya: 'Asya',
  afrika: 'Afrika',
  amerika: 'Amerika',
  okyanusya: 'Okyanusya',
};

export const FLAG_CAPITAL_QUESTION_TYPES = [
  'mixed',
  'flag-to-country',
  'country-to-capital',
  'capital-to-country',
  'flag-to-capital',
] as const;

export type FlagCapitalQuestionType = (typeof FLAG_CAPITAL_QUESTION_TYPES)[number];
export type FlagCapitalConcreteQuestionType = Exclude<FlagCapitalQuestionType, 'mixed'>;

export const FLAG_CAPITAL_QUESTION_TYPE_LABELS: Readonly<Record<FlagCapitalQuestionType, string>> = {
  mixed: 'Karışık',
  'flag-to-country': 'Bayrak → Ülke',
  'country-to-capital': 'Ülke → Başkent',
  'capital-to-country': 'Başkent → Ülke',
  'flag-to-capital': 'Bayrak → Başkent',
};

export const FLAG_CAPITAL_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type FlagCapitalDifficulty = (typeof FLAG_CAPITAL_DIFFICULTIES)[number];

export const FLAG_CAPITAL_DIFFICULTY_LABELS: Readonly<Record<FlagCapitalDifficulty, string>> = {
  easy: 'Kolay',
  medium: 'Orta',
  hard: 'Zor',
};

export const FLAG_CAPITAL_SOLO_MODES = ['seri', 'uc-can', 'altmis-saniye'] as const;
export type FlagCapitalSoloMode = (typeof FLAG_CAPITAL_SOLO_MODES)[number];

export const FLAG_CAPITAL_SOLO_MODE_META: Readonly<
  Record<
    FlagCapitalSoloMode,
    { id: FlagCapitalSoloMode; title: string; subtitle: string; badge: string }
  >
> = {
  seri: {
    id: 'seri',
    title: 'Seri Modu',
    subtitle: 'Tek can! İlk hatada seri biter, en uzun seriyi kır.',
    badge: '1 Can',
  },
  'uc-can': {
    id: 'uc-can',
    title: '3 Can Modu',
    subtitle: '3 hata hakkıyla olabildiğince çok doğru cevap ver.',
    badge: '3 Can',
  },
  'altmis-saniye': {
    id: 'altmis-saniye',
    title: '60 Saniye Yarışı',
    subtitle: '1 dakikada ne kadar çok bayrak ve başkent bilebilirsin?',
    badge: '60 sn',
  },
};

export interface FlagCapitalCountry {
  readonly id: string;
  readonly isoCode: string;
  readonly name: string;
  /** Birden fazla/belirsiz başkenti olan ülkelerde null (yalnızca bayrak→ülke sorularında kullanılır). */
  readonly capital: string | null;
  readonly continent: FlagCapitalContinent;
  readonly similarFlags: readonly string[];
}

export interface FlagCapitalOption {
  readonly id: string;
  readonly label: string;
}

export interface FlagCapitalQuestion {
  readonly questionType: FlagCapitalConcreteQuestionType;
  readonly promptText: string;
  readonly flagIsoCode: string | null;
  readonly countryId: string;
  readonly countryName: string;
  readonly capitalName: string | null;
  readonly options: readonly FlagCapitalOption[];
  readonly correctOptionId: string;
  readonly correctLabel: string;
}

export const flagCapitalSettingsSchema = z.object({
  questionType: z.enum(FLAG_CAPITAL_QUESTION_TYPES).default('mixed'),
  difficulty: z.enum(FLAG_CAPITAL_DIFFICULTIES).default('medium'),
  region: z.enum(FLAG_CAPITAL_REGIONS).default('dunya'),
  roundCount: z
    .union([z.literal(10), z.literal(15), z.literal(20)])
    .default(10),
  turnDurationSeconds: z
    .union([z.literal(10), z.literal(15), z.literal(20)])
    .default(15),
});

export type FlagCapitalSettings = z.infer<typeof flagCapitalSettingsSchema>;

export const DEFAULT_FLAG_CAPITAL_SETTINGS: FlagCapitalSettings = flagCapitalSettingsSchema.parse(
  {},
);

export const flagCapitalActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_ANSWER'),
    optionId: z.string().trim().min(1).max(32),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type FlagCapitalAction = z.infer<typeof flagCapitalActionSchema>;

export type FlagCapitalPhase = 'QUESTION' | 'REVEAL' | 'GAME_OVER';

export interface FlagCapitalPublicPlayer {
  id: string;
  nickname: string;
  score: number;
  correctCount: number;
  streak: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface FlagCapitalRevealSummary {
  correctOptionId: string;
  correctLabel: string;
  countryName: string;
  capitalName: string | null;
  flagIsoCode: string;
  answers: Array<{
    playerId: string;
    nickname: string;
    optionId: string | null;
    isCorrect: boolean;
    pointsEarned: number;
    responseMs: number | null;
  }>;
}

export interface FlagCapitalPublicState {
  phase: FlagCapitalPhase;
  roundIndex: number;
  totalRounds: number;
  questionType: FlagCapitalConcreteQuestionType;
  promptText: string;
  flagIsoCode: string | null;
  options: readonly FlagCapitalOption[];
  submittedCount: number;
  totalActiveCount: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: FlagCapitalPublicPlayer[];
  reveal: FlagCapitalRevealSummary | null;
  winnerIds: string[];
  statusMessage: string | null;
  settings: FlagCapitalSettings;
}

export interface FlagCapitalPrivateState {
  hasSubmitted: boolean;
  myOptionId: string | null;
}
