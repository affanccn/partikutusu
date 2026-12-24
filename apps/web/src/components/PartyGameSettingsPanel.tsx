'use client';

import {
  BOMB_GAME_ID,
  CLOSEST_GAME_ID,
  DELAY_GAME_ID,
  DIAL_GAME_ID,
  EMOJI_GUESS_GAME_ID,
  EMOJI_PUZZLE_CATEGORIES,
  EYEBALL_GAME_ID,
  FAUCET_GAME_ID,
  FLAG_CAPITAL_DIFFICULTIES,
  FLAG_CAPITAL_DIFFICULTY_LABELS,
  FLAG_CAPITAL_GAME_ID,
  FLAG_CAPITAL_QUESTION_TYPES,
  FLAG_CAPITAL_QUESTION_TYPE_LABELS,
  FLAG_CAPITAL_REGIONS,
  FLAG_CAPITAL_REGION_LABELS,
  HERD_GAME_ID,
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_GAME_ID,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  KINGDOM_WAR_GAME_ID,
  MANGALA_GAME_ID,
  NAME_CITY_GAME_ID,
  OKEY101_GAME_ID,
  ONE_CARD_GAME_ID,
  ONE_CLUE_GAME_ID,
  ONE_TWO_GAME_ID,
  PIRATE_ISLANDS_GAME_ID,
  PISTI_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SKY_DROP_GAME_ID,
  SORT_GAME_ID,
  SPOONERISM_GAME_ID,
  STORY_CHAIN_GAME_ID,
  THIS_OR_THAT_GAME_ID,
  TIMING_GAME_ID,
  TURKISH_CHECKERS_GAME_ID,
  TWO_TRUTHS_GAME_ID,
  WATER_FIGHT_GAME_ID,
  WHERE_IS_GAME_ID,
  WHO_AM_I_CATEGORIES,
  WHO_AM_I_GAME_ID,
  WHO_MOST_GAME_ID,
  WHO_SAID_GAME_ID,
  bombSettingsSchema,
  closestSettingsSchema,
  delaySettingsSchema,
  dialSettingsSchema,
  emojiGuessSettingsSchema,
  eyeballSettingsSchema,
  faucetSettingsSchema,
  flagCapitalSettingsSchema,
  herdSettingsSchema,
  higherLowerSettingsSchema,
  kingdomWarSettingsSchema,
  mangalaSettingsSchema,
  nameCitySettingsSchema,
  okey101SettingsSchema,
  oneCardSettingsSchema,
  oneClueSettingsSchema,
  oneTwoSettingsSchema,
  pirateIslandsSettingsSchema,
  pistiSettingsSchema,
  secretCounterSettingsSchema,
  skyDropSettingsSchema,
  sortSettingsSchema,
  spoonerismSettingsSchema,
  storyChainSettingsSchema,
  thisOrThatSettingsSchema,
  timingSettingsSchema,
  turkishCheckersSettingsSchema,
  twoTruthsSettingsSchema,
  waterFightSettingsSchema,
  whereIsSettingsSchema,
  whoAmISettingsSchema,
  whoMostSettingsSchema,
  whoSaidSettingsSchema,
} from '@parti/shared';
import { Settings2 } from 'lucide-react';

interface SafeParseSchema {
  safeParse(input: unknown): { success: true; data: unknown } | { success: false };
}

interface SettingOption {
  value: string | number;
  label: string;
}

interface SettingFieldDef {
  key: string;
  label: string;
  control?: 'buttons' | 'select';
  options: readonly SettingOption[];
}

interface GameSettingsDefinition {
  schema: SafeParseSchema;
  fields: readonly SettingFieldDef[];
}

