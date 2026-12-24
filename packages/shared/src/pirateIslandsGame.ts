import { z } from 'zod';
import type { PlayerColorId } from './appearance';

export const PIRATE_ISLANDS_GAME_ID = 'pirate-islands';
export const PIRATE_ISLANDS_MIN_PLAYERS = 2;
export const PIRATE_ISLANDS_MAX_PLAYERS = 6;
export const PIRATE_ISLANDS_MIN_PLAYERS_TO_CONTINUE = 2;

export const PIRATE_ISLANDS_BATTLE_DURATION_MS = 180_000;
export const PIRATE_ISLANDS_ARENA_WIDTH = 2400;
export const PIRATE_ISLANDS_ARENA_HEIGHT = 1500;
export const PIRATE_REAR_HIT_MULTIPLIER = 1.6;
export const PIRATE_MORTAR_MIN_RANGE = 170;
export const PIRATE_MORTAR_MAX_RANGE = 640;
export const PIRATE_MORTAR_AOE_RADIUS = 95;
export const PIRATE_MORTAR_FLIGHT_MS = 1250;
export const PIRATE_MAX_EXPEDITION_BONUS_PCT = 25;

export const PIRATE_ISLANDS_PUBLIC_DURATION_MODES = ['m10', 'm20', 'm30'] as const;
export const PIRATE_ISLANDS_DURATION_MODES = ['dev2m', 'm10', 'm20', 'm30'] as const;
export type PirateIslandsDurationMode = (typeof PIRATE_ISLANDS_DURATION_MODES)[number];

export interface PirateIslandsDurationSpec {
  readonly id: PirateIslandsDurationMode;
  readonly label: string;
  readonly islandDurationSeconds: number;
  readonly shipyardDurationSeconds: number;
  readonly battleDurationSeconds: number;
  readonly maxBuildingLevel: number;
  readonly costScale: number;
  readonly gatherScale: number;
  readonly shipSlotsByShipyardLevel: readonly number[];
  readonly maxWorkers: number;
  readonly devOnly?: boolean;
}

export const PIRATE_ISLANDS_DURATION_SPECS: Record<
  PirateIslandsDurationMode,
  PirateIslandsDurationSpec
> = {
  dev2m: {
    id: 'dev2m',
    label: 'Test (2 dk · Local)',
    islandDurationSeconds: 120,
    shipyardDurationSeconds: 45,
    battleDurationSeconds: 180,
    maxBuildingLevel: 3,
    costScale: 0.55,
    gatherScale: 2.6,
    shipSlotsByShipyardLevel: [3, 4, 5],
    maxWorkers: 10,
    devOnly: true,
  },
  m10: {
    id: 'm10',
    label: '10 Dakika (3 Seviye)',
    islandDurationSeconds: 600,
    shipyardDurationSeconds: 90,
    battleDurationSeconds: 180,
    maxBuildingLevel: 3,
    costScale: 1.0,
    gatherScale: 1.0,
    shipSlotsByShipyardLevel: [3, 4, 5],
    maxWorkers: 10,
  },
  m20: {
    id: 'm20',
    label: '20 Dakika (4 Seviye)',
    islandDurationSeconds: 1200,
    shipyardDurationSeconds: 105,
    battleDurationSeconds: 180,
    maxBuildingLevel: 4,
    costScale: 1.45,
    gatherScale: 1.0,
    shipSlotsByShipyardLevel: [3, 4, 6, 7],
    maxWorkers: 14,
  },
  m30: {
    id: 'm30',
    label: '30 Dakika (5 Seviye)',
    islandDurationSeconds: 1800,
    shipyardDurationSeconds: 120,
    battleDurationSeconds: 180,
    maxBuildingLevel: 5,
    costScale: 1.95,
    gatherScale: 1.0,
    shipSlotsByShipyardLevel: [3, 4, 6, 8, 9],
    maxWorkers: 18,
  },
};

