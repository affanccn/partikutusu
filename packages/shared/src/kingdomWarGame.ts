import { z } from 'zod';

export const KINGDOM_WAR_GAME_ID = 'kingdom-war';
export const KINGDOM_WAR_MIN_PLAYERS = 2;
export const KINGDOM_WAR_MAX_PLAYERS = 4;
export const KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE = 2;

export const KINGDOM_WAR_PREP_DURATION_MS = 300_000;
export const KINGDOM_WAR_FORMATION_DURATION_MS = 120_000;
export const KINGDOM_WAR_LONG_FORMATION_DURATION_MS = 180_000;
export const KINGDOM_WAR_BATTLE_DURATION_MS = 300_000;
export const KINGDOM_WAR_COUNTER_MULTIPLIER = 1.5;
export const KINGDOM_WAR_DEFEND_DAMAGE_MULTIPLIER = 0.8;
export const KINGDOM_WAR_FLANK_DAMAGE_MULTIPLIER = 1.25;
export const KINGDOM_WAR_REAR_DAMAGE_MULTIPLIER = 1.5;
export const KINGDOM_WAR_HILL_ARCHER_RANGE_BONUS_PCT = 25;
export const KINGDOM_WAR_HILL_ARCHER_DAMAGE_BONUS_PCT = 20;
export const KINGDOM_WAR_FOREST_SPEED_MULTIPLIER = 0.65;
export const KINGDOM_WAR_FOREST_ARROW_DAMAGE_MULTIPLIER = 0.85;
export const KINGDOM_WAR_MAX_FORMATION_GROUPS = 8;
export const KINGDOM_WAR_MIN_PLAYERS_FOR_ALLIANCE = 3;

export const KINGDOM_WAR_KINGDOM_IDS = ['merchant', 'iron', 'forest', 'guardian', 'swarm'] as const;
export type KingdomWarKingdomId = (typeof KINGDOM_WAR_KINGDOM_IDS)[number];

export interface KingdomWarKingdomSpec {
  readonly id: KingdomWarKingdomId;
  readonly name: string;
  readonly emoji: string;
  readonly bonusSummary: string;
  readonly gatherBonusPct: number;
  readonly woodBonusPct: number;
  readonly infantryHpBonusPct: number;
  readonly archerRangeBonusPct: number;
  readonly lancerDamageBonusPct: number;
  readonly shieldbearerHpBonusPct: number;
  readonly armorBonusPct: number;
  readonly populationBonus: number;
  readonly unitTrainSpeedBonusPct: number;
  readonly unitCostDiscountPct: number;
}

export const KINGDOM_WAR_KINGDOM_SPECS: Record<KingdomWarKingdomId, KingdomWarKingdomSpec> = {
  merchant: {
    id: 'merchant',
    name: 'Tüccar',
    emoji: '🪙',
    bonusSummary: 'Kaynak toplama +%3',
    gatherBonusPct: 3,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 0,
    shieldbearerHpBonusPct: 0,
    armorBonusPct: 0,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
    unitCostDiscountPct: 0,
  },
  iron: {
    id: 'iron',
    name: 'Demir',
    emoji: '🛡️',
    bonusSummary: 'Piyade canı +%20',
    gatherBonusPct: 0,
    woodBonusPct: 0,
    infantryHpBonusPct: 20,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 0,
    shieldbearerHpBonusPct: 0,
    armorBonusPct: 0,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
    unitCostDiscountPct: 0,
  },
  forest: {
    id: 'forest',
    name: 'Orman',
    emoji: '🏹',
    bonusSummary: 'Okçu menzili +%15, odun +%12',
    gatherBonusPct: 0,
    woodBonusPct: 12,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 15,
    lancerDamageBonusPct: 0,
    shieldbearerHpBonusPct: 0,
    armorBonusPct: 0,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
    unitCostDiscountPct: 0,
  },
  guardian: {
    id: 'guardian',
    name: 'Muhafız',
    emoji: '⚔️',
    bonusSummary: 'Mızraklı +%20, kalkanlı +%12 can, -%4 zırh',
    gatherBonusPct: 0,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 20,
    shieldbearerHpBonusPct: 12,
    armorBonusPct: 4,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
    unitCostDiscountPct: 0,
  },
  swarm: {
    id: 'swarm',
    name: 'Kalabalık',
    emoji: '👥',
    bonusSummary: 'Nüfus +10, asker eğitimi %22 hızlı ve %14 ucuz',
    gatherBonusPct: 0,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 0,
    shieldbearerHpBonusPct: 0,
    armorBonusPct: 0,
    populationBonus: 10,
    unitTrainSpeedBonusPct: 22,
    unitCostDiscountPct: 14,
  },
};

export const KINGDOM_WAR_PUBLIC_MATCH_MODES = ['normal', 'long', 'epic'] as const;
export const KINGDOM_WAR_MATCH_MODES = ['dev2m', 'normal', 'long', 'epic'] as const;
export type KingdomWarMatchMode = (typeof KINGDOM_WAR_MATCH_MODES)[number];

export interface KingdomWarMatchModeSpec {
  readonly id: KingdomWarMatchMode;
  readonly label: string;
  readonly prepDurationSeconds: number;
  readonly formationDurationSeconds: number;
  readonly basePopulation: number;
  readonly resourceNodeMultiplier: number;
  readonly maxTechPicks: number;
  readonly devOnly?: boolean;
}

export const KINGDOM_WAR_MATCH_MODE_SPECS: Record<KingdomWarMatchMode, KingdomWarMatchModeSpec> = {
  normal: {
    id: 'normal',
    label: 'Normal (10 dk · 65 nüfus)',
    prepDurationSeconds: 600,
    formationDurationSeconds: 120,
    basePopulation: 65,
    resourceNodeMultiplier: 1.8,
    maxTechPicks: 4,
  },
  long: {
    id: 'long',
    label: 'Uzun (20 dk · 80 nüfus)',
    prepDurationSeconds: 1200,
    formationDurationSeconds: 180,
    basePopulation: 80,
    resourceNodeMultiplier: 3.4,
    maxTechPicks: 6,
  },
  epic: {
    id: 'epic',
    label: 'Destansı (30 dk · 100 nüfus)',
    prepDurationSeconds: 1800,
    formationDurationSeconds: 180,
    basePopulation: 100,
    resourceNodeMultiplier: 5.0,
    maxTechPicks: 7,
  },
  dev2m: {
    id: 'dev2m',
    label: '🧪 Test (2 dk · 50 nüfus · Local)',
    prepDurationSeconds: 120,
    formationDurationSeconds: 60,
    basePopulation: 50,
    resourceNodeMultiplier: 1.0,
    maxTechPicks: 3,
    devOnly: true,
  },
};

/**
 * Bir ittifakta yer alabilecek en fazla oyuncu sayısı:
 * - 2 oyuncuda ittifak kapalı (1)
 * - 3 oyuncuda 2 (2v1 mümkün, 3'lü ittifak kapalı)
 * - 4+ oyuncuda en fazla oyuncu sayısının yarısı (4 oyuncuda 2 → 2v2, 3v1 kapalı)
 */
export function getKingdomWarMaxAllianceSize(playerCount: number): number {
  if (playerCount < KINGDOM_WAR_MIN_PLAYERS_FOR_ALLIANCE) return 1;
  if (playerCount === 3) return 2;
  return Math.max(2, Math.floor(playerCount / 2));
}
export const KINGDOM_WAR_INITIAL_WOOD = 300;
export const KINGDOM_WAR_INITIAL_GOLD = 200;
export const KINGDOM_WAR_INITIAL_FOOD = 300;
export const KINGDOM_WAR_INITIAL_VILLAGERS = 5;

/** Kişi başı dakikalık üretim hızları */
export const KINGDOM_WAR_RATES_PER_MIN = {
  wood: 30,
  gold: 24,
  food: 36,
} as const;

export const KINGDOM_WAR_VILLAGER_COST_FOOD = 50;
export const KINGDOM_WAR_VILLAGER_TRAIN_MS = 10_000;
export const KINGDOM_WAR_MAX_TRAIN_QUEUE = 5;
export const KINGDOM_WAR_MAX_BARRACKS_QUEUE = 5;