const PARTY_GAME_SETTINGS_MAP: Record<string, GameSettingsDefinition> = {
  [HERD_GAME_ID]: {
    schema: herdSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 5, label: '5 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 12, label: '12 Tur' },
        ],
      },
      {
        key: 'chooseDurationSeconds',
        label: 'Seçim Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [DIAL_GAME_ID]: {
    schema: dialSettingsSchema,
    fields: [
      {
        key: 'roundsPerPlayer',
        label: 'Kişi Başı Anlatım',
        options: [
          { value: 1, label: '1 Kez' },
          { value: 2, label: '2 Kez' },
        ],
      },
      {
        key: 'clueDurationSeconds',
        label: 'İpucu Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
      {
        key: 'guessDurationSeconds',
        label: 'Tahmin Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 40, label: '40 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
    ],
  },
  [TWO_TRUTHS_GAME_ID]: {
    schema: twoTruthsSettingsSchema,
    fields: [
      {
        key: 'writingDurationSeconds',
        label: 'Yazma Süresi',
        options: [
          { value: 60, label: '60 sn' },
          { value: 90, label: '90 sn' },
          { value: 120, label: '120 sn' },
        ],
      },
      {
        key: 'votingDurationSeconds',
        label: 'Oylama Süresi',
        options: [
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
          { value: 50, label: '50 sn' },
        ],
      },
    ],
  },
  [WHO_SAID_GAME_ID]: {
    schema: whoSaidSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 4, label: '4 Tur' },
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
        ],
      },
      {
        key: 'writingDurationSeconds',
        label: 'Yazma Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
      {
        key: 'matchingDurationSeconds',
        label: 'Eşleştirme Süresi',
        options: [
          { value: 40, label: '40 sn' },
          { value: 50, label: '50 sn' },
          { value: 75, label: '75 sn' },
        ],
      },
    ],
  },
  [CLOSEST_GAME_ID]: {
    schema: closestSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 4, label: '4 Tur' },
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 10, label: '10 Tur' },
        ],
      },
      {
        key: 'guessDurationSeconds',
        label: 'Tahmin Süresi',
        options: [
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
          { value: 50, label: '50 sn' },
        ],
      },
      {
        key: 'voteDurationSeconds',
        label: 'Oylama Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
        ],
      },
    ],
  },
  [SORT_GAME_ID]: {
    schema: sortSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 3, label: '3 Tur' },
          { value: 5, label: '5 Tur' },
          { value: 8, label: '8 Tur' },
        ],
      },
      {
        key: 'sortDurationSeconds',
        label: 'Sıralama Süresi',
        options: [
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
          { value: 90, label: '90 sn' },
        ],
      },
    ],
  },
  [DELAY_GAME_ID]: {
    schema: delaySettingsSchema,
    fields: [
      {
        key: 'durationSeconds',
        label: 'Süre',
        options: [
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
          { value: 90, label: '90 sn' },
        ],
      },
    ],
  },
  [SPOONERISM_GAME_ID]: {
    schema: spoonerismSettingsSchema,
    fields: [
      {
        key: 'difficulty',
        label: 'Zorluk Seviyesi',
        options: [
          { value: 'easy', label: 'Kolay (1 Harf)' },
          { value: 'medium', label: 'Orta (Hece Takası)' },
          { value: 'hard', label: 'Zor (3 Kelime)' },
        ],
      },
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 12, label: '12 Tur' },
        ],
      },
      {
        key: 'solveDurationSeconds',
        label: 'Çözme Süresi',
        options: [
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
          { value: 50, label: '50 sn' },
        ],
      },
    ],
  },
  [NAME_CITY_GAME_ID]: {
    schema: nameCitySettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 3, label: '3 Tur' },
          { value: 5, label: '5 Tur' },
          { value: 7, label: '7 Tur' },
        ],
      },
      {
        key: 'fillDurationSeconds',
        label: 'Yazma Süresi',
        options: [
          { value: 60, label: '60 sn' },
          { value: 75, label: '75 sn' },
          { value: 90, label: '90 sn' },
          { value: 120, label: '120 sn' },
        ],
      },
      {
        key: 'reviewDurationSeconds',
        label: 'İnceleme Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [EMOJI_GUESS_GAME_ID]: {
    schema: emojiGuessSettingsSchema,
    fields: [
      {
        key: 'category',
        label: 'Bulmaca Kategorisi',
        options: [
          { value: 'all', label: 'Karışık (Hepsi)' },
          ...EMOJI_PUZZLE_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
        ],
      },
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 12, label: '12 Tur' },
        ],
      },
      {
        key: 'guessDurationSeconds',
        label: 'Tahmin Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 40, label: '40 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
    ],
  },
  [ONE_CLUE_GAME_ID]: {
    schema: oneClueSettingsSchema,
    fields: [
      {
        key: 'roundsPerPlayer',
        label: 'Kişi Başı Tahmincilik',
        options: [
          { value: 1, label: '1 Kez' },
          { value: 2, label: '2 Kez' },
        ],
      },
      {
        key: 'clueDurationSeconds',
        label: 'İpucu Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 40, label: '40 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
      {
        key: 'guessDurationSeconds',
        label: 'Tahmin Süresi',
        options: [
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
          { value: 50, label: '50 sn' },
        ],
      },
    ],
  },
  [BOMB_GAME_ID]: {
    schema: bombSettingsSchema,
    fields: [
      {
        key: 'initialLives',
        label: 'Can Sayısı',
        options: [
          { value: 2, label: '2 Can' },
          { value: 3, label: '3 Can' },
          { value: 5, label: '5 Can' },
        ],
      },
      {
        key: 'fuseSpeed',
        label: 'Fitil Hızı',
        options: [
          { value: 'fast', label: 'Hızlı (7-13 sn)' },
          { value: 'normal', label: 'Normal (10-20 sn)' },
          { value: 'slow', label: 'Yavaş (14-26 sn)' },
        ],
      },
    ],
  },
  [STORY_CHAIN_GAME_ID]: {
    schema: storyChainSettingsSchema,
    fields: [
      {
        key: 'writeDurationSeconds',
        label: 'Yazma Süresi',
        options: [
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
          { value: 90, label: '90 sn' },
        ],
      },
      {
        key: 'voteDurationSeconds',
        label: 'Oylama Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [WHO_MOST_GAME_ID]: {
    schema: whoMostSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 5, label: '5 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 12, label: '12 Tur' },
        ],
      },
      {
        key: 'voteDurationSeconds',
        label: 'Oylama Süresi',
        options: [
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
          { value: 50, label: '50 sn' },
        ],
      },
    ],
  },
  [THIS_OR_THAT_GAME_ID]: {
    schema: thisOrThatSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 6, label: '6 Tur' },
          { value: 10, label: '10 Tur' },
          { value: 15, label: '15 Tur' },
        ],
      },
      {
        key: 'chooseDurationSeconds',
        label: 'Seçim Süresi',
        options: [
          { value: 15, label: '15 sn' },
          { value: 25, label: '25 sn' },
          { value: 40, label: '40 sn' },
        ],
      },
    ],
  },
  [TIMING_GAME_ID]: {
    schema: timingSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 4, label: '4 Tur' },
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
        ],
      },
    ],
  },
  [FAUCET_GAME_ID]: {
    schema: faucetSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 4, label: '4 Tur' },
          { value: 6, label: '6 Tur' },
          { value: 8, label: '8 Tur' },
        ],
      },
      {
        key: 'fillWindowSeconds',
        label: 'Doldurma Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
        ],
      },
    ],
  },
  [ONE_TWO_GAME_ID]: {
    schema: oneTwoSettingsSchema,
    fields: [
      {
        key: 'totalHands',
        label: 'El Sayısı',
        options: [
          { value: 3, label: '3 El' },
          { value: 5, label: '5 El' },
          { value: 7, label: '7 El' },
        ],
      },
      {
        key: 'waveDurationSeconds',
        label: 'Dalga Süresi',
        options: [
          { value: 8, label: '8 sn' },
          { value: 12, label: '12 sn' },
          { value: 16, label: '16 sn' },
        ],
      },
    ],
  },
  [WATER_FIGHT_GAME_ID]: {
    schema: waterFightSettingsSchema,
    fields: [
      {
        key: 'maxWet',
        label: 'Eleme Sınırı (Islanma)',
        options: [
          { value: 2, label: '2 Islanma' },
          { value: 3, label: '3 Islanma' },
          { value: 5, label: '5 Islanma' },
        ],
      },
      {
        key: 'planDurationSeconds',
        label: 'Hamle Süresi',
        options: [
          { value: 15, label: '15 sn' },
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
        ],
      },
    ],
  },
  [ONE_CARD_GAME_ID]: {
    schema: oneCardSettingsSchema,
    fields: [
      {
        key: 'totalHands',
        label: 'El Sayısı',
        options: [
          { value: 1, label: '1 El' },
          { value: 3, label: '3 El' },
          { value: 5, label: '5 El' },
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Tur Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [SECRET_COUNTER_GAME_ID]: {
    schema: secretCounterSettingsSchema,
    fields: [
      {
        key: 'targetCounter',
        label: 'Hedef Sayaç',
        options: [
          { value: 10, label: '10' },
          { value: 20, label: '20' },
          { value: 30, label: '30' },
          { value: 50, label: '50' },
        ],
      },
    ],
  },
  [WHERE_IS_GAME_ID]: {
    schema: whereIsSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 5, label: '5 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 12, label: '12 Tur' },
        ],
      },
      {
        key: 'pinDurationSeconds',
        label: 'İşaretleme Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [EYEBALL_GAME_ID]: {
    schema: eyeballSettingsSchema,
    fields: [
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 5, label: '5 Tur' },
          { value: 8, label: '8 Tur' },
          { value: 10, label: '10 Tur' },
        ],
      },
      {
        key: 'roundDurationSeconds',
        label: 'Tur Süresi',
        options: [
          { value: 15, label: '15 sn' },
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
        ],
      },
    ],
  },
  [WHO_AM_I_GAME_ID]: {
    schema: whoAmISettingsSchema,
    fields: [
      {
        key: 'category',
        label: 'Kategori',
        options: [
          { value: 'all', label: 'Tümü' },
          ...WHO_AM_I_CATEGORIES.map((c) => ({ value: c, label: c })),
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Sıra Süresi',
        options: [
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
          { value: 90, label: '90 sn' },
        ],
      },
      {
        key: 'maxWrongGuesses',
        label: 'Yanlış Hakkı',
        options: [
          { value: 2, label: '2 Hak' },
          { value: 3, label: '3 Hak' },
          { value: 5, label: '5 Hak' },
        ],
      },
    ],
  },
  [HIGHER_LOWER_GAME_ID]: {
    schema: higherLowerSettingsSchema,
    fields: [
      {
        key: 'categoryId',
        label: 'Kategori',
        control: 'select',
        options: [
          {
            value: HIGHER_LOWER_MIXED_CATEGORY_ID,
            label: `🎲 Karışık (${HIGHER_LOWER_CATEGORIES_META.length} Kategori)`,
          },
          ...HIGHER_LOWER_CATEGORIES_META.map((cat) => ({
            value: cat.id,
            label: `${cat.emoji} ${cat.title}`,
          })),
        ],
      },
      {
        key: 'lives',
        label: 'Can Sayısı',
        options: [
          { value: 1, label: '1 Can' },
          { value: 2, label: '2 Can' },
          { value: 3, label: '3 Can' },
          { value: 5, label: '5 Can' },
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Tur Süresi',
        options: [
          { value: 8, label: '8 sn' },
          { value: 10, label: '10 sn' },
          { value: 15, label: '15 sn' },
          { value: 20, label: '20 sn' },
        ],
      },
      {
        key: 'maxRounds',
        label: 'Maksimum Tur',
        options: [
          { value: 10, label: '10 Tur' },
          { value: 15, label: '15 Tur' },
          { value: 20, label: '20 Tur' },
          { value: 30, label: '30 Tur' },
        ],
      },
    ],
  },
  [FLAG_CAPITAL_GAME_ID]: {
    schema: flagCapitalSettingsSchema,
    fields: [
      {
        key: 'questionType',
        label: 'Soru Tipi',
        control: 'select',
        options: FLAG_CAPITAL_QUESTION_TYPES.map((t) => ({
          value: t,
          label: FLAG_CAPITAL_QUESTION_TYPE_LABELS[t],
        })),
      },
      {
        key: 'difficulty',
        label: 'Zorluk',
        options: FLAG_CAPITAL_DIFFICULTIES.map((d) => ({
          value: d,
          label: FLAG_CAPITAL_DIFFICULTY_LABELS[d],
        })),
      },
      {
        key: 'region',
        label: 'Bölge',
        control: 'select',
        options: FLAG_CAPITAL_REGIONS.map((r) => ({
          value: r,
          label: FLAG_CAPITAL_REGION_LABELS[r],
        })),
      },
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 10, label: '10 Tur' },
          { value: 15, label: '15 Tur' },
          { value: 20, label: '20 Tur' },
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Tur Süresi',
        options: [
          { value: 10, label: '10 sn' },
          { value: 15, label: '15 sn' },
          { value: 20, label: '20 sn' },
        ],
      },
    ],
  },
  [PISTI_GAME_ID]: {
    schema: pistiSettingsSchema,
    fields: [
      {
        key: 'handCount',
        label: 'El Sayısı',
        options: [
          { value: 1, label: '1 El' },
          { value: 3, label: '3 El' },
          { value: 5, label: '5 El' },
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Hamle Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 25, label: '25 sn' },
          { value: 35, label: '35 sn' },
        ],
      },
    ],
  },
  [MANGALA_GAME_ID]: {
    schema: mangalaSettingsSchema,
    fields: [
      {
        key: 'turnDurationSeconds',
        label: 'Hamle Süresi',
        options: [
          { value: 20, label: '20 sn' },
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
        ],
      },
    ],
  },
  [TURKISH_CHECKERS_GAME_ID]: {
    schema: turkishCheckersSettingsSchema,
    fields: [
      {
        key: 'turnDurationSeconds',
        label: 'Hamle Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
    ],
  },
  [OKEY101_GAME_ID]: {
    schema: okey101SettingsSchema,
    fields: [
      {
        key: 'handCount',
        label: 'El Sayısı',
        options: [
          { value: 1, label: '1 El' },
          { value: 3, label: '3 El' },
          { value: 5, label: '5 El' },
        ],
      },
      {
        key: 'turnDurationSeconds',
        label: 'Hamle Süresi',
        options: [
          { value: 30, label: '30 sn' },
          { value: 45, label: '45 sn' },
          { value: 60, label: '60 sn' },
        ],
      },
    ],
  },
  [SKY_DROP_GAME_ID]: {
    schema: skyDropSettingsSchema,
    fields: [
      {
        key: 'layerCount',
        label: 'Kat Sayısı',
        options: [
          { value: 2, label: '2 Kat' },
          { value: 3, label: '3 Kat' },
          { value: 4, label: '4 Kat' },
        ],
      },
      {
        key: 'tileDecayMs',
        label: 'Karo Düşme Hızı',
        options: [
          { value: 500, label: 'Hızlı (0.5 sn)' },
          { value: 700, label: 'Normal (0.7 sn)' },
          { value: 950, label: 'Rahat (0.95 sn)' },
        ],
      },
      {
        key: 'roundCount',
        label: 'Tur Sayısı',
        options: [
          { value: 1, label: '1 Tur' },
          { value: 3, label: '3 Tur' },
          { value: 5, label: '5 Tur' },
        ],
      },
    ],
  },
  [KINGDOM_WAR_GAME_ID]: {
    schema: kingdomWarSettingsSchema,
    fields: [
      {
        key: 'matchMode',
        label: 'Maç Modu',
        options: [
          { value: 'normal', label: 'Normal (10 dk · 65 nüfus)' },
          { value: 'long', label: 'Uzun (20 dk · 80 nüfus)' },
          { value: 'epic', label: 'Destansı (30 dk · 100 nüfus)' },
          ...(process.env.NODE_ENV !== 'production'
            ? [{ value: 'dev2m', label: '🧪 Test (2 dk · 50 nüfus · Local)' }]
            : []),
        ],
      },
    ],
  },
  [PIRATE_ISLANDS_GAME_ID]: {
    schema: pirateIslandsSettingsSchema,
    fields: [
      {
        key: 'durationMode',
        label: 'Ada Süresi',
        options: [
          { value: 'm10', label: '10 dk (3 Seviye)' },
          { value: 'm20', label: '20 dk (4 Seviye)' },
          { value: 'm30', label: '30 dk (5 Seviye)' },
          ...(process.env.NODE_ENV !== 'production'
            ? [{ value: 'dev2m', label: '🧪 Test (2 dk · Local)' }]
            : []),
        ],
      },
    ],
  },
};