export const pirateIslandsSettingsSchema = z.object({
  durationMode: z
    .enum(PIRATE_ISLANDS_DURATION_MODES, {
      errorMap: () => ({ message: 'Süre modu 10 dk, 20 dk veya 30 dk olmalıdır.' }),
    })
    .default('m10'),
});

export type PirateIslandsSettings = z.infer<typeof pirateIslandsSettingsSchema>;

export const DEFAULT_PIRATE_ISLANDS_SETTINGS: PirateIslandsSettings = {
  durationMode: 'm10',
};

export type PirateIslandsPhase = 'ISLAND' | 'SHIPYARD' | 'BATTLE' | 'FINISHED';

export const PIRATE_RESOURCE_KINDS = ['gold', 'wood', 'iron'] as const;
export type PirateResourceKind = (typeof PIRATE_RESOURCE_KINDS)[number];

export interface PirateResourceBundle {
  gold: number;
  wood: number;
  iron: number;
}

export const PIRATE_INITIAL_RESOURCES: PirateResourceBundle = {
  gold: 180,
  wood: 160,
  iron: 100,
};

export const PIRATE_INITIAL_WORKERS = {
  wood: 2,
  iron: 1,
  gold: 1,
} as const;

export const PIRATE_BUILDING_IDS = [
  'governor',
  'lumber',
  'forge',
  'market',
  'tavern',
  'shipyard',
] as const;
export type PirateBuildingId = (typeof PIRATE_BUILDING_IDS)[number];

export interface PirateBuildingSpec {
  readonly id: PirateBuildingId;
  readonly name: string;
  readonly summary: string;
  readonly sprite: string;
  readonly baseCost: PirateResourceBundle;
  readonly baseBuildSeconds: number;
}

export const PIRATE_BUILDING_SPECS: Record<PirateBuildingId, PirateBuildingSpec> = {
  governor: {
    id: 'governor',
    name: 'Korsan Konağı',
    summary: 'Diğer binaların azami seviyesini ve temel refahı artırır.',
    sprite: 'bld_governor',
    baseCost: { gold: 130, wood: 140, iron: 60 },
    baseBuildSeconds: 18,
  },
  lumber: {
    id: 'lumber',
    name: 'Kereste Atölyesi',
    summary: 'Kereste üretim hızını seviye başı %30 artırır.',
    sprite: 'bld_lumber',
    baseCost: { gold: 90, wood: 85, iron: 40 },
    baseBuildSeconds: 14,
  },
  forge: {
    id: 'forge',
    name: 'Demirhane & Baruthane',
    summary: 'Demir üretimini %30 ve gemi top hasarını seviye başı %4 artırır.',
    sprite: 'bld_forge',
    baseCost: { gold: 105, wood: 100, iron: 45 },
    baseBuildSeconds: 15,
  },
  market: {
    id: 'market',
    name: 'Ticaret İskelesi',
    summary: 'Altın gelirini %30 artırır ve pazar takas oranını iyileştirir.',
    sprite: 'bld_market',
    baseCost: { gold: 95, wood: 110, iron: 40 },
    baseBuildSeconds: 14,
  },
  tavern: {
    id: 'tavern',
    name: 'Korsan Tavernası',
    summary: 'İşçi kapasitesini artırır ve gemiye seviye başı +%3 gövde/tamir desteği verir.',
    sprite: 'bld_tavern',
    baseCost: { gold: 100, wood: 95, iron: 45 },
    baseBuildSeconds: 14,
  },
  shipyard: {
    id: 'shipyard',
    name: 'Tersane Vinçleri',
    summary: 'Gemi donanım yuvalarını açar ve modül maliyetlerini %5/sv düşürür.',
    sprite: 'bld_shipyard',
    baseCost: { gold: 120, wood: 130, iron: 75 },
    baseBuildSeconds: 16,
  },
};

