import { z } from 'zod';

export const KINGDOM_WAR_GAME_ID = 'kingdom-war';
export const KINGDOM_WAR_MIN_PLAYERS = 2;
export const KINGDOM_WAR_MAX_PLAYERS = 4;
export const KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE = 2;

export const KINGDOM_WAR_PREP_DURATION_MS = 300_000;
export const KINGDOM_WAR_FORMATION_DURATION_MS = 120_000;
export const KINGDOM_WAR_LONG_FORMATION_DURATION_MS = 180_000;
export const KINGDOM_WAR_BATTLE_DURATION_MS = 180_000;
export const KINGDOM_WAR_COUNTER_MULTIPLIER = 1.5;
export const KINGDOM_WAR_DEFEND_DAMAGE_MULTIPLIER = 0.8;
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
  readonly populationBonus: number;
  readonly unitTrainSpeedBonusPct: number;
}

export const KINGDOM_WAR_KINGDOM_SPECS: Record<KingdomWarKingdomId, KingdomWarKingdomSpec> = {
  merchant: {
    id: 'merchant',
    name: 'Tüccar',
    emoji: '🪙',
    bonusSummary: 'Kaynak toplama +%15',
    gatherBonusPct: 15,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 0,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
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
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
  },
  forest: {
    id: 'forest',
    name: 'Orman',
    emoji: '🏹',
    bonusSummary: 'Okçu menzili +%15, odun +%10',
    gatherBonusPct: 0,
    woodBonusPct: 10,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 15,
    lancerDamageBonusPct: 0,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
  },
  guardian: {
    id: 'guardian',
    name: 'Muhafız',
    emoji: '⚔️',
    bonusSummary: 'Mızraklı hasarı +%15',
    gatherBonusPct: 0,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 15,
    populationBonus: 0,
    unitTrainSpeedBonusPct: 0,
  },
  swarm: {
    id: 'swarm',
    name: 'Kalabalık',
    emoji: '👥',
    bonusSummary: 'Nüfus +10, asker eğitimi %10 hızlı',
    gatherBonusPct: 0,
    woodBonusPct: 0,
    infantryHpBonusPct: 0,
    archerRangeBonusPct: 0,
    lancerDamageBonusPct: 0,
    populationBonus: 10,
    unitTrainSpeedBonusPct: 10,
  },
};

export const KINGDOM_WAR_MATCH_MODES = ['fast', 'normal', 'long'] as const;
export type KingdomWarMatchMode = (typeof KINGDOM_WAR_MATCH_MODES)[number];

export interface KingdomWarMatchModeSpec {
  readonly id: KingdomWarMatchMode;
  readonly label: string;
  readonly prepDurationSeconds: number;
  readonly formationDurationSeconds: number;
  readonly basePopulation: number;
  readonly resourceNodeMultiplier: number;
  readonly maxTechPicks: number;
}