/** Başlangıç baz nüfus sınırı (Normal 10 dk Sv.1): seviye ve krallık bonusları buna eklenir */
export const KINGDOM_WAR_MAX_POPULATION = 65;

export const KINGDOM_WAR_TOWN_HALL_MAX_LEVEL = 4;
export type KingdomWarTownHallLevel = 1 | 2 | 3 | 4;

export const KINGDOM_WAR_BARRACKS_MAX_LEVEL = 3;
export type KingdomWarBarracksLevel = 1 | 2 | 3;

export interface KingdomWarBarracksLevelSpec {
  readonly level: KingdomWarBarracksLevel;
  readonly requiredTownHall: KingdomWarTownHallLevel;
  /** Asker üretim hızlandırma bonusu (%) */
  readonly trainSpeedBonusPct: number;
  readonly upgradeWoodCost: number;
  readonly upgradeGoldCost: number;
  readonly upgradeMs: number;
  readonly unlocksSummary: string;
}

export const KINGDOM_WAR_BARRACKS_LEVELS: Record<
  KingdomWarBarracksLevel,
  KingdomWarBarracksLevelSpec
> = {
  1: {
    level: 1,
    requiredTownHall: 1,
    trainSpeedBonusPct: 0,
    upgradeWoodCost: 0,
    upgradeGoldCost: 0,
    upgradeMs: 0,
    unlocksSummary: 'Piyade, Okçu, Mızraklı',
  },
  2: {
    level: 2,
    requiredTownHall: 2,
    trainSpeedBonusPct: 15,
    upgradeWoodCost: 180,
    upgradeGoldCost: 120,
    upgradeMs: 16_000,
    unlocksSummary: 'Asker eğitimi +%15 hızlı · Kalkanlı açılır',
  },
  3: {
    level: 3,
    requiredTownHall: 3,
    trainSpeedBonusPct: 30,
    upgradeWoodCost: 280,
    upgradeGoldCost: 220,
    upgradeMs: 24_000,
    unlocksSummary: 'Asker eğitimi +%30 hızlı · Keşiş ve Elit birimler açılır',
  },
};

export interface KingdomWarTownHallLevelSpec {
  readonly level: KingdomWarTownHallLevel;
  /** Maç modunun baz nüfus sınırına eklenen seviye nüfus bonusu */
  readonly populationBonus: number;
  /** Hızlı mod (baz 50) için referans nüfus sınırı */
  readonly maxPopulation: number;
  readonly gatherBonusPct: number;
  /** Köylü ve asker üretim süresi hızlandırma yüzdesi (her seviye +%15) */
  readonly trainSpeedBonusPct: number;
  readonly upgradeWoodCost: number;
  readonly upgradeGoldCost: number;
  readonly upgradeMs: number;
  readonly unlocksSummary: string;
}

export const KINGDOM_WAR_TOWN_HALL_LEVELS: Record<
  KingdomWarTownHallLevel,
  KingdomWarTownHallLevelSpec
> = {
  1: {
    level: 1,
    populationBonus: 0,
    maxPopulation: 50,
    gatherBonusPct: 0,
    trainSpeedBonusPct: 0,
    upgradeWoodCost: 0,
    upgradeGoldCost: 0,
    upgradeMs: 0,
    unlocksSummary: 'Temel birimler, Çiftlik/Depo Sv.1, Toplama I',
  },
  2: {
    level: 2,
    populationBonus: 10,
    maxPopulation: 60,
    gatherBonusPct: 10,
    trainSpeedBonusPct: 15,
    upgradeWoodCost: 200,
    upgradeGoldCost: 150,
    upgradeMs: 20_000,
    unlocksSummary: 'Üretim %15 hızlı, Kalkanlı, Demirci Sv.1, Çiftlik/Depo Sv.2',
  },
  3: {
    level: 3,
    populationBonus: 20,
    maxPopulation: 70,
    gatherBonusPct: 20,
    trainSpeedBonusPct: 30,
    upgradeWoodCost: 350,
    upgradeGoldCost: 300,
    upgradeMs: 30_000,
    unlocksSummary: 'Üretim %30 hızlı, Elit Birimler, Keşiş, Demirci Sv.2, Çiftlik/Depo Sv.3',
  },
  4: {
    level: 4,
    populationBonus: 30,
    maxPopulation: 80,
    gatherBonusPct: 30,
    trainSpeedBonusPct: 45,
    upgradeWoodCost: 550,
    upgradeGoldCost: 450,
    upgradeMs: 40_000,
    unlocksSummary: 'Üretim %45 hızlı, Maks. Nüfus +30 ve +%30 kaynak toplama',
  },
};

export const KINGDOM_WAR_EXPANSION_ZONE_IDS = [
  'north_forest',
  'east_mine',
  'south_pasture',
] as const;
export type KingdomWarExpansionZoneId = (typeof KINGDOM_WAR_EXPANSION_ZONE_IDS)[number];
export type KingdomWarResourceZoneId = 'core' | KingdomWarExpansionZoneId;

export interface KingdomWarExpansionZoneSpec {
  readonly id: KingdomWarExpansionZoneId;
  readonly name: string;
  readonly resourceKind: KingdomWarResourceKind;
  readonly woodCost: number;
  readonly goldCost: number;
  readonly foodCost: number;
  readonly nodeCount: number;
  readonly baseNodeAmount: number;
  readonly gatherBonusPct: number;
  readonly passivePerMin: number;
  readonly markerX: number;
  readonly markerY: number;
  readonly description: string;
}

export const KINGDOM_WAR_EXPANSION_ZONES: Record<
  KingdomWarExpansionZoneId,
  KingdomWarExpansionZoneSpec
> = {
  north_forest: {
    id: 'north_forest',
    name: 'Kuzey Ormanı',
    resourceKind: 'wood',
    woodCost: 0,
    goldCost: 120,
    foodCost: 80,
    nodeCount: 4,
    baseNodeAmount: 320,
    gatherBonusPct: 25,
    passivePerMin: 18,
    markerX: 1140,
    markerY: 250,
    description: '4 zengin çam ağacı · +%25 odun toplama · +18/dk pasif odun',
  },
  east_mine: {
    id: 'east_mine',
    name: 'Doğu Madeni',
    resourceKind: 'gold',
    woodCost: 160,
    goldCost: 0,
    foodCost: 100,
    nodeCount: 3,
    baseNodeAmount: 340,
    gatherBonusPct: 25,
    passivePerMin: 15,
    markerX: 1965,
    markerY: 810,
    description: '3 zengin altın damarı · +%25 altın toplama · +15/dk pasif altın',
  },
  south_pasture: {
    id: 'south_pasture',
    name: 'Güney Ovası',
    resourceKind: 'food',
    woodCost: 140,
    goldCost: 100,
    foodCost: 0,
    nodeCount: 4,
    baseNodeAmount: 340,
    gatherBonusPct: 25,
    passivePerMin: 20,
    markerX: 1560,
    markerY: 1265,
    description: '4 verimli sürü alanı · +%25 yiyecek toplama · +20/dk pasif yiyecek',
  },
};

export const KINGDOM_WAR_ECONOMY_BUILDING_KINDS = ['farm', 'warehouse'] as const;
export type KingdomWarEconomyBuildingKind = (typeof KINGDOM_WAR_ECONOMY_BUILDING_KINDS)[number];
export const KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL = 3;

export interface KingdomWarEconomyBuildingLevelSpec {
  readonly level: 1 | 2 | 3;
  readonly requiredTownHall: KingdomWarTownHallLevel;
  readonly woodCost: number;
  readonly goldCost: number;
  readonly buildMs: number;
  /** Çiftlik: pasif yiyecek/dk */
  readonly passiveFoodPerMin: number;
  /** Çiftlik: ek nüfus kapasitesi */
  readonly populationBonus: number;
  /** Depo: tüm kaynak toplama bonusu (%) */
  readonly gatherBonusPct: number;
  /** Depo: kaynak düğümü ömrü koruma yüzdesi (tükenmeyi yavaşlatır) */
  readonly conservationPct: number;
  readonly summary: string;
}