export function getPirateBuildingUpgradeCost(
  buildingId: PirateBuildingId,
  targetLevel: number,
  mode: PirateIslandsDurationMode,
): PirateResourceBundle {
  const spec = PIRATE_BUILDING_SPECS[buildingId];
  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[mode];
  const levelFactor = Math.pow(1.62, Math.max(0, targetLevel - 2));
  const scale = modeSpec.costScale * levelFactor;
  return {
    gold: Math.round(spec.baseCost.gold * scale),
    wood: Math.round(spec.baseCost.wood * scale),
    iron: Math.round(spec.baseCost.iron * scale),
  };
}

export function getPirateBuildingUpgradeDurationMs(
  buildingId: PirateBuildingId,
  targetLevel: number,
  mode: PirateIslandsDurationMode,
): number {
  const spec = PIRATE_BUILDING_SPECS[buildingId];
  const timeScale = mode === 'dev2m' ? 0.35 : mode === 'm10' ? 0.9 : mode === 'm20' ? 1.15 : 1.35;
  const sec = spec.baseBuildSeconds * timeScale * (1 + (targetLevel - 2) * 0.42);
  return Math.max(4_000, Math.round(sec * 1000));
}

export function getPirateWorkerRecruitCostGold(
  currentWorkers: number,
  mode: PirateIslandsDurationMode,
): number {
  const scale = PIRATE_ISLANDS_DURATION_SPECS[mode].costScale;
  return Math.round((65 + Math.max(0, currentWorkers - 4) * 26) * scale);
}

export function getPirateMaxWorkersForTavern(
  tavernLevel: number,
  mode: PirateIslandsDurationMode,
): number {
  const modeCap = PIRATE_ISLANDS_DURATION_SPECS[mode].maxWorkers;
  const byTavern = 5 + tavernLevel * 2 + (mode === 'm30' ? 3 : mode === 'm20' ? 1 : 0);
  return Math.min(modeCap, byTavern);
}

export const PIRATE_EXPEDITION_TIERS = ['coastal', 'deep', 'legendary'] as const;
export type PirateExpeditionTier = (typeof PIRATE_EXPEDITION_TIERS)[number];

export interface PirateExpeditionSpec {
  readonly id: PirateExpeditionTier;
  readonly name: string;
  readonly durationMs: number;
  readonly cost: PirateResourceBundle;
  readonly rewardMin: PirateResourceBundle;
  readonly bonusPct: number;
}

export const PIRATE_EXPEDITION_SPECS: Record<PirateExpeditionTier, PirateExpeditionSpec> = {
  coastal: {
    id: 'coastal',
    name: 'Kıyı Baskını',
    durationMs: 22_000,
    cost: { gold: 45, wood: 55, iron: 15 },
    rewardMin: { gold: 105, wood: 35, iron: 45 },
    bonusPct: 2,
  },
  deep: {
    id: 'deep',
    name: 'Açık Deniz Avı',
    durationMs: 36_000,
    cost: { gold: 95, wood: 110, iron: 40 },
    rewardMin: { gold: 215, wood: 75, iron: 95 },
    bonusPct: 4,
  },
  legendary: {
    id: 'legendary',
    name: 'Hazine Konvoyu',
    durationMs: 52_000,
    cost: { gold: 165, wood: 175, iron: 75 },
    rewardMin: { gold: 375, wood: 130, iron: 165 },
    bonusPct: 6,
  },
};

export const PIRATE_HULL_IDS = ['fast', 'balanced', 'heavy'] as const;
export type PirateHullId = (typeof PIRATE_HULL_IDS)[number];

export interface PirateHullSpec {
  readonly id: PirateHullId;
  readonly name: string;
  readonly subtitle: string;
  readonly sprite: string;
  readonly baseHp: number;
  readonly baseSpeed: number;
  readonly turnRateRad: number;
  readonly radius: number;
  readonly bonusSlots: number;
  readonly baseArmorPct: number;
  readonly rangeBonusPct: number;
  readonly baseCost: PirateResourceBundle;
}