interface PartyGameSettingsPanelProps {
  gameId: string;
  rawSettings: unknown;
  isHost: boolean;
  isActionPending: boolean;
  onUpdateGameSettings: (settings: unknown) => Promise<void>;
}

export function PartyGameSettingsPanel({
  gameId,
  rawSettings,
  isHost,
  isActionPending,
  onUpdateGameSettings,
}: PartyGameSettingsPanelProps) {
  const def = PARTY_GAME_SETTINGS_MAP[gameId];
  if (!def) {
    return null;
  }

  const parsed = def.schema.safeParse(rawSettings ?? {});
  const fallback = def.schema.safeParse({});
  const currentValues = (
    parsed.success ? parsed.data : fallback.success ? fallback.data : {}
  ) as Record<string, string | number>;

  return (
    <section className="party-card flex flex-col gap-4 border-white/25 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-amber-200" />
          <h2 className="font-display text-base font-bold text-white">Oyun Ayarları</h2>
        </div>
        {!isHost ? (
          <span className="rounded-md bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white/90">
            Salt okunur
          </span>
        ) : null}
      </div>

      {isHost ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {def.fields.map((field) => {
            const currentVal = currentValues[field.key];
            if (field.control === 'select') {
              const selectId = `setting-${gameId}-${field.key}`;
              return (
                <div key={field.key} className="flex flex-col gap-1.5">
                  <label htmlFor={selectId} className="text-xs font-bold text-indigo-200/80">
                    {field.label}
                  </label>
                  <select
                    id={selectId}
                    disabled={isActionPending}
                    value={String(currentVal ?? field.options[0]?.value ?? '')}
                    onChange={(e) =>
                      void onUpdateGameSettings({
                        ...currentValues,
                        [field.key]: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/25 bg-[#0e0b22] px-3 text-xs font-extrabold text-white focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/35 disabled:opacity-50"
                  >
                    {field.options.map((opt) => (
                      <option key={String(opt.value)} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }
            return (
              <div key={field.key} className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-indigo-200/80">{field.label}</span>
                <div className="flex flex-wrap gap-1.5">
                  {field.options.map((opt) => {
                    const isSelected = currentVal === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        disabled={isActionPending}
                        onClick={() =>
                          void onUpdateGameSettings({
                            ...currentValues,
                            [field.key]: opt.value,
                          })
                        }
                        className={`min-h-11 flex-1 min-w-[78px] rounded-xl border px-3 text-xs font-extrabold transition ${
                          isSelected
                            ? 'border-amber-200 bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 shadow-md shadow-amber-400/25'
                            : 'border-white/25 bg-white/10 text-white/90 hover:border-white/45 hover:bg-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {def.fields.map((field) => {
            const currentVal = currentValues[field.key];
            const matchedOpt = field.options.find((opt) => opt.value === currentVal);
            return (
              <div
                key={field.key}
                className="rounded-xl border border-indigo-400/15 bg-[#05143B]/80 p-3 text-center"
              >
                <div className="text-[11px] text-indigo-200/70">{field.label}</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {matchedOpt ? matchedOpt.label : String(currentVal ?? '—')}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