export const KINGDOM_WAR_ECONOMY_BUILDING_SPECS: Record<
  KingdomWarEconomyBuildingKind,
  {
    readonly id: KingdomWarEconomyBuildingKind;
    readonly name: string;
    readonly emoji: string;
    readonly levels: Record<1 | 2 | 3, KingdomWarEconomyBuildingLevelSpec>;
  }
> = {
  farm: {
    id: 'farm',
    name: 'Çiftlik',
    emoji: '🌾',
    levels: {
      1: {
        level: 1,
        requiredTownHall: 1,
        woodCost: 130,
        goldCost: 60,
        buildMs: 12_000,
        passiveFoodPerMin: 45,
        populationBonus: 5,
        gatherBonusPct: 0,
        conservationPct: 0,
        summary: '+45 yiyecek/dk · +5 nüfus',
      },
      2: {
        level: 2,
        requiredTownHall: 2,
        woodCost: 210,
        goldCost: 110,
        buildMs: 16_000,
        passiveFoodPerMin: 95,
        populationBonus: 10,
        gatherBonusPct: 0,
        conservationPct: 0,
        summary: '+95 yiyecek/dk · +10 nüfus',
      },
      3: {
        level: 3,
        requiredTownHall: 3,
        woodCost: 310,
        goldCost: 170,
        buildMs: 20_000,
        passiveFoodPerMin: 150,
        populationBonus: 15,
        gatherBonusPct: 0,
        conservationPct: 0,
        summary: '+150 yiyecek/dk · +15 nüfus',
      },
    },
  },
  warehouse: {
    id: 'warehouse',
    name: 'Depo',
    emoji: '📦',
    levels: {
      1: {
        level: 1,
        requiredTownHall: 1,
        woodCost: 140,
        goldCost: 75,
        buildMs: 12_000,
        passiveFoodPerMin: 0,
        populationBonus: 0,
        gatherBonusPct: 12,
        conservationPct: 10,
        summary: 'Toplama +%12 · Kaynak ömrü +%10',
      },
      2: {
        level: 2,
        requiredTownHall: 2,
        woodCost: 220,
        goldCost: 130,
        buildMs: 16_000,
        passiveFoodPerMin: 0,
        populationBonus: 0,
        gatherBonusPct: 24,
        conservationPct: 20,
        summary: 'Toplama +%24 · Kaynak ömrü +%20',
      },
      3: {
        level: 3,
        requiredTownHall: 3,
        woodCost: 320,
        goldCost: 200,
        buildMs: 20_000,
        passiveFoodPerMin: 0,
        populationBonus: 0,
        gatherBonusPct: 36,
        conservationPct: 30,
        summary: 'Toplama +%36 · Kaynak ömrü +%30',
      },
    },
  },
};

export const KINGDOM_WAR_TECH_BRANCHES = ['attack', 'armor', 'range', 'gather'] as const;
export type KingdomWarTechBranch = (typeof KINGDOM_WAR_TECH_BRANCHES)[number];

export const KINGDOM_WAR_TECH_IDS = [
  'attack_1',
  'attack_2',
  'armor_1',
  'armor_2',
  'range_1',
  'range_2',
  'gather_1',
  'gather_2',
] as const;
export type KingdomWarTechId = (typeof KINGDOM_WAR_TECH_IDS)[number];

export interface KingdomWarTechSpec {
  readonly id: KingdomWarTechId;
  readonly branch: KingdomWarTechBranch;
  readonly tier: 1 | 2;
  readonly name: string;
  readonly description: string;
  readonly requiredTownHall: KingdomWarTownHallLevel;
  readonly prerequisite: KingdomWarTechId | null;
  readonly woodCost: number;
  readonly goldCost: number;
  readonly foodCost: number;
  readonly researchMs: number;
  /** Tüm birim hasarı artışı (%) — kümülatif */
  readonly attackBonusPct: number;
  /** Alınan hasar azaltması (%) — kümülatif */
  readonly armorReductionPct: number;
  /** Okçu & mızrak menzil artışı (%) — kümülatif */
  readonly rangeBonusPct: number;
  /** Kaynak toplama artışı (%) — kümülatif */
  readonly gatherBonusPct: number;
  /** Kaynak tükenmesini yavaşlatma (%) — kümülatif */
  readonly conservationPct: number;
}