export const PIRATE_HULL_SPECS: Record<PirateHullId, PirateHullSpec> = {
  fast: {
    id: 'fast',
    name: 'Hızlı Sloop',
    subtitle: 'Çevik dümen, yüksek hız, hafif gövde',
    sprite: 'hull_fast',
    baseHp: 620,
    baseSpeed: 215,
    turnRateRad: 2.5,
    radius: 24,
    bonusSlots: 0,
    baseArmorPct: 0,
    rangeBonusPct: 0,
    baseCost: { gold: 0, wood: 0, iron: 0 },
  },
  balanced: {
    id: 'balanced',
    name: 'Dengeli Fırkateyn',
    subtitle: 'Güçlü borda menzili ve dengeli zırh',
    sprite: 'hull_balanced',
    baseHp: 860,
    baseSpeed: 175,
    turnRateRad: 1.95,
    radius: 28,
    bonusSlots: 0,
    baseArmorPct: 3,
    rangeBonusPct: 8,
    baseCost: { gold: 140, wood: 180, iron: 60 },
  },
  heavy: {
    id: 'heavy',
    name: 'Ağır Kalyon',
    subtitle: 'Yüksek can, doğal zırh ve +1 donanım yuvası',
    sprite: 'hull_heavy',
    baseHp: 1180,
    baseSpeed: 140,
    turnRateRad: 1.45,
    radius: 33,
    bonusSlots: 1,
    baseArmorPct: 8,
    rangeBonusPct: 4,
    baseCost: { gold: 240, wood: 300, iron: 180 },
  },
};

export function getPirateHullCost(
  hullId: PirateHullId,
  mode: PirateIslandsDurationMode,
): PirateResourceBundle {
  const spec = PIRATE_HULL_SPECS[hullId];
  const scale = PIRATE_ISLANDS_DURATION_SPECS[mode].costScale;
  return {
    gold: Math.round(spec.baseCost.gold * scale),
    wood: Math.round(spec.baseCost.wood * scale),
    iron: Math.round(spec.baseCost.iron * scale),
  };
}

export const PIRATE_MODULE_IDS = ['cannon', 'mortar', 'armor', 'sail', 'crew'] as const;
export type PirateModuleId = (typeof PIRATE_MODULE_IDS)[number];

export interface PirateModuleSpec {
  readonly id: PirateModuleId;
  readonly name: string;
  readonly summary: string;
  readonly sprite: string;
  readonly baseCost: PirateResourceBundle;
}

export const PIRATE_MODULE_SPECS: Record<PirateModuleId, PirateModuleSpec> = {
  cannon: {
    id: 'cannon',
    name: 'Yan Top',
    summary: 'Borda hasarı +26, menzil +14',
    sprite: 'mod_cannon',
    baseCost: { gold: 70, wood: 65, iron: 55 },
  },
  mortar: {
    id: 'mortar',
    name: 'Havan Topu',
    summary: 'Seçmeli hedefli alan havanı (+78 AoE hasar)',
    sprite: 'mod_mortar',
    baseCost: { gold: 105, wood: 75, iron: 85 },
  },
  armor: {
    id: 'armor',
    name: 'Demir Zırh',
    summary: 'Azami can +175, hasar azaltma +%7',
    sprite: 'mod_armor',
    baseCost: { gold: 75, wood: 85, iron: 70 },
  },
  sail: {
    id: 'sail',
    name: 'Ek Yelken',
    summary: 'Hız +%11, dönüş çevikliği +%12',
    sprite: 'mod_sail',
    baseCost: { gold: 75, wood: 90, iron: 20 },
  },
  crew: {
    id: 'crew',
    name: 'Usta Tayfa',
    summary: 'Dolum hızı +%14 ve +4.5 can/sn onarım',
    sprite: 'mod_crew',
    baseCost: { gold: 95, wood: 35, iron: 30 },
  },
};