export const KINGDOM_WAR_MATCH_MODE_SPECS: Record<KingdomWarMatchMode, KingdomWarMatchModeSpec> = {
  fast: {
    id: 'fast',
    label: 'Hızlı (5 dk · 50 nüfus)',
    prepDurationSeconds: 300,
    formationDurationSeconds: 120,
    basePopulation: 50,
    resourceNodeMultiplier: 1,
    maxTechPicks: 3,
  },
  normal: {
    id: 'normal',
    label: 'Normal (10 dk · 65 nüfus)',
    prepDurationSeconds: 600,
    formationDurationSeconds: 120,
    basePopulation: 65,
    resourceNodeMultiplier: 1.7,
    maxTechPicks: 4,
  },
  long: {
    id: 'long',
    label: 'Uzun (20 dk · 80 nüfus)',
    prepDurationSeconds: 1200,
    formationDurationSeconds: 180,
    basePopulation: 80,
    resourceNodeMultiplier: 2.8,
    maxTechPicks: 5,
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

/** Başlangıç baz nüfus sınırı (Hızlı mod Sv.1): seviye ve krallık bonusları buna eklenir */
export const KINGDOM_WAR_MAX_POPULATION = 50;

export const KINGDOM_WAR_TOWN_HALL_MAX_LEVEL = 3;
export type KingdomWarTownHallLevel = 1 | 2 | 3;

export interface KingdomWarTownHallLevelSpec {
  readonly level: KingdomWarTownHallLevel;
  /** Maç modunun baz nüfus sınırına eklenen seviye nüfus bonusu */
  readonly populationBonus: number;
  /** Hızlı mod (baz 50) için referans nüfus sınırı */
  readonly maxPopulation: number;
  readonly gatherBonusPct: number;
  readonly upgradeWoodCost: number;
  readonly upgradeGoldCost: number;
  readonly upgradeMs: number;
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
    upgradeWoodCost: 0,
    upgradeGoldCost: 0,
    upgradeMs: 0,
  },
  2: {
    level: 2,
    populationBonus: 10,
    maxPopulation: 60,
    gatherBonusPct: 10,
    upgradeWoodCost: 200,
    upgradeGoldCost: 150,
    upgradeMs: 20_000,
  },
  3: {
    level: 3,
    populationBonus: 20,
    maxPopulation: 70,
    gatherBonusPct: 20,
    upgradeWoodCost: 350,
    upgradeGoldCost: 300,
    upgradeMs: 30_000,
  },
};

export const KINGDOM_WAR_UNIT_TYPES = ['infantry', 'archer', 'lancer'] as const;
export type KingdomWarUnitType = (typeof KINGDOM_WAR_UNIT_TYPES)[number];

export interface KingdomWarUnitSpec {
  readonly id: KingdomWarUnitType;
  readonly name: string;
  readonly food: number;
  readonly wood: number;
  readonly gold: number;
  readonly trainMs: number;
  readonly scoreValue: number;
  /** 4. aşama savaş istatistikleri */
  readonly maxHp: number;
  readonly attackDamage: number;
  readonly attackCooldownMs: number;
  readonly attackRangePx: number;
  readonly moveSpeedPxPerSec: number;
  readonly isRanged: boolean;
}

export const KINGDOM_WAR_UNIT_SPECS: Record<KingdomWarUnitType, KingdomWarUnitSpec> = {
  infantry: {
    id: 'infantry',
    name: 'Piyade',
    food: 60,
    wood: 0,
    gold: 20,
    trainMs: 15_000,
    scoreValue: 90,
    maxHp: 120,
    attackDamage: 18,
    attackCooldownMs: 1_000,
    attackRangePx: 42,
    moveSpeedPxPerSec: 94,
    isRanged: false,
  },
  archer: {
    id: 'archer',
    name: 'Okçu',
    food: 45,
    wood: 35,
    gold: 0,
    trainMs: 20_000,
    scoreValue: 85,
    maxHp: 65,
    attackDamage: 22,
    attackCooldownMs: 2_000,
    attackRangePx: 335,
    moveSpeedPxPerSec: 86,
    isRanged: true,
  },
  lancer: {
    id: 'lancer',
    name: 'Mızraklı',
    food: 55,
    wood: 20,
    gold: 0,
    trainMs: 18_000,
    scoreValue: 80,
    maxHp: 110,
    attackDamage: 15,
    attackCooldownMs: 1_200,
    attackRangePx: 96,
    moveSpeedPxPerSec: 98,
    isRanged: false,
  },
};

/**
 * Taş-kağıt-makas savaş çarpanı:
 * Mızraklı > Piyade > Okçu > Mızraklı (×1.5 hasar)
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
  return 1;
}

/** Hazırlık haritası dünya boyutları (36x24 karo, 64px karo — ferah, üst üste binmeyen yerleşim) */
export const KINGDOM_WAR_TILE_SIZE = 64;
export const KINGDOM_WAR_MAP_COLS = 36;
export const KINGDOM_WAR_MAP_ROWS = 24;
export const KINGDOM_WAR_MAP_WIDTH = KINGDOM_WAR_MAP_COLS * KINGDOM_WAR_TILE_SIZE;
export const KINGDOM_WAR_MAP_HEIGHT = KINGDOM_WAR_MAP_ROWS * KINGDOM_WAR_TILE_SIZE;

/** Ortak arena dünya boyutları (30x22 karo, 64px karo — merkez toprak meydan + kenar orman/kalıntı/kamp kuşağı) */
export const KINGDOM_WAR_ARENA_COLS = 30;
export const KINGDOM_WAR_ARENA_ROWS = 22;
export const KINGDOM_WAR_ARENA_WIDTH = KINGDOM_WAR_ARENA_COLS * KINGDOM_WAR_TILE_SIZE;
export const KINGDOM_WAR_ARENA_HEIGHT = KINGDOM_WAR_ARENA_ROWS * KINGDOM_WAR_TILE_SIZE;

export const KINGDOM_WAR_FACTION_COLORS = ['blue', 'red', 'yellow', 'purple'] as const;
export type KingdomWarFactionColor = (typeof KINGDOM_WAR_FACTION_COLORS)[number];

export const KINGDOM_WAR_VILLAGER_TASKS = ['idle', 'wood', 'gold', 'food'] as const;
export type KingdomWarVillagerTask = (typeof KINGDOM_WAR_VILLAGER_TASKS)[number];

export const KINGDOM_WAR_FORMATION_PRESETS = ['balanced', 'defense', 'offense'] as const;
export type KingdomWarFormationPreset = (typeof KINGDOM_WAR_FORMATION_PRESETS)[number];

export const KINGDOM_WAR_BATTLE_ORDERS = ['attack', 'defend', 'retreat'] as const;
export type KingdomWarBattleOrder = (typeof KINGDOM_WAR_BATTLE_ORDERS)[number];

export const KINGDOM_WAR_COMMAND_SCOPES = ['all', 'infantry', 'archer', 'lancer'] as const;
export type KingdomWarCommandScope = (typeof KINGDOM_WAR_COMMAND_SCOPES)[number];

export type KingdomWarResourceKind = 'wood' | 'gold' | 'food';

export type KingdomWarVillagerActivity = 'idle' | 'moving_to_node' | 'working' | 'returning';

export type KingdomWarSoldierActivity = 'moving' | 'idle';

export type KingdomWarBattleUnitActivity = 'idle' | 'moving' | 'attacking';

export type KingdomWarPhase = 'PREPARATION' | 'FORMATION' | 'BATTLE' | 'GAME_OVER';

export type KingdomWarArenaZoneSlot = 'west' | 'east' | 'nw' | 'ne' | 'sw' | 'se' | 'south';

export const kingdomWarSettingsSchema = z.object({
  matchMode: z.enum(KINGDOM_WAR_MATCH_MODES).default('fast'),
  prepDurationSeconds: z.number().int().min(60).max(1800).optional(),
});

export type KingdomWarSettings = z.infer<typeof kingdomWarSettingsSchema>;

export const DEFAULT_KINGDOM_WAR_SETTINGS: KingdomWarSettings = {
  matchMode: 'fast',
};

export function resolveKingdomWarMatchConfig(settings: KingdomWarSettings): {
  matchMode: KingdomWarMatchMode;
  prepDurationSeconds: number;
  formationDurationSeconds: number;
  basePopulation: number;
  resourceNodeMultiplier: number;
  maxTechPicks: number;
} {
  const modeSpec =
    KINGDOM_WAR_MATCH_MODE_SPECS[settings.matchMode] ?? KINGDOM_WAR_MATCH_MODE_SPECS.fast;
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
    unitType: z.enum(['infantry', 'archer', 'lancer']),
  }),
  z.object({
    type: z.literal('CANCEL_UNIT_TRAIN'),
    itemId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal('UPGRADE_TOWN_HALL'),
  }),
  z.object({
    type: z.literal('CANCEL_TOWN_HALL_UPGRADE'),
  }),
  z.object({
    type: z.literal('PLACE_FORMATION_GROUP'),
    unitType: z.enum(['infantry', 'archer', 'lancer']),
    x: z.number().finite(),
    y: z.number().finite(),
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
    scope: z.enum(['all', 'infantry', 'archer', 'lancer']),
    order: z.enum(['attack', 'defend', 'retreat']),
    targetPlayerId: z.string().trim().min(1).max(64).nullable().optional(),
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

export interface KingdomWarBuilding {
  id: string;
  kind: 'town_hall' | 'barracks';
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
  activity: KingdomWarSoldierActivity;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
}

/** 3. aşama dizilim ve 4. aşama savaş için ortak arena birim modeli */
export interface KingdomWarArenaUnit {
  id: string;
  ownerId: string;
  unitType: KingdomWarUnitType;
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
  x: number;
  y: number;
  facingLeft: boolean;
  hp: number;
  maxHp: number;
  state: KingdomWarBattleUnitActivity;
  lastAttackSeq: number;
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
}

export interface KingdomWarUnitOrderState {
  order: KingdomWarBattleOrder;
  targetPlayerId: string | null;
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
  remainingMs: number;
  totalMs: number;
}

export interface KingdomWarTownHallUpgradeState {
  targetLevel: 2 | 3;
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
  townHallLevel: KingdomWarTownHallLevel;
  gatherBonusPct: number;
  townHallUpgrade: KingdomWarTownHallUpgradeState | null;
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
  arenaUnits: KingdomWarArenaUnit[];
  /** 4. aşama savaş emirleri (birim tipine göre Saldır / Savun / Geri Çekil + Hedef) */
  battleOrders: KingdomWarBattleOrdersByType;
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
    { slot: 'west', minX: 310, maxX: 700, minY: 320, maxY: 1088, facingLeft: false },
    { slot: 'east', minX: 1220, maxX: 1610, minY: 320, maxY: 1088, facingLeft: true },
  ],
  3: [
    { slot: 'nw', minX: 310, maxX: 760, minY: 290, maxY: 640, facingLeft: false },
    { slot: 'ne', minX: 1160, maxX: 1610, minY: 290, maxY: 640, facingLeft: true },
    { slot: 'south', minX: 690, maxX: 1230, minY: 790, maxY: 1110, facingLeft: false },
  ],
  4: [
    { slot: 'nw', minX: 310, maxX: 760, minY: 290, maxY: 640, facingLeft: false },
    { slot: 'ne', minX: 1160, maxX: 1610, minY: 290, maxY: 640, facingLeft: true },
    { slot: 'sw', minX: 310, maxX: 760, minY: 768, maxY: 1118, facingLeft: false },
    { slot: 'se', minX: 1160, maxX: 1610, minY: 768, maxY: 1118, facingLeft: true },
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
      infantry: point(-0.15, 0.32),
      lancer: point(-0.15, -0.32),
      archer: point(-0.72, 0),
    };
  }

  if (preset === 'offense') {
    return {
      infantry: point(0.72, -0.3),
      lancer: point(0.72, 0.3),
      archer: point(0.18, 0),
    };
  }

  // balanced: önde piyade, ortada mızraklı, arkada okçu
  return {
    infantry: point(0.56, 0),
    lancer: point(0, 0),
    archer: point(-0.56, 0),
  };
}