export const KINGDOM_WAR_TECH_SPECS: Record<KingdomWarTechId, KingdomWarTechSpec> = {
  attack_1: {
    id: 'attack_1',
    branch: 'attack',
    tier: 1,
    name: 'Çelik Kılıçlar I',
    description: 'Tüm askerlerin saldırı hasarı +%12',
    requiredTownHall: 2,
    prerequisite: null,
    woodCost: 140,
    goldCost: 130,
    foodCost: 0,
    researchMs: 15_000,
    attackBonusPct: 12,
    armorReductionPct: 0,
    rangeBonusPct: 0,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  attack_2: {
    id: 'attack_2',
    branch: 'attack',
    tier: 2,
    name: 'Usta Dövme Silahlar II',
    description: 'Tüm askerlerin saldırı hasarı ek +%13 (toplam +%25)',
    requiredTownHall: 3,
    prerequisite: 'attack_1',
    woodCost: 220,
    goldCost: 240,
    foodCost: 0,
    researchMs: 22_000,
    attackBonusPct: 13,
    armorReductionPct: 0,
    rangeBonusPct: 0,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  armor_1: {
    id: 'armor_1',
    branch: 'armor',
    tier: 1,
    name: 'Demir Plaka I',
    description: 'Askerlerin aldığı hasar -%10 azalır',
    requiredTownHall: 2,
    prerequisite: null,
    woodCost: 120,
    goldCost: 140,
    foodCost: 60,
    researchMs: 15_000,
    attackBonusPct: 0,
    armorReductionPct: 10,
    rangeBonusPct: 0,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  armor_2: {
    id: 'armor_2',
    branch: 'armor',
    tier: 2,
    name: 'Kraliyet Zırhı II',
    description: 'Askerlerin aldığı hasar ek -%10 azalır (toplam -%20)',
    requiredTownHall: 3,
    prerequisite: 'armor_1',
    woodCost: 200,
    goldCost: 250,
    foodCost: 100,
    researchMs: 22_000,
    attackBonusPct: 0,
    armorReductionPct: 10,
    rangeBonusPct: 0,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  range_1: {
    id: 'range_1',
    branch: 'range',
    tier: 1,
    name: 'Gergin Yaylar I',
    description: 'Okçu ve mızraklı saldırı menzili +%12',
    requiredTownHall: 2,
    prerequisite: null,
    woodCost: 170,
    goldCost: 110,
    foodCost: 0,
    researchMs: 15_000,
    attackBonusPct: 0,
    armorReductionPct: 0,
    rangeBonusPct: 12,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  range_2: {
    id: 'range_2',
    branch: 'range',
    tier: 2,
    name: 'Uzun Yay Ustalığı II',
    description: 'Okçu ve mızraklı saldırı menzili ek +%13 (toplam +%25)',
    requiredTownHall: 3,
    prerequisite: 'range_1',
    woodCost: 260,
    goldCost: 210,
    foodCost: 0,
    researchMs: 22_000,
    attackBonusPct: 0,
    armorReductionPct: 0,
    rangeBonusPct: 13,
    gatherBonusPct: 0,
    conservationPct: 0,
  },
  gather_1: {
    id: 'gather_1',
    branch: 'gather',
    tier: 1,
    name: 'Keskin Aletler I',
    description: 'Tüm kaynak toplama +%15',
    requiredTownHall: 1,
    prerequisite: null,
    woodCost: 110,
    goldCost: 90,
    foodCost: 0,
    researchMs: 12_000,
    attackBonusPct: 0,
    armorReductionPct: 0,
    rangeBonusPct: 0,
    gatherBonusPct: 15,
    conservationPct: 0,
  },
  gather_2: {
    id: 'gather_2',
    branch: 'gather',
    tier: 2,
    name: 'Usta Ekipman II',
    description: 'Toplama ek +%15 (toplam +%30) · Kaynak ömrü +%20',
    requiredTownHall: 2,
    prerequisite: 'gather_1',
    woodCost: 190,
    goldCost: 170,
    foodCost: 0,
    researchMs: 18_000,
    attackBonusPct: 0,
    armorReductionPct: 0,
    rangeBonusPct: 0,
    gatherBonusPct: 15,
    conservationPct: 20,
  },
};

export const KINGDOM_WAR_UNIT_TYPES = [
  'infantry',
  'archer',
  'lancer',
  'shieldbearer',
  'monk',
] as const;
export type KingdomWarUnitType = (typeof KINGDOM_WAR_UNIT_TYPES)[number];

export const KINGDOM_WAR_ELITE_ELIGIBLE_TYPES = ['infantry', 'archer', 'lancer'] as const;
export const KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL: KingdomWarTownHallLevel = 3;
export const KINGDOM_WAR_ELITE_REQUIRED_BARRACKS: KingdomWarBarracksLevel = 3;
export const KINGDOM_WAR_ELITE_COST_MULTIPLIER = 1.45;
export const KINGDOM_WAR_ELITE_HP_MULTIPLIER = 1.35;
export const KINGDOM_WAR_ELITE_DAMAGE_MULTIPLIER = 1.3;
export const KINGDOM_WAR_ELITE_TRAIN_MS_MULTIPLIER = 1.2;
export const KINGDOM_WAR_SHIELDBEARER_ARROW_MULTIPLIER = 0.45;

export const KINGDOM_WAR_SCOUT_COST_GOLD = 75;
export const KINGDOM_WAR_SCOUT_COOLDOWN_MS = 25_000;

export interface KingdomWarUnitSpec {
  readonly id: KingdomWarUnitType;
  readonly name: string;
  readonly roleSummary: string;
  readonly requiredTownHall: KingdomWarTownHallLevel;
  readonly requiredBarracks: KingdomWarBarracksLevel;
  readonly supportsElite: boolean;
  readonly food: number;
  readonly wood: number;
  readonly gold: number;
  readonly trainMs: number;
  readonly scoreValue: number;
  /** Savaş istatistikleri */
  readonly maxHp: number;
  readonly attackDamage: number;
  readonly attackCooldownMs: number;
  readonly attackRangePx: number;
  readonly moveSpeedPxPerSec: number;
  readonly isRanged: boolean;
  readonly isHealer: boolean;
  readonly healAmount: number;
}

export const KINGDOM_WAR_UNIT_SPECS: Record<KingdomWarUnitType, KingdomWarUnitSpec> = {
  infantry: {
    id: 'infantry',
    name: 'Piyade',
    roleSummary: 'Okçulara karşı ×1.5 güçlü yakın dövüşçü',
    requiredTownHall: 1,
    requiredBarracks: 1,
    supportsElite: true,
    food: 60,
    wood: 10,
    gold: 20,
    trainMs: 17_500,
    scoreValue: 90,
    maxHp: 360,
    attackDamage: 6,
    attackCooldownMs: 1_500,
    attackRangePx: 42,
    moveSpeedPxPerSec: 94,
    isRanged: false,
    isHealer: false,
    healAmount: 0,
  },
  archer: {
    id: 'archer',
    name: 'Okçu',
    roleSummary: 'Mızraklılara karşı ×1.5 güçlü menzilli birlik',
    requiredTownHall: 1,
    requiredBarracks: 1,
    supportsElite: true,
    food: 45,
    wood: 25,
    gold: 0,
    trainMs: 16_000,
    scoreValue: 85,
    maxHp: 195,
    attackDamage: 10,
    attackCooldownMs: 2_000,
    attackRangePx: 410,
    moveSpeedPxPerSec: 86,
    isRanged: true,
    isHealer: false,
    healAmount: 0,
  },
  lancer: {
    id: 'lancer',
    name: 'Mızraklı',
    roleSummary: 'Piyadelere karşı ×1.5 güçlü uzun mızrakçı',
    requiredTownHall: 1,
    requiredBarracks: 1,
    supportsElite: true,
    food: 55,
    wood: 20,
    gold: 0,
    trainMs: 17_500,
    scoreValue: 80,
    maxHp: 330,
    attackDamage: 6,
    attackCooldownMs: 1_400,
    attackRangePx: 96,
    moveSpeedPxPerSec: 98,
    isRanged: false,
    isHealer: false,
    healAmount: 0,
  },
  shieldbearer: {
    id: 'shieldbearer',
    name: 'Kalkanlı',
    roleSummary: 'Oklara %55 dayanıklı ağır ön cephe tankı',
    requiredTownHall: 2,
    requiredBarracks: 2,
    supportsElite: false,
    food: 70,
    wood: 20,
    gold: 35,
    trainMs: 19_000,
    scoreValue: 115,
    maxHp: 495,
    attackDamage: 5,
    attackCooldownMs: 1_800,
    attackRangePx: 44,
    moveSpeedPxPerSec: 82,
    isRanged: false,
    isHealer: false,
    healAmount: 0,
  },
  monk: {
    id: 'monk',
    name: 'Keşiş',
    roleSummary: 'Yaralı dost askerleri iyileştiren destek birimi',
    requiredTownHall: 3,
    requiredBarracks: 3,
    supportsElite: false,
    food: 55,
    wood: 0,
    gold: 65,
    trainMs: 22_000,
    scoreValue: 120,
    maxHp: 255,
    attackDamage: 0,
    attackCooldownMs: 2_300,
    attackRangePx: 220,
    moveSpeedPxPerSec: 88,
    isRanged: false,
    isHealer: true,
    healAmount: 19,
  },
};

export function getKingdomWarUnitCost(
  unitType: KingdomWarUnitType,
  isElite = false,
  kingdomId?: KingdomWarKingdomId,
): { food: number; wood: number; gold: number } {
  const spec = KINGDOM_WAR_UNIT_SPECS[unitType];
  const discountPct = kingdomId ? KINGDOM_WAR_KINGDOM_SPECS[kingdomId].unitCostDiscountPct : 0;
  const discountFactor = (100 - discountPct) / 100;
  const eliteFactor = isElite && spec.supportsElite ? KINGDOM_WAR_ELITE_COST_MULTIPLIER : 1;
  const scale = (v: number) => {
    if (v <= 0) return 0;
    if (eliteFactor === 1 && discountPct === 0) return v;
    if (discountPct > 0) {
      return Math.max(1, Math.round(v * eliteFactor * discountFactor));
    }
    return Math.max(5, Math.round((v * eliteFactor) / 5) * 5);
  };
  return {
    food: scale(spec.food),
    wood: scale(spec.wood),
    gold: scale(spec.gold),
  };
}

/**
 * Taş-kağıt-makas ve kalkan savaş çarpanı:
 * - Mızraklı > Piyade > Okçu > Mızraklı (×1.5 hasar)
 * - Okçu → Kalkanlı: ×0.45 (oklara %55 dayanıklı)
 * - Mızraklı → Kalkanlı: ×1.25 (zırh delici)
 */
export function getKingdomWarDamageMultiplier(
  attacker: KingdomWarUnitType,
  defender: KingdomWarUnitType,
): number {
  if (
    (attacker === 'lancer' && defender === 'infantry') ||
    (attacker === 'infantry' && defender === 'archer') ||
    (attacker === 'archer' && defender === 'lancer')
  ) {
    return KINGDOM_WAR_COUNTER_MULTIPLIER;
  }
  if (attacker === 'archer' && defender === 'shieldbearer') {
    return KINGDOM_WAR_SHIELDBEARER_ARROW_MULTIPLIER;
  }
  if (attacker === 'lancer' && defender === 'shieldbearer') {
    return 1.25;
  }
  return 1;
}

/** Hazırlık haritası dünya boyutları (36x24 karo, 64px karo — ferah, üst üste binmeyen yerleşim) */
export const KINGDOM_WAR_TILE_SIZE = 64;
export const KINGDOM_WAR_MAP_COLS = 36;
export const KINGDOM_WAR_MAP_ROWS = 24;
export const KINGDOM_WAR_MAP_WIDTH = KINGDOM_WAR_MAP_COLS * KINGDOM_WAR_TILE_SIZE;
export const KINGDOM_WAR_MAP_HEIGHT = KINGDOM_WAR_MAP_ROWS * KINGDOM_WAR_TILE_SIZE;

/** Ortak arena dünya boyutları (54x38 karo = 3456x2432 px, önceki arenanın 3.1 katı — göller, tepeler, ormanlar ve geniş savaş koridorları) */
export const KINGDOM_WAR_ARENA_COLS = 54;
export const KINGDOM_WAR_ARENA_ROWS = 38;
export const KINGDOM_WAR_ARENA_WIDTH = KINGDOM_WAR_ARENA_COLS * KINGDOM_WAR_TILE_SIZE;
export const KINGDOM_WAR_ARENA_HEIGHT = KINGDOM_WAR_ARENA_ROWS * KINGDOM_WAR_TILE_SIZE;

export const KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS = {
  minX: 320,
  maxX: 3136,
  minY: 320,
  maxY: 2112,
} as const;

export const KINGDOM_WAR_FACTION_COLORS = ['blue', 'red', 'yellow', 'purple'] as const;
export type KingdomWarFactionColor = (typeof KINGDOM_WAR_FACTION_COLORS)[number];

export const KINGDOM_WAR_VILLAGER_TASKS = ['idle', 'wood', 'gold', 'food'] as const;
export type KingdomWarVillagerTask = (typeof KINGDOM_WAR_VILLAGER_TASKS)[number];

export const KINGDOM_WAR_FORMATION_PRESETS = ['balanced', 'defense', 'offense'] as const;
export type KingdomWarFormationPreset = (typeof KINGDOM_WAR_FORMATION_PRESETS)[number];

export const KINGDOM_WAR_FACING_DIRS = ['east', 'west', 'north', 'south'] as const;
export type KingdomWarFacingDir = (typeof KINGDOM_WAR_FACING_DIRS)[number];

export interface KingdomWarArenaTerrainRect {
  readonly id: string;
  readonly kind: 'hill' | 'forest' | 'lake';
  readonly label: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * Ortak arenada taktiksel arazi bölgeleri (tüm 2/3/4 oyunculu yerleşim bölgelerinin dışında, tamamen simetrik):
 * - Okçu Tepeleri: Okçulara +%25 menzil ve +%20 hasar avantajı verir.
 * - Yavaşlatan Ormanlar: Hareket hızını %35 azaltır (×0.65), ok hasarını %15 hafifletir.
 * - Savaş Gölleri: Geçilemez su engeli — ordular merkez geçitten veya kanatlardan gölün etrafından dolanmak zorundadır.
 */
export const KINGDOM_WAR_ARENA_HILLS: readonly KingdomWarArenaTerrainRect[] = [
  {
    id: 'hill_nw',
    kind: 'hill',
    label: 'Kuzeybatı Tepesi (+Menzil/+Hasar)',
    minX: 1088,
    maxX: 1280,
    minY: 576,
    maxY: 768,
  },
  {
    id: 'hill_ne',
    kind: 'hill',
    label: 'Kuzeydoğu Tepesi (+Menzil/+Hasar)',
    minX: 2176,
    maxX: 2368,
    minY: 576,
    maxY: 768,
  },
  {
    id: 'hill_sw',
    kind: 'hill',
    label: 'Güneybatı Tepesi (+Menzil/+Hasar)',
    minX: 1088,
    maxX: 1280,
    minY: 1472,
    maxY: 1664,
  },
  {
    id: 'hill_se',
    kind: 'hill',
    label: 'Güneydoğu Tepesi (+Menzil/+Hasar)',
    minX: 2176,
    maxX: 2368,
    minY: 1472,
    maxY: 1664,
  },
];

export const KINGDOM_WAR_ARENA_FORESTS: readonly KingdomWarArenaTerrainRect[] = [
  {
    id: 'forest_west',
    kind: 'forest',
    label: 'Batı Ormanı (Yavaşlatır)',
    minX: 1088,
    maxX: 1280,
    minY: 1024,
    maxY: 1280,
  },
  {
    id: 'forest_east',
    kind: 'forest',
    label: 'Doğu Ormanı (Yavaşlatır)',
    minX: 2176,
    maxX: 2368,
    minY: 1024,
    maxY: 1280,
  },
  {
    id: 'forest_north',
    kind: 'forest',
    label: 'Kuzey Ormanı (Yavaşlatır)',
    minX: 1600,
    maxX: 1856,
    minY: 352,
    maxY: 480,
  },
];

export const KINGDOM_WAR_ARENA_LAKES: readonly KingdomWarArenaTerrainRect[] = [
  {
    id: 'lake_north',
    kind: 'lake',
    label: 'Kuzey Gölü (Dolan)',
    minX: 1568,
    maxX: 1888,
    minY: 576,
    maxY: 832,
  },
  {
    id: 'lake_south',
    kind: 'lake',
    label: 'Güney Gölü (Dolan)',
    minX: 1568,
    maxX: 1888,
    minY: 1472,
    maxY: 1728,
  },
];

export function isPointOnArenaHill(x: number, y: number): boolean {
  for (const h of KINGDOM_WAR_ARENA_HILLS) {
    if (x >= h.minX && x <= h.maxX && y >= h.minY && y <= h.maxY) return true;
  }
  return false;
}

export function isPointInArenaForest(x: number, y: number): boolean {
  for (const f of KINGDOM_WAR_ARENA_FORESTS) {
    if (x >= f.minX && x <= f.maxX && y >= f.minY && y <= f.maxY) return true;
  }
  return false;
}

export function isPointInArenaLake(x: number, y: number, pad = 0): boolean {
  for (const lake of KINGDOM_WAR_ARENA_LAKES) {
    const cx = (lake.minX + lake.maxX) / 2;
    const cy = (lake.minY + lake.maxY) / 2;
    const rx = (lake.maxX - lake.minX) / 2 + pad;
    const ry = (lake.maxY - lake.minY) / 2 + pad;
    const nx = (x - cx) / Math.max(1, rx);
    const ny = (y - cy) / Math.max(1, ry);
    if (nx * nx + ny * ny <= 1) {
      return true;
    }
  }
  return false;
}

export function pushPointOutOfArenaLakes(
  x: number,
  y: number,
  pad = 16,
): { x: number; y: number; hitLake: KingdomWarArenaTerrainRect | null } {
  for (const lake of KINGDOM_WAR_ARENA_LAKES) {
    const cx = (lake.minX + lake.maxX) / 2;
    const cy = (lake.minY + lake.maxY) / 2;
    const rx = (lake.maxX - lake.minX) / 2 + pad;
    const ry = (lake.maxY - lake.minY) / 2 + pad;
    const nx = (x - cx) / Math.max(1, rx);
    const ny = (y - cy) / Math.max(1, ry);
    const dSq = nx * nx + ny * ny;
    if (dSq < 1) {
      const len = Math.sqrt(dSq);
      const ux = len > 0.001 ? nx / len : 0;
      const uy = len > 0.001 ? ny / len : -1;
      return {
        x: cx + ux * (rx + 2),
        y: cy + uy * (ry + 2),
        hitLake: lake,
      };
    }
  }
  return { x, y, hitLake: null };
}

export function facingDirToRad(dir: KingdomWarFacingDir): number {
  if (dir === 'east') return 0;
  if (dir === 'west') return Math.PI;
  if (dir === 'north') return -Math.PI / 2;
  return Math.PI / 2;
}

/**
 * Cephe yönüne göre yandan (+%25) ve arkadan (+%50) vuruş hasar çarpanını hesaplar.
 * Ön koni: <= 60° (×1.0), Yan: 60°..125° (×1.25), Arka: > 125° (×1.50).
 */
export function computeDirectionalDamageMultiplier(
  defenderFacingRad: number,
  defenderX: number,
  defenderY: number,
  attackerX: number,
  attackerY: number,
): { multiplier: number; zone: 'front' | 'flank' | 'rear' } {
  const incomingAngle = Math.atan2(attackerY - defenderY, attackerX - defenderX);
  let diff = Math.abs(incomingAngle - defenderFacingRad) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  if (diff > (125 * Math.PI) / 180) {
    return { multiplier: KINGDOM_WAR_REAR_DAMAGE_MULTIPLIER, zone: 'rear' };
  }
  if (diff > (60 * Math.PI) / 180) {
    return { multiplier: KINGDOM_WAR_FLANK_DAMAGE_MULTIPLIER, zone: 'flank' };
  }
  return { multiplier: 1, zone: 'front' };
}

export const KINGDOM_WAR_BATTLE_ORDERS = ['attack', 'defend', 'retreat'] as const;
export type KingdomWarBattleOrder = (typeof KINGDOM_WAR_BATTLE_ORDERS)[number];

export const KINGDOM_WAR_COMMAND_SCOPES = [
  'all',
  'infantry',
  'archer',
  'lancer',
  'shieldbearer',
  'monk',
] as const;
export type KingdomWarCommandScope = (typeof KINGDOM_WAR_COMMAND_SCOPES)[number];

export type KingdomWarResourceKind = 'wood' | 'gold' | 'food';

export type KingdomWarVillagerActivity = 'idle' | 'moving_to_node' | 'working' | 'returning';

export type KingdomWarSoldierActivity = 'moving' | 'idle';

export type KingdomWarBattleUnitActivity = 'idle' | 'moving' | 'attacking';

export type KingdomWarPhase = 'PREPARATION' | 'FORMATION' | 'BATTLE' | 'GAME_OVER';

export type KingdomWarArenaZoneSlot = 'west' | 'east' | 'nw' | 'ne' | 'sw' | 'se' | 'south';

export const kingdomWarSettingsSchema = z.object({
  matchMode: z.enum(KINGDOM_WAR_MATCH_MODES).default('normal'),
  prepDurationSeconds: z.number().int().min(60).max(1800).optional(),
});

export type KingdomWarSettings = z.infer<typeof kingdomWarSettingsSchema>;

export const DEFAULT_KINGDOM_WAR_SETTINGS: KingdomWarSettings = {
  matchMode: 'normal',
};

export function resolveKingdomWarMatchConfig(
  settings: KingdomWarSettings,
  options?: { allowDevModes?: boolean },
): {
  matchMode: KingdomWarMatchMode;
  prepDurationSeconds: number;
  formationDurationSeconds: number;
  basePopulation: number;
  resourceNodeMultiplier: number;
  maxTechPicks: number;
} {
  const allowDevModes = options?.allowDevModes ?? true;
  const requestedSpec =
    KINGDOM_WAR_MATCH_MODE_SPECS[settings.matchMode] ?? KINGDOM_WAR_MATCH_MODE_SPECS.normal;
  const modeSpec =
    requestedSpec.devOnly && !allowDevModes ? KINGDOM_WAR_MATCH_MODE_SPECS.normal : requestedSpec;
  return {
    matchMode: modeSpec.id,
    prepDurationSeconds: settings.prepDurationSeconds ?? modeSpec.prepDurationSeconds,
    formationDurationSeconds: modeSpec.formationDurationSeconds,
    basePopulation: modeSpec.basePopulation,
    resourceNodeMultiplier: modeSpec.resourceNodeMultiplier,
    maxTechPicks: modeSpec.maxTechPicks,
  };
}

export const kingdomWarActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ASSIGN_VILLAGER'),
    villagerId: z.string().trim().min(1).max(40),
    task: z.enum(['idle', 'wood', 'gold', 'food']),
    nodeId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal('ADJUST_TASK'),
    task: z.enum(['wood', 'gold', 'food']),
    delta: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({
    type: z.literal('TRAIN_VILLAGER'),
  }),
  z.object({
    type: z.literal('CANCEL_TRAIN'),
    itemId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal('TRAIN_UNIT'),
    unitType: z.enum(KINGDOM_WAR_UNIT_TYPES),
    isElite: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('CANCEL_UNIT_TRAIN'),
    itemId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal('SCOUT_PLAYER'),
    targetPlayerId: z.string().trim().min(1).max(64),
  }),
  z.object({
    type: z.literal('UPGRADE_TOWN_HALL'),
  }),
  z.object({
    type: z.literal('CANCEL_TOWN_HALL_UPGRADE'),
  }),
  z.object({
    type: z.literal('UPGRADE_BARRACKS'),
  }),
  z.object({
    type: z.literal('CANCEL_BARRACKS_UPGRADE'),
  }),
  z.object({
    type: z.literal('UNLOCK_RESOURCE_ZONE'),
    zoneId: z.enum(KINGDOM_WAR_EXPANSION_ZONE_IDS),
  }),
  z.object({
    type: z.literal('BUILD_ECONOMY_BUILDING'),
    kind: z.enum(KINGDOM_WAR_ECONOMY_BUILDING_KINDS),
  }),
  z.object({
    type: z.literal('CANCEL_ECONOMY_BUILDING'),
  }),
  z.object({
    type: z.literal('RESEARCH_TECH'),
    techId: z.enum(KINGDOM_WAR_TECH_IDS),
  }),
  z.object({
    type: z.literal('CANCEL_TECH_RESEARCH'),
  }),
  z.object({
    type: z.literal('PLACE_FORMATION_GROUP'),
    unitType: z.enum(KINGDOM_WAR_UNIT_TYPES),
    groupId: z.string().trim().min(1).max(40).optional(),
    x: z.number().finite(),
    y: z.number().finite(),
  }),
  z.object({
    type: z.literal('SPLIT_FORMATION_GROUP'),
    groupId: z.string().trim().min(1).max(40),
  }),
  z.object({
    type: z.literal('MERGE_FORMATION_GROUPS'),
    unitType: z.enum(KINGDOM_WAR_UNIT_TYPES),
  }),
  z.object({
    type: z.literal('SET_GROUP_FACING'),
    groupId: z.string().trim().min(1).max(40),
    facing: z.enum(KINGDOM_WAR_FACING_DIRS),
  }),
  z.object({
    type: z.literal('APPLY_FORMATION_PRESET'),
    preset: z.enum(['balanced', 'defense', 'offense']),
  }),
  z.object({
    type: z.literal('SET_FORMATION_READY'),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('SET_BATTLE_ORDER'),
    scope: z.enum(KINGDOM_WAR_COMMAND_SCOPES),
    groupId: z.string().trim().min(1).max(40).optional(),
    order: z.enum(['attack', 'defend', 'retreat']),
    targetPlayerId: z.string().trim().min(1).max(64).nullable().optional(),
    moveTarget: z
      .object({
        x: z.number().finite(),
        y: z.number().finite(),
      })
      .nullable()
      .optional(),
  }),
  z.object({
    type: z.literal('PROPOSE_ALLIANCE'),
    targetPlayerId: z.string().trim().min(1).max(64),
  }),
  z.object({
    type: z.literal('RESPOND_ALLIANCE'),
    fromPlayerId: z.string().trim().min(1).max(64),
    accept: z.boolean(),
  }),
  z.object({
    type: z.literal('BREAK_ALLIANCE'),
    targetPlayerId: z.string().trim().min(1).max(64),
  }),
]);

export type KingdomWarAction = z.infer<typeof kingdomWarActionSchema>;

export type KingdomWarBuildingKind =
  'town_hall' | 'barracks' | 'farm' | 'warehouse' | 'blacksmith' | 'watchtower';

export interface KingdomWarBuilding {
  id: string;
  kind: KingdomWarBuildingKind;
  name: string;
  x: number;
  y: number;
}

export interface KingdomWarResourceNode {
  id: string;
  kind: KingdomWarResourceKind;
  variant: number;
  x: number;
  y: number;
  remaining: number;
  maxAmount: number;
  depleted: boolean;
  zoneId: KingdomWarResourceZoneId;
}

export interface KingdomWarExpansionZoneState {
  id: KingdomWarExpansionZoneId;
  unlocked: boolean;
}

export interface KingdomWarEconomyBuildState {
  kind: KingdomWarEconomyBuildingKind;
  targetLevel: 1 | 2 | 3;
  remainingMs: number;
  totalMs: number;
  woodCost: number;
  goldCost: number;
}

export interface KingdomWarTechResearchState {
  techId: KingdomWarTechId;
  remainingMs: number;
  totalMs: number;
  woodCost: number;
  goldCost: number;
  foodCost: number;
}

export interface KingdomWarVillagerPublic {
  id: string;
  task: KingdomWarVillagerTask;
  activity: KingdomWarVillagerActivity;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  carrying: KingdomWarResourceKind | null;
  assignedNodeId: string | null;
}

export interface KingdomWarSoldierPublic {
  id: string;
  unitType: KingdomWarUnitType;
  isElite?: boolean;
  activity: KingdomWarSoldierActivity;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
}

export interface KingdomWarFormationGroup {
  id: string;
  unitType: KingdomWarUnitType;
  label: string;
  facing: KingdomWarFacingDir;
  unitCount: number;
  x: number;
  y: number;
}

/** 3. aşama dizilim ve 4. aşama savaş için ortak arena birim modeli */
export interface KingdomWarArenaUnit {
  id: string;
  ownerId: string;
  unitType: KingdomWarUnitType;
  groupId: string;
  facing: KingdomWarFacingDir;
  isElite?: boolean;
  x: number;
  y: number;
  facingLeft: boolean;
  hp: number;
  maxHp: number;
}

export interface KingdomWarArenaZone {
  playerId: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  slot: KingdomWarArenaZoneSlot;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  facingLeft: boolean;
}

export interface KingdomWarArenaPublic {
  width: number;
  height: number;
  zones: KingdomWarArenaZone[];
}

export interface KingdomWarBattleUnitPublic {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  unitType: KingdomWarUnitType;
  groupId: string;
  isElite?: boolean;
  x: number;
  y: number;
  facingLeft: boolean;
  facingRad: number;
  hp: number;
  maxHp: number;
  state: KingdomWarBattleUnitActivity;
  lastAttackSeq: number;
}

export interface KingdomWarBattleHealEvent {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  x: number;
  y: number;
  amount: number;
  at: number;
}

export interface KingdomWarBattleProjectilePublic {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  launchedAt: number;
}

export interface KingdomWarBattleDeathEvent {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  unitType: KingdomWarUnitType;
  x: number;
  y: number;
  at: number;
}

export interface KingdomWarBattlePublic {
  units: KingdomWarBattleUnitPublic[];
  projectiles: KingdomWarBattleProjectilePublic[];
  recentDeaths: KingdomWarBattleDeathEvent[];
  recentHeals?: KingdomWarBattleHealEvent[];
}

export interface KingdomWarUnitOrderState {
  order: KingdomWarBattleOrder;
  targetPlayerId: string | null;
  moveTarget?: { x: number; y: number } | null;
}

export type KingdomWarBattleOrdersByType = Record<KingdomWarUnitType, KingdomWarUnitOrderState>;

export interface KingdomWarAllianceProposalPublic {
  fromPlayerId: string;
  toPlayerId: string;
  createdAt: number;
}

export type KingdomWarAlertKind = 'under_attack' | 'eliminated' | 'alliance' | 'battle_start';

export interface KingdomWarAlertEvent {
  id: string;
  kind: KingdomWarAlertKind;
  message: string;
  at: number;
}

export interface KingdomWarTrainQueueItem {
  id: string;
  remainingMs: number;
  totalMs: number;
}

export interface KingdomWarBarracksQueueItem {
  id: string;
  unitType: KingdomWarUnitType;
  isElite?: boolean;
  remainingMs: number;
  totalMs: number;
}

export interface KingdomWarScoutReport {
  id: string;
  targetPlayerId: string;
  targetNickname: string;
  targetFactionColor: KingdomWarFactionColor;
  targetKingdomId: KingdomWarKingdomId;
  scoutedAt: number;
  townHallLevel: KingdomWarTownHallLevel;
  totalSoldiers: number;
  eliteCount: number;
  unitCounts: Record<KingdomWarUnitType, number>;
  researchedTechCount: number;
}

export interface KingdomWarTownHallUpgradeState {
  targetLevel: 2 | 3 | 4;
  remainingMs: number;
  totalMs: number;
  woodCost: number;
  goldCost: number;
}

export interface KingdomWarPopulation {
  used: number;
  max: number;
  villagers: number;
  soldiers: number;
  queued: number;
}

export interface KingdomWarPublicPlayer {
  id: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  kingdomId: KingdomWarKingdomId;
  isConnected: boolean;
  isRemoved: boolean;
  isSpectator: boolean;
  isEliminated: boolean;
  formationReady: boolean;
  /** Yalnızca BATTLE ve GAME_OVER'da dolu; PREPARATION/FORMATION'da 0 (gizlilik) */
  aliveUnits: number;
  remainingHp: number;
  kills: number;
  losses: number;
}

export interface KingdomWarFinalSummary {
  playerId: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  kingdomId: KingdomWarKingdomId;
  wood: number;
  gold: number;
  food: number;
  totalWoodGathered: number;
  totalGoldGathered: number;
  totalFoodGathered: number;
  villagerCount: number;
  soldierCount: number;
  aliveUnits: number;
  remainingHp: number;
  kills: number;
  losses: number;
  isEliminated: boolean;
  unitCounts: Record<KingdomWarUnitType, number>;
  eliteCount: number;
  townHallLevel: KingdomWarTownHallLevel;
  score: number;
}

/**
 * Herkese açık durum: hazırlık ve dizilim fazlarında hiçbir oyuncunun kaynakları,
 * köylüleri, asker sayıları veya rakip dizilim konumları burada yer ALMAZ.
 */
export interface KingdomWarPublicState {
  phase: KingdomWarPhase;
  matchMode: KingdomWarMatchMode;
  prepDurationSeconds: number;
  formationDurationSeconds: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: KingdomWarPublicPlayer[];
  arena: KingdomWarArenaPublic | null;
  battle: KingdomWarBattlePublic | null;
  /** Aktif ittifak çiftleri ([playerA, playerB], 3+ oyuncu) */
  alliances: Array<[string, string]>;
  maxAllianceSize: number;
  /** Kısa canlı bildirimler (savaş başladı, krallık elendi, ittifak) */
  recentAlerts: KingdomWarAlertEvent[];
  formationReadyCount: number;
  formationActiveCount: number;
  finalSummary: KingdomWarFinalSummary[] | null;
  winnerIds: string[];
  statusMessage: string | null;
}

/**
 * Oyuncuya özel durum: yalnızca ilgili oyuncunun kendi krallığını ve kendi dizilimini içerir.
 */
export interface KingdomWarBarracksUpgradeState {
  targetLevel: 2 | 3;
  remainingMs: number;
  totalMs: number;
  woodCost: number;
  goldCost: number;
}

export interface KingdomWarPrivateState {
  playerId: string;
  factionColor: KingdomWarFactionColor;
  kingdomId: KingdomWarKingdomId;
  resources: {
    wood: number;
    gold: number;
    food: number;
  };
  ratesPerMin: {
    wood: number;
    gold: number;
    food: number;
  };
  taskCounts: Record<KingdomWarVillagerTask, number>;
  unitCounts: Record<KingdomWarUnitType, number>;
  eliteCount: number;
  scoutReports: KingdomWarScoutReport[];
  scoutCooldownEndsAt: number | null;
  townHallLevel: KingdomWarTownHallLevel;
  gatherBonusPct: number;
  trainSpeedBonusPct: number;
  townHallUpgrade: KingdomWarTownHallUpgradeState | null;
  barracksLevel: KingdomWarBarracksLevel;
  barracksUpgrade: KingdomWarBarracksUpgradeState | null;
  farmLevel: 0 | 1 | 2 | 3;
  warehouseLevel: 0 | 1 | 2 | 3;
  economyBuild: KingdomWarEconomyBuildState | null;
  expansionZones: KingdomWarExpansionZoneState[];
  researchedTechs: KingdomWarTechId[];
  maxTechPicks: number;
  activeTechResearch: KingdomWarTechResearchState | null;
  population: KingdomWarPopulation;
  buildings: KingdomWarBuilding[];
  resourceNodes: KingdomWarResourceNode[];
  villagers: KingdomWarVillagerPublic[];
  soldiers: KingdomWarSoldierPublic[];
  trainingQueue: KingdomWarTrainQueueItem[];
  barracksQueue: KingdomWarBarracksQueueItem[];
  maxPopulation: number;
  maxTrainQueue: number;
  maxBarracksQueue: number;
  villagerCostFood: number;
  villagerTrainMs: number;
  totalGathered: {
    wood: number;
    gold: number;
    food: number;
  };
  /** 3. aşama ortak arena & dizilim (yalnızca kendi bölgesi ve kendi askerleri) */
  isSpectator: boolean;
  isEliminated: boolean;
  formationReady: boolean;
  activePreset: KingdomWarFormationPreset | null;
  myZone: KingdomWarArenaZone | null;
  formationGroups: KingdomWarFormationGroup[];
  arenaUnits: KingdomWarArenaUnit[];
  /** 4. aşama savaş emirleri (birim tipine ve grup kimliğine göre Saldır / Savun / Geri Çekil + Hedef) */
  battleOrders: KingdomWarBattleOrdersByType;
  battleGroupOrders: Record<string, KingdomWarUnitOrderState>;
  /** İttifak bilgileri (3+ oyuncu) */
  alliedPlayerIds: string[];
  incomingAllianceProposals: KingdomWarAllianceProposalPublic[];
  outgoingAllianceProposals: KingdomWarAllianceProposalPublic[];
  /** Oyuncunun askerleri en son hasar aldığında sunucu zamanı ("Saldırı altındasın") */
  underAttackAt: number | null;
}

// ---------------------------------------------------------------------------
// Ortak Arena Bölge ve Dizilim Yardımcıları (Sunucu & İstemci hayalet önizleme ortak kullanır)
// ---------------------------------------------------------------------------

interface ArenaZoneTemplate {
  slot: KingdomWarArenaZoneSlot;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  facingLeft: boolean;
}

const ARENA_ZONE_TEMPLATES: Record<2 | 3 | 4, readonly ArenaZoneTemplate[]> = {
  2: [
    { slot: 'west', minX: 384, maxX: 960, minY: 512, maxY: 1920, facingLeft: false },
    { slot: 'east', minX: 2496, maxX: 3072, minY: 512, maxY: 1920, facingLeft: true },
  ],
  3: [
    { slot: 'nw', minX: 384, maxX: 1024, minY: 384, maxY: 1088, facingLeft: false },
    { slot: 'ne', minX: 2432, maxX: 3072, minY: 384, maxY: 1088, facingLeft: true },
    { slot: 'south', minX: 1280, maxX: 2176, minY: 1792, maxY: 2080, facingLeft: false },
  ],
  4: [
    { slot: 'nw', minX: 384, maxX: 1024, minY: 384, maxY: 1088, facingLeft: false },
    { slot: 'ne', minX: 2432, maxX: 3072, minY: 384, maxY: 1088, facingLeft: true },
    { slot: 'sw', minX: 384, maxX: 1024, minY: 1344, maxY: 2048, facingLeft: false },
    { slot: 'se', minX: 2432, maxX: 3072, minY: 1344, maxY: 2048, facingLeft: true },
  ],
};

export function buildArenaZonesForPlayers(
  players: ReadonlyArray<{
    playerId: string;
    nickname: string;
    factionColor: KingdomWarFactionColor;
  }>,
): KingdomWarArenaZone[] {
  const count = players.length <= 2 ? 2 : players.length === 3 ? 3 : 4;
  const templates = ARENA_ZONE_TEMPLATES[count];
  return players.slice(0, 4).map((p, idx) => {
    const tpl = templates[idx % templates.length]!;
    return {
      playerId: p.playerId,
      nickname: p.nickname,
      factionColor: p.factionColor,
      slot: tpl.slot,
      minX: tpl.minX,
      maxX: tpl.maxX,
      minY: tpl.minY,
      maxY: tpl.maxY,
      facingLeft: tpl.facingLeft,
    };
  });
}

export function isPointInArenaZone(zone: KingdomWarArenaZone, x: number, y: number): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= zone.minX &&
    x <= zone.maxX &&
    y >= zone.minY &&
    y <= zone.maxY
  );
}

/**
 * Bir birim grubunu (x, y) merkezi etrafında düzenli, çakışmasız saf olarak yerleştirir
 * ve tüm koordinatları oyuncunun kendi bölgesi içinde tutar.
 */
export function computeFormationGroupPositions(
  zone: KingdomWarArenaZone,
  count: number,
  anchorX: number,
  anchorY: number,
): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  const pad = 22;
  const minX = zone.minX + pad;
  const maxX = zone.maxX - pad;
  const minY = zone.minY + pad;
  const maxY = zone.maxY - pad;

  const isHorizontalZone = zone.maxX - zone.minX >= zone.maxY - zone.minY;
  const spacingX = 34;
  const spacingY = 34;

  // Bölgenin şekline göre cephe sütun sayısını seç
  const cols = isHorizontalZone
    ? Math.min(count, Math.max(1, Math.min(8, Math.ceil(Math.sqrt(count * 1.6)))))
    : Math.min(count, Math.max(1, Math.min(4, Math.ceil(Math.sqrt(count * 0.7)))));
  const rows = Math.ceil(count / cols);

  const halfGridW = ((cols - 1) * spacingX) / 2;
  const halfGridH = ((rows - 1) * spacingY) / 2;

  const clampedCx = Math.max(
    minX + Math.min(halfGridW, (maxX - minX) / 2),
    Math.min(maxX - Math.min(halfGridW, (maxX - minX) / 2), anchorX),
  );
  const clampedCy = Math.max(
    minY + Math.min(halfGridH, (maxY - minY) / 2),
    Math.min(maxY - Math.min(halfGridH, (maxY - minY) / 2), anchorY),
  );

  const positions: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const colsInThisRow = r === rows - 1 ? count - r * cols : cols;
    const rowOffsetX = ((colsInThisRow - 1) * spacingX) / 2;
    const rawX = clampedCx + c * spacingX - rowOffsetX;
    const rawY = clampedCy + r * spacingY - halfGridH;
    positions.push({
      x: Math.round(Math.max(minX, Math.min(maxX, rawX))),
      y: Math.round(Math.max(minY, Math.min(maxY, rawY))),
    });
  }
  return positions;
}