export function getPirateModuleCost(
  moduleId: PirateModuleId,
  mode: PirateIslandsDurationMode,
  shipyardLevel: number,
): PirateResourceBundle {
  const spec = PIRATE_MODULE_SPECS[moduleId];
  const scale = PIRATE_ISLANDS_DURATION_SPECS[mode].costScale;
  const discount = Math.max(0.7, 1 - Math.max(0, shipyardLevel - 1) * 0.05);
  return {
    gold: Math.round(spec.baseCost.gold * scale * discount),
    wood: Math.round(spec.baseCost.wood * scale * discount),
    iron: Math.round(spec.baseCost.iron * scale * discount),
  };
}

export function getPirateSpyCostGold(mode: PirateIslandsDurationMode): number {
  return Math.round(120 * PIRATE_ISLANDS_DURATION_SPECS[mode].costScale);
}

export function getPirateShipSlotCount(
  hullId: PirateHullId,
  shipyardLevel: number,
  mode: PirateIslandsDurationMode,
): number {
  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[mode];
  const clampedIdx = Math.max(
    0,
    Math.min(modeSpec.shipSlotsByShipyardLevel.length - 1, shipyardLevel - 1),
  );
  const baseSlots = modeSpec.shipSlotsByShipyardLevel[clampedIdx] ?? 3;
  return baseSlots + PIRATE_HULL_SPECS[hullId].bonusSlots;
}

export interface PirateComputedShipStats {
  maxHp: number;
  speed: number;
  turnRateRad: number;
  radius: number;
  armorPct: number;
  cannonDamage: number;
  cannonRange: number;
  cannonCooldownMs: number;
  mortarDamage: number;
  mortarCooldownMs: number;
  hasMortar: boolean;
  regenPerSec: number;
  maxSlots: number;
}

export function computePirateShipStats(params: {
  hullId: PirateHullId;
  modules: readonly PirateModuleId[];
  shipyardLevel: number;
  forgeLevel: number;
  tavernLevel: number;
  expeditionBonusPct: number;
  mode: PirateIslandsDurationMode;
}): PirateComputedShipStats {
  const hull = PIRATE_HULL_SPECS[params.hullId];
  let cannons = 0;
  let mortars = 0;
  let armors = 0;
  let sails = 0;
  let crews = 0;
  for (const mod of params.modules) {
    if (mod === 'cannon') cannons += 1;
    else if (mod === 'mortar') mortars += 1;
    else if (mod === 'armor') armors += 1;
    else if (mod === 'sail') sails += 1;
    else if (mod === 'crew') crews += 1;
  }

  const tavernHpFactor = 1 + Math.max(0, params.tavernLevel - 1) * 0.03;
  const maxHp = Math.round((hull.baseHp + armors * 175) * tavernHpFactor);
  const speed = Math.round(hull.baseSpeed * (1 + sails * 0.11));
  const turnRateRad = Number((hull.turnRateRad * (1 + sails * 0.12)).toFixed(2));
  const armorPct = Math.min(42, hull.baseArmorPct + armors * 7);

  const forgeDmgFactor = 1 + Math.max(0, params.forgeLevel - 1) * 0.04;
  const expFactor = 1 + Math.min(PIRATE_MAX_EXPEDITION_BONUS_PCT, params.expeditionBonusPct) / 100;
  const reloadFactor = 1 + crews * 0.14;

  const cannonDamage = Math.round((34 + cannons * 26) * forgeDmgFactor * expFactor);
  const cannonRange = Math.round((275 + cannons * 14) * (1 + hull.rangeBonusPct / 100));
  const cannonCooldownMs = Math.max(700, Math.round(1650 / reloadFactor));

  const hasMortar = mortars > 0;
  const mortarDamage = hasMortar
    ? Math.round((78 + (mortars - 1) * 44) * forgeDmgFactor * expFactor)
    : 0;
  const mortarCooldownMs = hasMortar
    ? Math.max(2200, Math.round((5600 - (mortars - 1) * 450) / reloadFactor))
    : 0;

  const regenPerSec = Number(
    (crews * 4.5 + Math.max(0, params.tavernLevel - 1) * 1.2).toFixed(1),
  );

  return {
    maxHp,
    speed,
    turnRateRad,
    radius: hull.radius,
    armorPct,
    cannonDamage,
    cannonRange,
    cannonCooldownMs,
    mortarDamage,
    mortarCooldownMs,
    hasMortar,
    regenPerSec,
    maxSlots: getPirateShipSlotCount(params.hullId, params.shipyardLevel, params.mode),
  };
}