/**
 * Bölgenin arena merkezine bakan yönüne göre Dengeli / Savunma / Hücum hazır dizilim merkezlerini hesaplar.
 */
export function computePresetGroupAnchors(
  zone: KingdomWarArenaZone,
  preset: KingdomWarFormationPreset,
): Record<KingdomWarUnitType, { x: number; y: number }> {
  const cx = (zone.minX + zone.maxX) / 2;
  const cy = (zone.minY + zone.maxY) / 2;
  const halfW = (zone.maxX - zone.minX) / 2 - 36;
  const halfH = (zone.maxY - zone.minY) / 2 - 36;

  const arenaCx = KINGDOM_WAR_ARENA_WIDTH / 2;
  const arenaCy = KINGDOM_WAR_ARENA_HEIGHT / 2;
  const dx = arenaCx - cx;
  const dy = arenaCy - cy;
  const len = Math.hypot(dx, dy) || 1;
  const fwdX = dx / len;
  const fwdY = dy / len;
  const sideX = -fwdY;
  const sideY = fwdX;

  const point = (fwdNorm: number, sideNorm: number): { x: number; y: number } => {
    const rawX = cx + (fwdX * fwdNorm + sideX * sideNorm) * halfW;
    const rawY = cy + (fwdY * fwdNorm + sideY * sideNorm) * halfH;
    return {
      x: Math.round(Math.max(zone.minX + 32, Math.min(zone.maxX - 32, rawX))),
      y: Math.round(Math.max(zone.minY + 32, Math.min(zone.maxY - 32, rawY))),
    };
  };

  if (preset === 'defense') {
    return {
      shieldbearer: point(0.28, 0),
      infantry: point(-0.1, 0.34),
      lancer: point(-0.1, -0.34),
      monk: point(-0.46, 0),
      archer: point(-0.74, 0),
    };
  }

  if (preset === 'offense') {
    return {
      shieldbearer: point(0.76, 0),
      infantry: point(0.68, -0.34),
      lancer: point(0.68, 0.34),
      monk: point(0.32, 0),
      archer: point(0.12, 0),
    };
  }

  // balanced: en önde kalkanlı, önde piyade, ortada mızraklı, destek keşiş, arkada okçu
  return {
    shieldbearer: point(0.76, 0),
    infantry: point(0.56, 0),
    lancer: point(0, 0),
    monk: point(-0.28, 0),
    archer: point(-0.56, 0),
  };
}