export interface PirateSeaObstacle {
  readonly id: string;
  readonly kind: 'island' | 'rock' | 'skull_rock' | 'cliff';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly blocksBroadside: boolean;
}

export const PIRATE_ISLANDS_OBSTACLES: readonly PirateSeaObstacle[] = [
  { id: 'obs-center', kind: 'island', x: 1200, y: 750, radius: 112, blocksBroadside: true },
  { id: 'obs-nw', kind: 'island', x: 640, y: 420, radius: 78, blocksBroadside: true },
  { id: 'obs-ne', kind: 'island', x: 1760, y: 420, radius: 78, blocksBroadside: true },
  { id: 'obs-sw', kind: 'island', x: 640, y: 1080, radius: 78, blocksBroadside: true },
  { id: 'obs-se', kind: 'island', x: 1760, y: 1080, radius: 78, blocksBroadside: true },
  { id: 'obs-rock-n', kind: 'skull_rock', x: 1200, y: 310, radius: 48, blocksBroadside: true },
  { id: 'obs-rock-s', kind: 'skull_rock', x: 1200, y: 1190, radius: 48, blocksBroadside: true },
  { id: 'obs-rock-w', kind: 'rock', x: 430, y: 750, radius: 46, blocksBroadside: true },
  { id: 'obs-rock-e', kind: 'cliff', x: 1970, y: 750, radius: 46, blocksBroadside: true },
];

export const pirateIslandsActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('UPGRADE_BUILDING'),
    buildingId: z.enum(PIRATE_BUILDING_IDS),
  }),
  z.object({
    type: z.literal('RECRUIT_WORKER'),
  }),
  z.object({
    type: z.literal('ASSIGN_WORKERS'),
    wood: z.number().int().min(0).max(50),
    iron: z.number().int().min(0).max(50),
    gold: z.number().int().min(0).max(50),
  }),
  z.object({
    type: z.literal('START_EXPEDITION'),
    tier: z.enum(PIRATE_EXPEDITION_TIERS),
  }),
  z.object({
    type: z.literal('TRADE_RESOURCE'),
    give: z.enum(PIRATE_RESOURCE_KINDS),
    receive: z.enum(PIRATE_RESOURCE_KINDS),
    amount: z.number().int().min(20).max(1000),
  }),
  z.object({
    type: z.literal('TOGGLE_READY'),
  }),
  z.object({
    type: z.literal('SELECT_HULL'),
    hullId: z.enum(PIRATE_HULL_IDS),
  }),
  z.object({
    type: z.literal('EQUIP_MODULE'),
    moduleId: z.enum(PIRATE_MODULE_IDS),
  }),
  z.object({
    type: z.literal('UNEQUIP_MODULE'),
    slotIndex: z.number().int().min(0).max(15),
  }),
  z.object({
    type: z.literal('SPY_OPPONENT'),
    targetPlayerId: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal('STEER_SHIP'),
    x: z.number().finite().min(0).max(PIRATE_ISLANDS_ARENA_WIDTH),
    y: z.number().finite().min(0).max(PIRATE_ISLANDS_ARENA_HEIGHT),
  }),
  z.object({
    type: z.literal('STOP_SHIP'),
  }),
  z.object({
    type: z.literal('FIRE_MORTAR'),
    x: z.number().finite().min(0).max(PIRATE_ISLANDS_ARENA_WIDTH),
    y: z.number().finite().min(0).max(PIRATE_ISLANDS_ARENA_HEIGHT),
  }),
]);

export type PirateIslandsAction = z.infer<typeof pirateIslandsActionSchema>;

export interface PirateActiveUpgradePublic {
  buildingId: PirateBuildingId;
  targetLevel: number;
  remainingMs: number;
  totalMs: number;
}

export interface PirateActiveExpeditionPublic {
  tier: PirateExpeditionTier;
  remainingMs: number;
  totalMs: number;
}

export interface PirateSpyReportPublic {
  targetPlayerId: string;
  targetNickname: string;
  hullId: PirateHullId;
  maxSlots: number;
  modules: PirateModuleId[];
  stats: PirateComputedShipStats;
  scoutedAtMs: number;
}

export interface PirateBattleShipPublic {
  playerId: string;
  nickname: string;
  color: PlayerColorId;
  hullId: PirateHullId;
  x: number;
  y: number;
  headingRad: number;
  speed: number;
  maxSpeed: number;
  waypointX: number | null;
  waypointY: number | null;
  hp: number;
  maxHp: number;
  alive: boolean;
  hasMortar: boolean;
  mortarCooldownMs: number;
  mortarMaxCooldownMs: number;
  portCooldownMs: number;
  starboardCooldownMs: number;
  lastPortFireAt: number;
  lastStarboardFireAt: number;
  kills: number;
  damageDealt: number;
  rearHitsLanded: number;
}

export interface PirateProjectilePublic {
  id: string;
  kind: 'cannonball' | 'mortar';
  ownerId: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  progress: number;
  aoeRadius: number;
}

export interface PirateCombatEventPublic {
  id: number;
  kind: 'hit' | 'rear_hit' | 'splash' | 'sunk' | 'blocked';
  x: number;
  y: number;
  damage?: number;
  targetPlayerId?: string;
  atMs: number;
}

export interface PirateIslandsPlayerSummaryPublic {
  id: string;
  nickname: string;
  color: PlayerColorId;
  isConnected: boolean;
  isReady: boolean;
  prosperityScore: number;
  alive: boolean;
  kills: number;
  damageDealt: number;
  rearHitsLanded: number;
  hp: number;
  maxHp: number;
  hpRatio: number;
  hullId: PirateHullId;
}

export interface PirateIslandsStandingPublic {
  playerId: string;
  nickname: string;
  color: PlayerColorId;
  rank: number;
  score: number;
  alive: boolean;
  hpRatio: number;
  hp: number;
  maxHp: number;
  kills: number;
  damageDealt: number;
  rearHitsLanded: number;
  hullId: PirateHullId;
  modules: PirateModuleId[];
}

export interface PirateIslandsPublicState {
  phase: PirateIslandsPhase;
  durationMode: PirateIslandsDurationMode;
  phaseRemainingMs: number;
  phaseTotalMs: number;
  serverNowMs: number;
  players: PirateIslandsPlayerSummaryPublic[];
  obstacles: readonly PirateSeaObstacle[];
  ships: PirateBattleShipPublic[];
  projectiles: PirateProjectilePublic[];
  combatEvents: PirateCombatEventPublic[];
  winReason: 'last_ship' | 'hp_ratio' | null;
  winnerId: string | null;
  standings: PirateIslandsStandingPublic[];
}

export interface PirateIslandsPrivateState {
  playerId: string;
  resources: PirateResourceBundle;
  ratesPerSec: PirateResourceBundle;
  buildings: Record<PirateBuildingId, number>;
  activeUpgrade: PirateActiveUpgradePublic | null;
  workers: {
    total: number;
    max: number;
    wood: number;
    iron: number;
    gold: number;
  };
  activeExpedition: PirateActiveExpeditionPublic | null;
  expeditionsCompleted: number;
  expeditionBonusPct: number;
  hullId: PirateHullId;
  modules: PirateModuleId[];
  shipStats: PirateComputedShipStats;
  spyReports: Record<string, PirateSpyReportPublic>;
  isSpectator: boolean;
}
