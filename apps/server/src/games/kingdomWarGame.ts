import {
  ERROR_CODES,
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_BARRACKS_LEVELS,
  KINGDOM_WAR_BARRACKS_MAX_LEVEL,
  KINGDOM_WAR_BATTLE_DURATION_MS,
  KINGDOM_WAR_DEFEND_DAMAGE_MULTIPLIER,
  KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_SPECS,
  KINGDOM_WAR_ELITE_DAMAGE_MULTIPLIER,
  KINGDOM_WAR_ELITE_HP_MULTIPLIER,
  KINGDOM_WAR_ELITE_REQUIRED_BARRACKS,
  KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL,
  KINGDOM_WAR_ELITE_TRAIN_MS_MULTIPLIER,
  KINGDOM_WAR_EXPANSION_ZONES,
  KINGDOM_WAR_EXPANSION_ZONE_IDS,
  KINGDOM_WAR_FACTION_COLORS,
  KINGDOM_WAR_FOREST_ARROW_DAMAGE_MULTIPLIER,
  KINGDOM_WAR_FOREST_SPEED_MULTIPLIER,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_HILL_ARCHER_DAMAGE_BONUS_PCT,
  KINGDOM_WAR_HILL_ARCHER_RANGE_BONUS_PCT,
  KINGDOM_WAR_INITIAL_FOOD,
  KINGDOM_WAR_INITIAL_GOLD,
  KINGDOM_WAR_INITIAL_VILLAGERS,
  KINGDOM_WAR_INITIAL_WOOD,
  KINGDOM_WAR_KINGDOM_IDS,
  KINGDOM_WAR_KINGDOM_SPECS,
  KINGDOM_WAR_MAX_BARRACKS_QUEUE,
  KINGDOM_WAR_MAX_FORMATION_GROUPS,
  KINGDOM_WAR_MAX_PLAYERS,
  KINGDOM_WAR_MAX_TRAIN_QUEUE,
  KINGDOM_WAR_MIN_PLAYERS,
  KINGDOM_WAR_MIN_PLAYERS_FOR_ALLIANCE,
  KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE,
  KINGDOM_WAR_RATES_PER_MIN,
  KINGDOM_WAR_SCOUT_COOLDOWN_MS,
  KINGDOM_WAR_SCOUT_COST_GOLD,
  KINGDOM_WAR_TECH_SPECS,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_UNIT_TYPES,
  KINGDOM_WAR_VILLAGER_COST_FOOD,
  KINGDOM_WAR_VILLAGER_TRAIN_MS,
  buildArenaZonesForPlayers,
  buildStandingsFromScores,
  computeDirectionalDamageMultiplier,
  computeFormationGroupPositions,
  computePresetGroupAnchors,
  facingDirToRad,
  getKingdomWarDamageMultiplier,
  getKingdomWarMaxAllianceSize,
  getKingdomWarUnitCost,
  isPointInArenaForest,
  isPointInArenaLake,
  isPointInArenaZone,
  isPointOnArenaHill,
  pushPointOutOfArenaLakes,
  kingdomWarActionSchema,
  kingdomWarSettingsSchema,
  resolveKingdomWarMatchConfig,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type KingdomWarAction,
  type KingdomWarAlertEvent,
  type KingdomWarAlertKind,
  type KingdomWarAllianceProposalPublic,
  type KingdomWarArenaPublic,
  type KingdomWarArenaUnit,
  type KingdomWarArenaZone,
  type KingdomWarBarracksLevel,
  type KingdomWarBarracksQueueItem,
  type KingdomWarBarracksUpgradeState,
  type KingdomWarBattleDeathEvent,
  type KingdomWarBattleHealEvent,
  type KingdomWarBattleOrdersByType,
  type KingdomWarBattleProjectilePublic,
  type KingdomWarBattleUnitActivity,
  type KingdomWarBuilding,
  type KingdomWarEconomyBuildState,
  type KingdomWarExpansionZoneId,
  type KingdomWarExpansionZoneState,
  type KingdomWarFacingDir,
  type KingdomWarFactionColor,
  type KingdomWarFinalSummary,
  type KingdomWarFormationGroup,
  type KingdomWarFormationPreset,
  type KingdomWarKingdomId,
  type KingdomWarMatchMode,
  type KingdomWarPhase,
  type KingdomWarPopulation,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarResourceKind,
  type KingdomWarResourceNode,
  type KingdomWarResourceZoneId,
  type KingdomWarScoutReport,
  type KingdomWarSettings,
  type KingdomWarSoldierPublic,
  type KingdomWarTechId,
  type KingdomWarTechResearchState,
  type KingdomWarTownHallLevel,
  type KingdomWarTownHallUpgradeState,
  type KingdomWarTrainQueueItem,
  type KingdomWarUnitOrderState,
  type KingdomWarUnitType,
  type KingdomWarVillagerPublic,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import { resolveNow, type PartyPackDeps } from './partyPackHelpers';

interface ServerVillager extends KingdomWarVillagerPublic {
  workTimerMs: number;
}

interface ServerResourceNode {
  id: string;
  kind: KingdomWarResourceKind;
  variant: number;
  x: number;
  y: number;
  remainingUnits: number;
  maxAmount: number;
  zoneId: KingdomWarResourceZoneId;
}

export interface ServerBattleUnit {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  unitType: KingdomWarUnitType;
  groupId: string;
  isElite?: boolean;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  facingLeft: boolean;
  facingRad: number;
  hp: number;
  maxHp: number;
  attackCooldownMs: number;
  state: KingdomWarBattleUnitActivity;
  lastAttackSeq: number;
  stuckMs: number;
  lastX: number;
  lastY: number;
  waypointReached: boolean;
}

export interface ServerKingdomState {
  playerId: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  kingdomId: KingdomWarKingdomId;
  basePopulation: number;
  isConnected: boolean;
  isRemoved: boolean;
  /** Kayan nokta sapmasını önlemek için 6_000_000 (60_000 * 100) ölçekli tam sayı kaynak birikimleri */
  woodUnits: number;
  goldUnits: number;
  foodUnits: number;
  totalWoodUnits: number;
  totalGoldUnits: number;
  totalFoodUnits: number;
  townHallLevel: KingdomWarTownHallLevel;
  townHallUpgrade: KingdomWarTownHallUpgradeState | null;
  barracksLevel: KingdomWarBarracksLevel;
  barracksUpgrade: KingdomWarBarracksUpgradeState | null;
  farmLevel: 0 | 1 | 2 | 3;
  warehouseLevel: 0 | 1 | 2 | 3;
  economyBuild: KingdomWarEconomyBuildState | null;
  unlockedZones: KingdomWarExpansionZoneId[];
  resourceNodeMultiplier: number;
  researchedTechs: KingdomWarTechId[];
  maxTechPicks: number;
  activeTechResearch: KingdomWarTechResearchState | null;
  buildings: KingdomWarBuilding[];
  resourceNodes: ServerResourceNode[];
  villagers: ServerVillager[];
  soldiers: KingdomWarSoldierPublic[];
  trainingQueue: KingdomWarTrainQueueItem[];
  barracksQueue: KingdomWarBarracksQueueItem[];
  villagerSeq: number;
  soldierSeq: number;
  trainSeq: number;
  barracksTrainSeq: number;
  /** 3. aşama ortak arena & dizilim + 4. aşama savaş */
  isSpectator: boolean;
  isEliminated: boolean;
  formationReady: boolean;
  activePreset: KingdomWarFormationPreset | null;
  arenaUnits: KingdomWarArenaUnit[];
  battleOrders: KingdomWarBattleOrdersByType;
  battleGroupOrders: Record<string, KingdomWarUnitOrderState>;
  kills: number;
  losses: number;
  lastDamagedAt: number | null;
  scoutReports: KingdomWarScoutReport[];
  scoutCooldownEndsAt: number;
  scoutSeq: number;
}

export interface KingdomWarGameState {
  settings: KingdomWarSettings;
  matchMode: KingdomWarMatchMode;
  prepDurationSeconds: number;
  formationDurationSeconds: number;
  basePopulation: number;
  phase: KingdomWarPhase;
  clockMs: number;
  phaseEndsAt: number | null;
  playerOrder: string[];
  kingdomsByPlayerId: Record<string, ServerKingdomState>;
  arena: KingdomWarArenaPublic | null;
  battleUnits: ServerBattleUnit[];
  battleProjectiles: KingdomWarBattleProjectilePublic[];
  battleDeaths: KingdomWarBattleDeathEvent[];
  battleHeals: KingdomWarBattleHealEvent[];
  alliances: Array<[string, string]>;
  allianceProposals: KingdomWarAllianceProposalPublic[];
  recentAlerts: KingdomWarAlertEvent[];
  alertSeq: number;
  projectileSeq: number;
  deathSeq: number;
  healSeq: number;
  battleHadCombat: boolean;
  winnerIds: string[];
  statusMessage: string | null;
}

/** Ortak arenada askerlerin yürüyebileceği açık savaş meydanı sınırları (kenar orman ve kalıntıların içi hariç) */
const ARENA_PLAYABLE_MIN_X = KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS.minX;
const ARENA_PLAYABLE_MAX_X = KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS.maxX;
const ARENA_PLAYABLE_MIN_Y = KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS.minY;
const ARENA_PLAYABLE_MAX_Y = KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS.maxY;
const PROJECTILE_TTL_MS = 700;
const DEATH_EVENT_TTL_MS = 1_200;
const HEAL_EVENT_TTL_MS = 950;
const ALERT_TTL_MS = 6_000;
const UNDER_ATTACK_COOLDOWN_MS = 8_000;

function appendAlert(
  existing: readonly KingdomWarAlertEvent[],
  seq: number,
  kind: KingdomWarAlertKind,
  message: string,
  at: number,
): { alerts: KingdomWarAlertEvent[]; nextSeq: number } {
  const nextSeq = seq + 1;
  const fresh = existing.filter((a) => at - a.at < ALERT_TTL_MS);
  fresh.push({ id: `alert-${nextSeq}`, kind, message, at });
  return { alerts: fresh.slice(-6), nextSeq };
}

function createDefaultBattleOrders(): KingdomWarBattleOrdersByType {
  return {
    infantry: { order: 'attack', targetPlayerId: null },
    archer: { order: 'attack', targetPlayerId: null },
    lancer: { order: 'attack', targetPlayerId: null },
    shieldbearer: { order: 'attack', targetPlayerId: null },
    monk: { order: 'attack', targetPlayerId: null },
  };
}

const CASTLE_POS = { x: 960, y: 680 };
const BARRACKS_POS = { x: 1520, y: 660 };
const FARM_POS = { x: 680, y: 920 };
const WAREHOUSE_POS = { x: 760, y: 520 };
const BLACKSMITH_POS = { x: 1240, y: 500 };
const WATCHTOWER_POS = { x: 450, y: 920 };
const DROP_OFF_POS = { x: 960, y: 785 };
const BARRACKS_SPAWN_POS = { x: 1520, y: 742 };

/** 1 kaynak = 6_000_000 birim (60_000 ms * 100% toplama katsayısı) -> 0 kayan nokta sapması */
const RESOURCE_SCALE = 6_000_000;
const VILLAGER_SPEED_PX_PER_SEC = 104;
const SOLDIER_SPEED_PX_PER_SEC = 116;
const WORK_CYCLE_DURATION_MS = 3_200;

/** Kışla güney-doğusunda 100 askere kadar düzenli, çakışmasız saf ızgarası (10 sıra x 10 sütun = 100 yer) */
const BARRACKS_FORMATION_ROWS: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = Array.from(
  { length: 10 },
  (_, r) => Array.from({ length: 10 }, (__, c) => ({ x: 1340 + c * 48, y: 856 + r * 45 })),
);

const UNIT_PREFERRED_ROW_ORDER: Record<KingdomWarUnitType, readonly number[]> = {
  shieldbearer: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  infantry: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  lancer: [2, 1, 0, 3, 4, 5, 6, 7, 8, 9],
  monk: [3, 4, 5, 6, 7, 8, 9, 2, 1, 0],
  archer: [3, 4, 5, 6, 7, 8, 9, 2, 1, 0],
};

function unitsToWhole(units: number): number {
  return Math.floor(units / RESOURCE_SCALE);
}

function createIslandBuildings(): KingdomWarBuilding[] {
  return [
    {
      id: 'b-town-hall',
      kind: 'town_hall',
      name: 'Yönetim Binası',
      x: CASTLE_POS.x,
      y: CASTLE_POS.y,
    },
    { id: 'b-barracks', kind: 'barracks', name: 'Kışla', x: BARRACKS_POS.x, y: BARRACKS_POS.y },
    { id: 'b-farm', kind: 'farm', name: 'Çiftlik', x: FARM_POS.x, y: FARM_POS.y },
    { id: 'b-warehouse', kind: 'warehouse', name: 'Depo', x: WAREHOUSE_POS.x, y: WAREHOUSE_POS.y },
    {
      id: 'b-blacksmith',
      kind: 'blacksmith',
      name: 'Demirci',
      x: BLACKSMITH_POS.x,
      y: BLACKSMITH_POS.y,
    },
    {
      id: 'b-watchtower',
      kind: 'watchtower',
      name: 'Gözcü Kulesi',
      x: WATCHTOWER_POS.x,
      y: WATCHTOWER_POS.y,
    },
  ];
}

function makeServerNode(
  id: string,
  kind: KingdomWarResourceKind,
  variant: number,
  x: number,
  y: number,
  baseAmount: number,
  multiplier: number,
  zoneId: KingdomWarResourceZoneId,
): ServerResourceNode {
  const maxAmount = Math.max(80, Math.round(baseAmount * multiplier));
  return {
    id,
    kind,
    variant,
    x,
    y,
    remainingUnits: maxAmount * RESOURCE_SCALE,
    maxAmount,
    zoneId,
  };
}

function createIslandResourceNodes(multiplier: number): ServerResourceNode[] {
  return [
    // Batı & Kuzeybatı Ormanı (Odun — her ağaç 220 x çarpan; binalardan uzak)
    makeServerNode('wood-1', 'wood', 0, 360, 340, 220, multiplier, 'core'),
    makeServerNode('wood-2', 'wood', 1, 520, 280, 220, multiplier, 'core'),
    makeServerNode('wood-3', 'wood', 0, 330, 520, 220, multiplier, 'core'),
    makeServerNode('wood-4', 'wood', 1, 500, 480, 220, multiplier, 'core'),
    makeServerNode('wood-5', 'wood', 0, 360, 720, 220, multiplier, 'core'),
    makeServerNode('wood-6', 'wood', 1, 520, 690, 220, multiplier, 'core'),
    // Kuzeydoğu Altın Kayalıkları Platosu (Altın — her damar 240 x çarpan)
    makeServerNode('gold-1', 'gold', 0, 1696, 300, 240, multiplier, 'core'),
    makeServerNode('gold-2', 'gold', 1, 1860, 290, 240, multiplier, 'core'),
    makeServerNode('gold-3', 'gold', 2, 1760, 424, 240, multiplier, 'core'),
    makeServerNode('gold-4', 'gold', 0, 1940, 432, 240, multiplier, 'core'),
    // Güneybatı Çayırı — Koyunlar (Yiyecek — her sürü 260 x çarpan)
    makeServerNode('food-1', 'food', 0, 470, 1140, 260, multiplier, 'core'),
    makeServerNode('food-2', 'food', 1, 630, 1220, 260, multiplier, 'core'),
    makeServerNode('food-3', 'food', 0, 790, 1145, 260, multiplier, 'core'),
    makeServerNode('food-4', 'food', 1, 950, 1225, 260, multiplier, 'core'),
    makeServerNode('food-5', 'food', 0, 1090, 1155, 260, multiplier, 'core'),
  ];
}

function createExpansionZoneNodes(
  zoneId: KingdomWarExpansionZoneId,
  multiplier: number,
): ServerResourceNode[] {
  const spec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
  if (zoneId === 'north_forest') {
    return [
      makeServerNode('wood-x1', 'wood', 0, 900, 265, spec.baseNodeAmount, multiplier, zoneId),
      makeServerNode('wood-x2', 'wood', 1, 1060, 235, spec.baseNodeAmount, multiplier, zoneId),
      makeServerNode('wood-x3', 'wood', 0, 1220, 260, spec.baseNodeAmount, multiplier, zoneId),
      makeServerNode('wood-x4', 'wood', 1, 1390, 240, spec.baseNodeAmount, multiplier, zoneId),
    ];
  }
  if (zoneId === 'east_mine') {
    return [
      makeServerNode('gold-x1', 'gold', 0, 1960, 660, spec.baseNodeAmount, multiplier, zoneId),
      makeServerNode('gold-x2', 'gold', 1, 2005, 810, spec.baseNodeAmount, multiplier, zoneId),
      makeServerNode('gold-x3', 'gold', 2, 1965, 960, spec.baseNodeAmount, multiplier, zoneId),
    ];
  }
  return [
    makeServerNode('food-x1', 'food', 0, 1280, 1255, spec.baseNodeAmount, multiplier, zoneId),
    makeServerNode('food-x2', 'food', 1, 1460, 1275, spec.baseNodeAmount, multiplier, zoneId),
    makeServerNode('food-x3', 'food', 0, 1650, 1265, spec.baseNodeAmount, multiplier, zoneId),
    makeServerNode('food-x4', 'food', 1, 1840, 1250, spec.baseNodeAmount, multiplier, zoneId),
  ];
}

function toPublicResourceNode(node: ServerResourceNode): KingdomWarResourceNode {
  const remaining = Math.max(0, Math.ceil(node.remainingUnits / RESOURCE_SCALE));
  return {
    id: node.id,
    kind: node.kind,
    variant: node.variant,
    x: node.x,
    y: node.y,
    remaining,
    maxAmount: node.maxAmount,
    depleted: node.remainingUnits <= 0,
    zoneId: node.zoneId,
  };
}

function getIdleSpot(index: number): { x: number; y: number } {
  const col = index % 5;
  const row = Math.floor(index / 5);
  return {
    x: 840 + col * 58 + (row % 2) * 16,
    y: 825 + row * 40,
  };
}

function pickBarracksRallySpot(
  soldiers: readonly KingdomWarSoldierPublic[],
  unitType: KingdomWarUnitType,
): { x: number; y: number } {
  const occupied = new Set(
    soldiers.map((s) => `${Math.round(s.targetX)},${Math.round(s.targetY)}`),
  );
  for (const rowIdx of UNIT_PREFERRED_ROW_ORDER[unitType]) {
    const row = BARRACKS_FORMATION_ROWS[rowIdx]!;
    for (const spot of row) {
      if (!occupied.has(`${spot.x},${spot.y}`)) {
        return spot;
      }
    }
  }
  // 50 nüfus üst sınırı için 50 saf yeri her zaman yeterli; güvenlik yedeği:
  return { x: 1340 + (soldiers.length % 10) * 48, y: 1088 + Math.floor(soldiers.length / 10) * 46 };
}

function createInitialKingdom(
  player: GamePlayerInfo,
  factionColor: KingdomWarFactionColor,
  kingdomId: KingdomWarKingdomId,
  basePopulation: number,
  resourceNodeMultiplier: number,
  maxTechPicks: number,
): ServerKingdomState {
  const villagers: ServerVillager[] = [];
  for (let i = 0; i < KINGDOM_WAR_INITIAL_VILLAGERS; i += 1) {
    const spot = getIdleSpot(i);
    villagers.push({
      id: `v-${i + 1}`,
      task: 'idle',
      activity: 'idle',
      x: spot.x,
      y: spot.y,
      targetX: spot.x,
      targetY: spot.y,
      facingLeft: false,
      carrying: null,
      assignedNodeId: null,
      workTimerMs: 0,
    });
  }

  return {
    playerId: player.id,
    nickname: player.nickname,
    factionColor,
    kingdomId,
    basePopulation,
    isConnected: true,
    isRemoved: false,
    woodUnits: KINGDOM_WAR_INITIAL_WOOD * RESOURCE_SCALE,
    goldUnits: KINGDOM_WAR_INITIAL_GOLD * RESOURCE_SCALE,
    foodUnits: KINGDOM_WAR_INITIAL_FOOD * RESOURCE_SCALE,
    totalWoodUnits: 0,
    totalGoldUnits: 0,
    totalFoodUnits: 0,
    townHallLevel: 1,
    townHallUpgrade: null,
    barracksLevel: 1,
    barracksUpgrade: null,
    farmLevel: 0,
    warehouseLevel: 0,
    economyBuild: null,
    unlockedZones: [],
    resourceNodeMultiplier,
    researchedTechs: [],
    maxTechPicks,
    activeTechResearch: null,
    buildings: createIslandBuildings(),
    resourceNodes: createIslandResourceNodes(resourceNodeMultiplier),
    villagers,
    soldiers: [],
    trainingQueue: [],
    barracksQueue: [],
    villagerSeq: KINGDOM_WAR_INITIAL_VILLAGERS,
    soldierSeq: 0,
    trainSeq: 0,
    barracksTrainSeq: 0,
    isSpectator: false,
    isEliminated: false,
    formationReady: false,
    activePreset: null,
    arenaUnits: [],
    battleOrders: createDefaultBattleOrders(),
    battleGroupOrders: {},
    kills: 0,
    losses: 0,
    lastDamagedAt: null,
    scoutReports: [],
    scoutCooldownEndsAt: 0,
    scoutSeq: 0,
  };
}

function getTechBonuses(researchedTechs: readonly KingdomWarTechId[]): {
  attackBonusPct: number;
  armorReductionPct: number;
  rangeBonusPct: number;
  gatherBonusPct: number;
  conservationPct: number;
} {
  let attackBonusPct = 0;
  let armorReductionPct = 0;
  let rangeBonusPct = 0;
  let gatherBonusPct = 0;
  let conservationPct = 0;
  for (const techId of researchedTechs) {
    const spec = KINGDOM_WAR_TECH_SPECS[techId];
    if (!spec) continue;
    attackBonusPct += spec.attackBonusPct;
    armorReductionPct += spec.armorReductionPct;
    rangeBonusPct += spec.rangeBonusPct;
    gatherBonusPct += spec.gatherBonusPct;
    conservationPct += spec.conservationPct;
  }
  return { attackBonusPct, armorReductionPct, rangeBonusPct, gatherBonusPct, conservationPct };
}

function getWarehouseBonuses(warehouseLevel: 0 | 1 | 2 | 3): {
  gatherBonusPct: number;
  conservationPct: number;
} {
  if (warehouseLevel === 0) return { gatherBonusPct: 0, conservationPct: 0 };
  const spec = KINGDOM_WAR_ECONOMY_BUILDING_SPECS.warehouse.levels[warehouseLevel];
  return { gatherBonusPct: spec.gatherBonusPct, conservationPct: spec.conservationPct };
}

function getFarmBonuses(farmLevel: 0 | 1 | 2 | 3): {
  passiveFoodPerMin: number;
  populationBonus: number;
} {
  if (farmLevel === 0) return { passiveFoodPerMin: 0, populationBonus: 0 };
  const spec = KINGDOM_WAR_ECONOMY_BUILDING_SPECS.farm.levels[farmLevel];
  return { passiveFoodPerMin: spec.passiveFoodPerMin, populationBonus: spec.populationBonus };
}

function getKingdomGatherBonusPct(kingdom: ServerKingdomState): number {
  const thBonus = KINGDOM_WAR_TOWN_HALL_LEVELS[kingdom.townHallLevel].gatherBonusPct;
  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdom.kingdomId];
  const whBonus = getWarehouseBonuses(kingdom.warehouseLevel).gatherBonusPct;
  const techBonus = getTechBonuses(kingdom.researchedTechs).gatherBonusPct;
  return thBonus + kSpec.gatherBonusPct + whBonus + techBonus;
}

function getKingdomConservationPct(kingdom: ServerKingdomState): number {
  const whCons = getWarehouseBonuses(kingdom.warehouseLevel).conservationPct;
  const techCons = getTechBonuses(kingdom.researchedTechs).conservationPct;
  return whCons + techCons;
}

function getEffectiveVillagerTrainMs(townHallLevel: KingdomWarTownHallLevel): number {
  const thBonusPct = KINGDOM_WAR_TOWN_HALL_LEVELS[townHallLevel].trainSpeedBonusPct;
  return Math.max(2_500, Math.round((KINGDOM_WAR_VILLAGER_TRAIN_MS * (100 - thBonusPct)) / 100));
}

function computeTaskCounts(
  villagers: readonly ServerVillager[],
): Record<KingdomWarVillagerTask, number> {
  const counts: Record<KingdomWarVillagerTask, number> = {
    idle: 0,
    wood: 0,
    gold: 0,
    food: 0,
  };
  for (const v of villagers) {
    counts[v.task] += 1;
  }
  return counts;
}

function computeUnitCounts(
  soldiers: readonly KingdomWarSoldierPublic[],
): Record<KingdomWarUnitType, number> {
  const counts: Record<KingdomWarUnitType, number> = {
    infantry: 0,
    archer: 0,
    lancer: 0,
    shieldbearer: 0,
    monk: 0,
  };
  for (const s of soldiers) {
    counts[s.unitType] += 1;
  }
  return counts;
}

function countEliteSoldiers(soldiers: readonly KingdomWarSoldierPublic[]): number {
  let count = 0;
  for (const s of soldiers) {
    if (s.isElite) count += 1;
  }
  return count;
}

function getEffectiveUnitMaxHp(
  unitType: KingdomWarUnitType,
  kingdomId: KingdomWarKingdomId,
  isElite = false,
): number {
  let hp = KINGDOM_WAR_UNIT_SPECS[unitType].maxHp;
  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdomId];
  if (unitType === 'infantry' && kSpec.infantryHpBonusPct > 0) {
    hp = (hp * (100 + kSpec.infantryHpBonusPct)) / 100;
  } else if (unitType === 'shieldbearer' && kSpec.shieldbearerHpBonusPct > 0) {
    hp = (hp * (100 + kSpec.shieldbearerHpBonusPct)) / 100;
  }
  if (isElite && KINGDOM_WAR_UNIT_SPECS[unitType].supportsElite) {
    hp *= KINGDOM_WAR_ELITE_HP_MULTIPLIER;
  }
  return Math.round(hp);
}

function getEffectiveUnitAttackRange(
  unitType: KingdomWarUnitType,
  kingdomId: KingdomWarKingdomId,
  researchedTechs: readonly KingdomWarTechId[] = [],
): number {
  const base = KINGDOM_WAR_UNIT_SPECS[unitType].attackRangePx;
  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdomId];
  const techRangePct = getTechBonuses(researchedTechs).rangeBonusPct;
  let totalPct = 0;
  if (unitType === 'archer') {
    totalPct += kSpec.archerRangeBonusPct + techRangePct;
  } else if (unitType === 'lancer') {
    totalPct += techRangePct;
  }
  if (totalPct > 0) {
    return Math.round((base * (100 + totalPct)) / 100);
  }
  return base;
}

function getEffectiveUnitAttackDamage(
  unitType: KingdomWarUnitType,
  kingdomId: KingdomWarKingdomId,
  researchedTechs: readonly KingdomWarTechId[] = [],
  isElite = false,
): number {
  let base = KINGDOM_WAR_UNIT_SPECS[unitType].attackDamage;
  if (isElite && KINGDOM_WAR_UNIT_SPECS[unitType].supportsElite) {
    base *= KINGDOM_WAR_ELITE_DAMAGE_MULTIPLIER;
  }
  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdomId];
  const techAtkPct = getTechBonuses(researchedTechs).attackBonusPct;
  const kingdomBonus = unitType === 'lancer' ? kSpec.lancerDamageBonusPct : 0;
  const totalPct = kingdomBonus + techAtkPct;
  if (totalPct > 0) {
    return (base * (100 + totalPct)) / 100;
  }
  return base;
}

function getEffectiveArmorMultiplier(
  researchedTechs: readonly KingdomWarTechId[] = [],
  kingdomId?: KingdomWarKingdomId,
): number {
  const techArmorPct = getTechBonuses(researchedTechs).armorReductionPct;
  const kingdomArmorPct = kingdomId ? KINGDOM_WAR_KINGDOM_SPECS[kingdomId].armorBonusPct : 0;
  return Math.max(0.5, (100 - techArmorPct - kingdomArmorPct) / 100);
}

function getEffectiveUnitTrainMs(
  unitType: KingdomWarUnitType,
  kingdomId: KingdomWarKingdomId,
  townHallLevel: KingdomWarTownHallLevel = 1,
  isElite = false,
  barracksLevel: KingdomWarBarracksLevel = 1,
): number {
  const spec = KINGDOM_WAR_UNIT_SPECS[unitType];
  const base =
    isElite && spec.supportsElite
      ? spec.trainMs * KINGDOM_WAR_ELITE_TRAIN_MS_MULTIPLIER
      : spec.trainMs;
  const thBonusPct = KINGDOM_WAR_TOWN_HALL_LEVELS[townHallLevel].trainSpeedBonusPct;
  const barBonusPct = KINGDOM_WAR_BARRACKS_LEVELS[barracksLevel].trainSpeedBonusPct;
  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdomId];
  const thFactor = (100 - thBonusPct) / 100;
  const barFactor = (100 - barBonusPct) / 100;
  const kFactor = (100 - kSpec.unitTrainSpeedBonusPct) / 100;
  return Math.max(2_500, Math.round(base * thFactor * barFactor * kFactor));
}

function computePopulation(kingdom: ServerKingdomState): KingdomWarPopulation {
  const villagers = kingdom.villagers.length;
  const soldiers = kingdom.soldiers.length;
  const queued = kingdom.trainingQueue.length + kingdom.barracksQueue.length;
  const levelBonus = KINGDOM_WAR_TOWN_HALL_LEVELS[kingdom.townHallLevel].populationBonus;
  const kingdomBonus = KINGDOM_WAR_KINGDOM_SPECS[kingdom.kingdomId].populationBonus;
  const farmBonus = getFarmBonuses(kingdom.farmLevel).populationBonus;
  const maxPop = kingdom.basePopulation + levelBonus + kingdomBonus + farmBonus;
  return {
    used: villagers + soldiers + queued,
    max: maxPop,
    villagers,
    soldiers,
    queued,
  };
}

function computeKingdomScore(k: ServerKingdomState): number {
  const wood = unitsToWhole(k.woodUnits);
  const gold = unitsToWhole(k.goldUnits);
  const food = unitsToWhole(k.foodUnits);
  let soldierScore = 0;
  for (const s of k.soldiers) {
    const baseScore = KINGDOM_WAR_UNIT_SPECS[s.unitType].scoreValue;
    soldierScore += s.isElite ? Math.round(baseScore * 1.5) : baseScore;
  }
  const townHallBonus = (k.townHallLevel - 1) * 200;
  const ecoBuildingsBonus = (k.farmLevel + k.warehouseLevel) * 90;
  const techBonus = k.researchedTechs.length * 140;
  const zoneBonus = k.unlockedZones.length * 80;
  return Math.floor(
    wood +
      gold * 1.25 +
      food +
      k.villagers.length * 40 +
      soldierScore +
      townHallBonus +
      ecoBuildingsBonus +
      techBonus +
      zoneBonus,
  );
}

function pickNodeForTask(
  kingdom: ServerKingdomState,
  kind: KingdomWarResourceKind,
  preferredNodeId?: string,
): ServerResourceNode | null {
  const available = kingdom.resourceNodes.filter((n) => n.kind === kind && n.remainingUnits > 0);
  if (available.length === 0) return null;
  if (preferredNodeId) {
    const matched = available.find((n) => n.id === preferredNodeId);
    if (matched) return matched;
  }
  let best = available[0]!;
  let bestCount = Infinity;
  for (const node of available) {
    const assigned = kingdom.villagers.filter((v) => v.assignedNodeId === node.id).length;
    if (assigned < bestCount) {
      bestCount = assigned;
      best = node;
    }
  }
  return best;
}

function assignVillagerToTask(
  kingdom: ServerKingdomState,
  villagerIndex: number,
  task: KingdomWarVillagerTask,
  preferredNodeId?: string,
): ServerKingdomState {
  const current = kingdom.villagers[villagerIndex]!;
  let updated: ServerVillager;

  if (task === 'idle') {
    const spot = getIdleSpot(villagerIndex);
    updated = {
      ...current,
      task: 'idle',
      activity: 'idle',
      targetX: spot.x,
      targetY: spot.y,
      facingLeft: spot.x < current.x,
      carrying: null,
      assignedNodeId: null,
      workTimerMs: 0,
    };
  } else {
    const node = pickNodeForTask(kingdom, task, preferredNodeId);
    if (!node) {
      const spot = getIdleSpot(villagerIndex);
      updated = {
        ...current,
        task: 'idle',
        activity: 'idle',
        targetX: spot.x,
        targetY: spot.y,
        facingLeft: spot.x < current.x,
        carrying: null,
        assignedNodeId: null,
        workTimerMs: 0,
      };
    } else {
      const offsetAngle = (villagerIndex % 6) * (Math.PI / 3);
      const tx = Math.round(node.x + Math.cos(offsetAngle) * 34);
      const ty = Math.round(node.y + Math.sin(offsetAngle) * 20 + 14);
      updated = {
        ...current,
        task,
        activity: 'moving_to_node',
        targetX: tx,
        targetY: ty,
        facingLeft: tx < current.x,
        carrying: null,
        assignedNodeId: node.id,
        workTimerMs: 0,
      };
    }
  }

  const nextVillagers = kingdom.villagers.slice();
  nextVillagers[villagerIndex] = updated;
  return { ...kingdom, villagers: nextVillagers };
}

function advanceVillager(
  v: ServerVillager,
  villagerIndex: number,
  kingdom: ServerKingdomState,
  dtMs: number,
): ServerVillager {
  const moveStep = (VILLAGER_SPEED_PX_PER_SEC * dtMs) / 1000;

  if (v.task === 'idle') {
    const dx = v.targetX - v.x;
    const dy = v.targetY - v.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= moveStep || dist < 2) {
      return { ...v, x: v.targetX, y: v.targetY, activity: 'idle', carrying: null };
    }
    return {
      ...v,
      x: v.x + (dx / dist) * moveStep,
      y: v.y + (dy / dist) * moveStep,
      facingLeft: dx < 0,
    };
  }

  if (v.activity === 'moving_to_node') {
    const dx = v.targetX - v.x;
    const dy = v.targetY - v.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= moveStep || dist < 6) {
      return {
        ...v,
        x: v.targetX,
        y: v.targetY,
        activity: 'working',
        workTimerMs: 0,
        carrying: null,
      };
    }
    return {
      ...v,
      x: v.x + (dx / dist) * moveStep,
      y: v.y + (dy / dist) * moveStep,
      facingLeft: dx < 0,
    };
  }

  if (v.activity === 'working') {
    const nextTimer = v.workTimerMs + dtMs;
    if (nextTimer >= WORK_CYCLE_DURATION_MS) {
      return {
        ...v,
        activity: 'returning',
        carrying: v.task,
        targetX: DROP_OFF_POS.x + ((villagerIndex % 3) - 1) * 26,
        targetY: DROP_OFF_POS.y,
        facingLeft: DROP_OFF_POS.x < v.x,
        workTimerMs: 0,
      };
    }
    return { ...v, workTimerMs: nextTimer };
  }

  // returning -> Kaleye teslim ettikten sonra tekrar kaynağa döner
  const dx = v.targetX - v.x;
  const dy = v.targetY - v.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= moveStep || dist < 8) {
    const node =
      kingdom.resourceNodes.find((n) => n.id === v.assignedNodeId && n.remainingUnits > 0) ??
      kingdom.resourceNodes.find((n) => n.kind === v.task && n.remainingUnits > 0);
    if (!node) {
      const spot = getIdleSpot(villagerIndex);
      return {
        ...v,
        task: 'idle',
        activity: 'idle',
        carrying: null,
        assignedNodeId: null,
        targetX: spot.x,
        targetY: spot.y,
        facingLeft: spot.x < v.x,
        workTimerMs: 0,
      };
    }
    const offsetAngle = (villagerIndex % 6) * (Math.PI / 3);
    const nextTargetX = Math.round(node.x + Math.cos(offsetAngle) * 34);
    const nextTargetY = Math.round(node.y + Math.sin(offsetAngle) * 20 + 14);
    return {
      ...v,
      x: v.targetX,
      y: v.targetY,
      activity: 'moving_to_node',
      carrying: null,
      assignedNodeId: node.id,
      targetX: nextTargetX,
      targetY: nextTargetY,
      facingLeft: nextTargetX < v.targetX,
      workTimerMs: 0,
    };
  }
  return {
    ...v,
    x: v.x + (dx / dist) * moveStep,
    y: v.y + (dy / dist) * moveStep,
    facingLeft: dx < 0,
  };
}

function advanceSoldier(s: KingdomWarSoldierPublic, dtMs: number): KingdomWarSoldierPublic {
  if (s.activity === 'idle') return s;
  const moveStep = (SOLDIER_SPEED_PX_PER_SEC * dtMs) / 1000;
  const dx = s.targetX - s.x;
  const dy = s.targetY - s.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= moveStep || dist < 3) {
    return {
      ...s,
      x: s.targetX,
      y: s.targetY,
      activity: 'idle',
      facingLeft: false,
    };
  }
  return {
    ...s,
    x: s.x + (dx / dist) * moveStep,
    y: s.y + (dy / dist) * moveStep,
    facingLeft: dx < 0,
  };
}

function getExpansionZoneBonuses(unlockedZones: readonly KingdomWarExpansionZoneId[]) {
  let woodBonusPct = 0;
  let goldBonusPct = 0;
  let foodBonusPct = 0;
  let woodPassivePerMin = 0;
  let goldPassivePerMin = 0;
  let foodPassivePerMin = 0;

  for (const zoneId of unlockedZones) {
    const spec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
    if (spec.resourceKind === 'wood') {
      woodBonusPct += spec.gatherBonusPct;
      woodPassivePerMin += spec.passivePerMin;
    } else if (spec.resourceKind === 'gold') {
      goldBonusPct += spec.gatherBonusPct;
      goldPassivePerMin += spec.passivePerMin;
    } else {
      foodBonusPct += spec.gatherBonusPct;
      foodPassivePerMin += spec.passivePerMin;
    }
  }

  return {
    woodBonusPct,
    goldBonusPct,
    foodBonusPct,
    woodPassivePerMin,
    goldPassivePerMin,
    foodPassivePerMin,
  };
}

function advanceKingdom(kingdom: ServerKingdomState, dtMs: number): ServerKingdomState {
  if (kingdom.isRemoved || dtMs <= 0) return kingdom;

  const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdom.kingdomId];
  const baseGatherBonus = getKingdomGatherBonusPct(kingdom);
  const conservationPct = getKingdomConservationPct(kingdom);
  const zoneBonuses = getExpansionZoneBonuses(kingdom.unlockedZones);
  const woodGatherFactor = 100 + baseGatherBonus + kSpec.woodBonusPct + zoneBonuses.woodBonusPct;
  const goldGatherFactor = 100 + baseGatherBonus + zoneBonuses.goldBonusPct;
  const foodGatherFactor = 100 + baseGatherBonus + zoneBonuses.foodBonusPct;

  const nextNodes = kingdom.resourceNodes.map((n) => ({ ...n }));
  const nodeById = new Map<string, ServerResourceNode>();
  for (const n of nextNodes) {
    nodeById.set(n.id, n);
  }

  let woodDeltaUnits = 0;
  let goldDeltaUnits = 0;
  let foodDeltaUnits = 0;

  let nextVillagers = kingdom.villagers.map((v, idx) => {
    const moved = advanceVillager(v, idx, kingdom, dtMs);
    if (moved.task === 'idle') return moved;

    const kind = moved.task;
    const factor =
      kind === 'wood' ? woodGatherFactor : kind === 'gold' ? goldGatherFactor : foodGatherFactor;
    const desiredUnits = KINGDOM_WAR_RATES_PER_MIN[kind] * factor * dtMs;
    const desiredDrain =
      conservationPct > 0
        ? Math.max(1, Math.round((desiredUnits * 100) / (100 + conservationPct)))
        : desiredUnits;

    let targetNode = moved.assignedNodeId ? nodeById.get(moved.assignedNodeId) : undefined;
    if (!targetNode || targetNode.remainingUnits <= 0) {
      targetNode = nextNodes.find((n) => n.kind === kind && n.remainingUnits > 0);
    }

    if (!targetNode) {
      // Tüm kaynak düğümleri tükendi -> köylüyü boşa çek
      const spot = getIdleSpot(idx);
      return {
        ...moved,
        task: 'idle' as const,
        activity: 'idle' as const,
        carrying: null,
        assignedNodeId: null,
        targetX: spot.x,
        targetY: spot.y,
        facingLeft: spot.x < moved.x,
        workTimerMs: 0,
      };
    }

    const actualDrain = Math.min(targetNode.remainingUnits, desiredDrain);
    targetNode.remainingUnits -= actualDrain;
    const gainedUnits =
      actualDrain >= desiredDrain
        ? desiredUnits
        : Math.round((desiredUnits * actualDrain) / Math.max(1, desiredDrain));

    if (kind === 'wood') woodDeltaUnits += gainedUnits;
    else if (kind === 'gold') goldDeltaUnits += gainedUnits;
    else foodDeltaUnits += gainedUnits;

    // Düğüm az önce tükendiyse sıradaki taze düğüme geç, kalmadıysa boşa çık
    if (targetNode.remainingUnits <= 0) {
      const fresh = nextNodes.find((n) => n.kind === kind && n.remainingUnits > 0);
      if (fresh) {
        const offsetAngle = (idx % 6) * (Math.PI / 3);
        const tx = Math.round(fresh.x + Math.cos(offsetAngle) * 34);
        const ty = Math.round(fresh.y + Math.sin(offsetAngle) * 20 + 14);
        return {
          ...moved,
          assignedNodeId: fresh.id,
          activity: 'moving_to_node' as const,
          targetX: tx,
          targetY: ty,
          facingLeft: tx < moved.x,
          workTimerMs: 0,
        };
      }
      const spot = getIdleSpot(idx);
      return {
        ...moved,
        task: 'idle' as const,
        activity: 'idle' as const,
        carrying: null,
        assignedNodeId: null,
        targetX: spot.x,
        targetY: spot.y,
        facingLeft: spot.x < moved.x,
        workTimerMs: 0,
      };
    }

    if (moved.assignedNodeId !== targetNode.id) {
      const offsetAngle = (idx % 6) * (Math.PI / 3);
      const tx = Math.round(targetNode.x + Math.cos(offsetAngle) * 34);
      const ty = Math.round(targetNode.y + Math.sin(offsetAngle) * 20 + 14);
      return {
        ...moved,
        assignedNodeId: targetNode.id,
        activity: 'moving_to_node' as const,
        targetX: tx,
        targetY: ty,
        facingLeft: tx < moved.x,
        workTimerMs: 0,
      };
    }

    return moved;
  });

  // Çiftlik ve açık kaynak alanları pasif üretimi (kaynak düğümlerini tüketmez!)
  const passiveFoodPerMin = getFarmBonuses(kingdom.farmLevel).passiveFoodPerMin;
  if (passiveFoodPerMin > 0) {
    foodDeltaUnits += passiveFoodPerMin * 100 * dtMs;
  }
  if (zoneBonuses.woodPassivePerMin > 0) {
    woodDeltaUnits += zoneBonuses.woodPassivePerMin * 100 * dtMs;
  }
  if (zoneBonuses.goldPassivePerMin > 0) {
    goldDeltaUnits += zoneBonuses.goldPassivePerMin * 100 * dtMs;
  }
  if (zoneBonuses.foodPassivePerMin > 0) {
    foodDeltaUnits += zoneBonuses.foodPassivePerMin * 100 * dtMs;
  }

  let nextSoldiers = kingdom.soldiers.map((s) => advanceSoldier(s, dtMs));
  let nextQueue = kingdom.trainingQueue;
  let nextBarracksQueue = kingdom.barracksQueue;
  let nextVillagerSeq = kingdom.villagerSeq;
  let nextSoldierSeq = kingdom.soldierSeq;
  let nextTownHallLevel = kingdom.townHallLevel;
  let nextTownHallUpgrade = kingdom.townHallUpgrade;
  let nextBarracksLevel = kingdom.barracksLevel;
  let nextBarracksUpgrade = kingdom.barracksUpgrade;
  let nextFarmLevel = kingdom.farmLevel;
  let nextWarehouseLevel = kingdom.warehouseLevel;
  let nextEconomyBuild = kingdom.economyBuild;
  let nextResearchedTechs = kingdom.researchedTechs;
  let nextActiveTech = kingdom.activeTechResearch;

  // Yönetim Binası seviye yükseltmesi
  if (nextTownHallUpgrade) {
    if (dtMs >= nextTownHallUpgrade.remainingMs) {
      nextTownHallLevel = nextTownHallUpgrade.targetLevel;
      nextTownHallUpgrade = null;
    } else {
      nextTownHallUpgrade = {
        ...nextTownHallUpgrade,
        remainingMs: nextTownHallUpgrade.remainingMs - dtMs,
      };
    }
  }

  // Kışla seviye yükseltmesi (Sv.1 -> Sv.3)
  if (nextBarracksUpgrade) {
    if (dtMs >= nextBarracksUpgrade.remainingMs) {
      nextBarracksLevel = nextBarracksUpgrade.targetLevel;
      nextBarracksUpgrade = null;
    } else {
      nextBarracksUpgrade = {
        ...nextBarracksUpgrade,
        remainingMs: nextBarracksUpgrade.remainingMs - dtMs,
      };
    }
  }

  // Çiftlik / Depo inşaat veya yükseltme
  if (nextEconomyBuild) {
    if (dtMs >= nextEconomyBuild.remainingMs) {
      if (nextEconomyBuild.kind === 'farm') {
        nextFarmLevel = nextEconomyBuild.targetLevel;
      } else {
        nextWarehouseLevel = nextEconomyBuild.targetLevel;
      }
      nextEconomyBuild = null;
    } else {
      nextEconomyBuild = {
        ...nextEconomyBuild,
        remainingMs: nextEconomyBuild.remainingMs - dtMs,
      };
    }
  }

  // Demirci teknoloji araştırması
  if (nextActiveTech) {
    if (dtMs >= nextActiveTech.remainingMs) {
      if (!nextResearchedTechs.includes(nextActiveTech.techId)) {
        nextResearchedTechs = [...nextResearchedTechs, nextActiveTech.techId];
      }
      nextActiveTech = null;
    } else {
      nextActiveTech = {
        ...nextActiveTech,
        remainingMs: nextActiveTech.remainingMs - dtMs,
      };
    }
  }

  // Yönetim Binası köylü üretim kuyruğu
  if (kingdom.trainingQueue.length > 0) {
    nextQueue = kingdom.trainingQueue.map((item) => ({ ...item }));
    let remainingStep = dtMs;
    while (remainingStep > 0 && nextQueue.length > 0) {
      const head = nextQueue[0]!;
      if (remainingStep >= head.remainingMs) {
        remainingStep -= head.remainingMs;
        nextQueue.shift();
        nextVillagerSeq += 1;
        const spawnSpot = getIdleSpot(nextVillagers.length);
        nextVillagers = [
          ...nextVillagers,
          {
            id: `v-${nextVillagerSeq}`,
            task: 'idle',
            activity: 'idle',
            x: DROP_OFF_POS.x,
            y: DROP_OFF_POS.y,
            targetX: spawnSpot.x,
            targetY: spawnSpot.y,
            facingLeft: spawnSpot.x < DROP_OFF_POS.x,
            carrying: null,
            assignedNodeId: null,
            workTimerMs: 0,
          },
        ];
      } else {
        head.remainingMs -= remainingStep;
        remainingStep = 0;
      }
    }
  }

  // Kışla asker üretim kuyruğu (köylü kuyruğuyla paralel çalışır)
  if (kingdom.barracksQueue.length > 0) {
    nextBarracksQueue = kingdom.barracksQueue.map((item) => ({ ...item }));
    let remainingStep = dtMs;
    while (remainingStep > 0 && nextBarracksQueue.length > 0) {
      const head = nextBarracksQueue[0]!;
      if (remainingStep >= head.remainingMs) {
        remainingStep -= head.remainingMs;
        nextBarracksQueue.shift();
        nextSoldierSeq += 1;
        const rallySpot = pickBarracksRallySpot(nextSoldiers, head.unitType);
        nextSoldiers = [
          ...nextSoldiers,
          {
            id: `s-${nextSoldierSeq}`,
            unitType: head.unitType,
            isElite: head.isElite ? true : undefined,
            activity: 'moving',
            x: BARRACKS_SPAWN_POS.x,
            y: BARRACKS_SPAWN_POS.y,
            targetX: rallySpot.x,
            targetY: rallySpot.y,
            facingLeft: rallySpot.x < BARRACKS_SPAWN_POS.x,
          },
        ];
      } else {
        head.remainingMs -= remainingStep;
        remainingStep = 0;
      }
    }
  }

  return {
    ...kingdom,
    woodUnits: kingdom.woodUnits + woodDeltaUnits,
    goldUnits: kingdom.goldUnits + goldDeltaUnits,
    foodUnits: kingdom.foodUnits + foodDeltaUnits,
    totalWoodUnits: kingdom.totalWoodUnits + woodDeltaUnits,
    totalGoldUnits: kingdom.totalGoldUnits + goldDeltaUnits,
    totalFoodUnits: kingdom.totalFoodUnits + foodDeltaUnits,
    townHallLevel: nextTownHallLevel,
    townHallUpgrade: nextTownHallUpgrade,
    barracksLevel: nextBarracksLevel,
    barracksUpgrade: nextBarracksUpgrade,
    farmLevel: nextFarmLevel,
    warehouseLevel: nextWarehouseLevel,
    economyBuild: nextEconomyBuild,
    researchedTechs: nextResearchedTechs,
    activeTechResearch: nextActiveTech,
    resourceNodes: nextNodes,
    villagers: nextVillagers,
    soldiers: nextSoldiers,
    trainingQueue: nextQueue,
    barracksQueue: nextBarracksQueue,
    villagerSeq: nextVillagerSeq,
    soldierSeq: nextSoldierSeq,
  };
}

function computePlayerBattleSnapshot(
  state: KingdomWarGameState,
  playerId: string,
): { aliveUnits: number; remainingHp: number } {
  let aliveUnits = 0;
  let remainingHp = 0;
  for (const u of state.battleUnits) {
    if (u.ownerId === playerId && u.hp > 0) {
      aliveUnits += 1;
      remainingHp += u.hp;
    }
  }
  return { aliveUnits, remainingHp };
}

function buildFinalSummary(state: KingdomWarGameState): KingdomWarFinalSummary[] {
  const rows: KingdomWarFinalSummary[] = state.playerOrder.map((pid) => {
    const k = state.kingdomsByPlayerId[pid]!;
    const battleStats = computePlayerBattleSnapshot(state, pid);
    const econScore = computeKingdomScore(k);
    const battleScore = state.battleHadCombat
      ? battleStats.remainingHp * 2 + battleStats.aliveUnits * 120 + k.kills * 75
      : 0;
    return {
      playerId: k.playerId,
      nickname: k.nickname,
      factionColor: k.factionColor,
      kingdomId: k.kingdomId,
      wood: unitsToWhole(k.woodUnits),
      gold: unitsToWhole(k.goldUnits),
      food: unitsToWhole(k.foodUnits),
      totalWoodGathered: unitsToWhole(k.totalWoodUnits),
      totalGoldGathered: unitsToWhole(k.totalGoldUnits),
      totalFoodGathered: unitsToWhole(k.totalFoodUnits),
      villagerCount: k.villagers.length,
      soldierCount: k.soldiers.length,
      aliveUnits: battleStats.aliveUnits,
      remainingHp: battleStats.remainingHp,
      kills: k.kills,
      losses: k.losses,
      isEliminated: k.isEliminated,
      unitCounts: computeUnitCounts(k.soldiers),
      eliteCount: countEliteSoldiers(k.soldiers),
      townHallLevel: k.townHallLevel,
      score: state.battleHadCombat ? battleScore : econScore,
    };
  });

  if (state.battleHadCombat) {
    return rows.sort((a, b) => {
      if (a.isEliminated !== b.isEliminated) return a.isEliminated ? 1 : -1;
      if (b.remainingHp !== a.remainingHp) return b.remainingHp - a.remainingHp;
      if (b.aliveUnits !== a.aliveUnits) return b.aliveUnits - a.aliveUnits;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return b.score - a.score;
    });
  }

  return rows.sort((a, b) => b.score - a.score);
}

function defaultFacingForZone(zone: KingdomWarArenaZone): KingdomWarFacingDir {
  if (zone.slot === 'south') return 'north';
  return zone.facingLeft ? 'west' : 'east';
}

function computeFormationGroups(units: readonly KingdomWarArenaUnit[]): KingdomWarFormationGroup[] {
  const byGroup = new Map<
    string,
    {
      id: string;
      unitType: KingdomWarUnitType;
      facing: KingdomWarFacingDir;
      count: number;
      sumX: number;
      sumY: number;
    }
  >();

  for (const u of units) {
    const existing = byGroup.get(u.groupId);
    if (existing) {
      existing.count += 1;
      existing.sumX += u.x;
      existing.sumY += u.y;
    } else {
      byGroup.set(u.groupId, {
        id: u.groupId,
        unitType: u.unitType,
        facing: u.facing,
        count: 1,
        sumX: u.x,
        sumY: u.y,
      });
    }
  }

  const ordered = Array.from(byGroup.values()).sort((a, b) => {
    const typeDiff =
      KINGDOM_WAR_UNIT_TYPES.indexOf(a.unitType) - KINGDOM_WAR_UNIT_TYPES.indexOf(b.unitType);
    if (typeDiff !== 0) return typeDiff;
    return a.id.localeCompare(b.id);
  });

  const indexByType: Record<KingdomWarUnitType, number> = {
    infantry: 0,
    archer: 0,
    lancer: 0,
    shieldbearer: 0,
    monk: 0,
  };
  const countByType: Record<KingdomWarUnitType, number> = {
    infantry: 0,
    archer: 0,
    lancer: 0,
    shieldbearer: 0,
    monk: 0,
  };
  for (const g of ordered) {
    countByType[g.unitType] += 1;
  }

  return ordered.map((g) => {
    indexByType[g.unitType] += 1;
    const baseName = KINGDOM_WAR_UNIT_SPECS[g.unitType].name;
    const label = countByType[g.unitType] > 1 ? `${baseName} ${indexByType[g.unitType]}` : baseName;
    return {
      id: g.id,
      unitType: g.unitType,
      label,
      facing: g.facing,
      unitCount: g.count,
      x: Math.round(g.sumX / g.count),
      y: Math.round(g.sumY / g.count),
    };
  });
}

function buildPresetArenaUnits(
  ownerId: string,
  kingdomId: KingdomWarKingdomId,
  soldiers: ReadonlyArray<{ id: string; unitType: KingdomWarUnitType; isElite?: boolean }>,
  zone: KingdomWarArenaZone,
  preset: KingdomWarFormationPreset,
): KingdomWarArenaUnit[] {
  const anchors = computePresetGroupAnchors(zone, preset);
  const defaultFacing = defaultFacingForZone(zone);
  const result: KingdomWarArenaUnit[] = [];

  for (const unitType of KINGDOM_WAR_UNIT_TYPES) {
    const group = soldiers.filter((s) => s.unitType === unitType);
    if (group.length === 0) continue;
    const anchor = anchors[unitType];
    const slots = computeFormationGroupPositions(zone, group.length, anchor.x, anchor.y);
    const groupId = `g-${unitType}-1`;
    group.forEach((unit, idx) => {
      const pos = slots[idx] ?? anchor;
      const maxHp = getEffectiveUnitMaxHp(unitType, kingdomId, Boolean(unit.isElite));
      result.push({
        id: unit.id,
        ownerId,
        unitType,
        groupId,
        facing: defaultFacing,
        isElite: unit.isElite ? true : undefined,
        x: pos.x,
        y: pos.y,
        facingLeft: defaultFacing === 'west',
        hp: maxHp,
        maxHp,
      });
    });
  }

  return result;
}

function getFormationCounts(state: KingdomWarGameState): {
  readyCount: number;
  activeCount: number;
} {
  let readyCount = 0;
  let activeCount = 0;
  for (const pid of state.playerOrder) {
    const k = state.kingdomsByPlayerId[pid]!;
    if (k.isRemoved || k.isSpectator) continue;
    activeCount += 1;
    if (k.formationReady) {
      readyCount += 1;
    }
  }
  return { readyCount, activeCount };
}

function finishGame(
  state: KingdomWarGameState,
  currentClock: number,
  customMessage?: string,
  explicitWinnerIds?: string[],
): KingdomWarGameState {
  const summary = buildFinalSummary(state);
  const activeSummary = summary.filter((s) => !state.kingdomsByPlayerId[s.playerId]?.isRemoved);
  const pool = activeSummary.length > 0 ? activeSummary : summary;

  let winnerIds: string[];
  if (explicitWinnerIds && explicitWinnerIds.length > 0) {
    winnerIds = explicitWinnerIds;
  } else if (state.battleHadCombat && pool.length > 0) {
    const best = pool[0]!;
    winnerIds = pool
      .filter(
        (s) =>
          s.isEliminated === best.isEliminated &&
          s.remainingHp === best.remainingHp &&
          s.aliveUnits === best.aliveUnits,
      )
      .map((s) => s.playerId);
  } else {
    const topScore = pool.length > 0 ? pool[0]!.score : 0;
    winnerIds = pool.filter((s) => s.score === topScore).map((s) => s.playerId);
  }

  const winnerNames = pool
    .filter((s) => winnerIds.includes(s.playerId))
    .map((s) => s.nickname)
    .join(', ');

  return {
    ...state,
    clockMs: currentClock,
    phase: 'GAME_OVER',
    phaseEndsAt: null,
    winnerIds,
    statusMessage:
      customMessage ??
      (winnerNames
        ? state.battleHadCombat
          ? `Savaş sona erdi! Zafer: ${winnerNames}`
          : `Ordu dizilimi tamamlandı! En güçlü krallık: ${winnerNames}`
        : 'Oyun tamamlandı!'),
  };
}

function getZoneRetreatPoint(zone: KingdomWarArenaZone | undefined): { x: number; y: number } {
  if (!zone) {
    return { x: KINGDOM_WAR_ARENA_WIDTH / 2, y: KINGDOM_WAR_ARENA_HEIGHT / 2 };
  }
  const cx = (zone.minX + zone.maxX) / 2;
  const cy = (zone.minY + zone.maxY) / 2;
  if (zone.slot === 'south') {
    return { x: cx, y: Math.min(ARENA_PLAYABLE_MAX_Y - 24, zone.maxY - 26) };
  }
  const rearX = zone.facingLeft
    ? Math.min(ARENA_PLAYABLE_MAX_X - 24, zone.maxX - 28)
    : Math.max(ARENA_PLAYABLE_MIN_X + 24, zone.minX + 28);
  return { x: rearX, y: cy };
}

function normalizeAlliancePair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function getAllianceComponent(state: KingdomWarGameState, playerId: string): string[] {
  const visited = new Set<string>([playerId]);
  const queue = [playerId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [a, b] of state.alliances) {
      if (a === cur && !visited.has(b)) {
        visited.add(b);
        queue.push(b);
      } else if (b === cur && !visited.has(a)) {
        visited.add(a);
        queue.push(a);
      }
    }
  }
  return Array.from(visited);
}

function arePlayersAllied(state: KingdomWarGameState, playerA: string, playerB: string): boolean {
  if (playerA === playerB) return true;
  if (state.alliances.length === 0) return false;
  return getAllianceComponent(state, playerA).includes(playerB);
}

function getAlliedPlayerIds(state: KingdomWarGameState, playerId: string): string[] {
  return getAllianceComponent(state, playerId).filter((id) => id !== playerId);
}

function clearMutualTargetsForAllies(
  kingdoms: Record<string, ServerKingdomState>,
  groupMembers: readonly string[],
): Record<string, ServerKingdomState> {
  const groupSet = new Set(groupMembers);
  const next = { ...kingdoms };
  for (const pid of groupMembers) {
    const k = next[pid];
    if (!k) continue;
    const nextOrders = { ...k.battleOrders };
    for (const uType of KINGDOM_WAR_UNIT_TYPES) {
      const cur = k.battleOrders[uType];
      nextOrders[uType] = {
        ...cur,
        targetPlayerId:
          cur.targetPlayerId && groupSet.has(cur.targetPlayerId) ? null : cur.targetPlayerId,
      };
    }
    const nextGroupOrders: Record<string, KingdomWarUnitOrderState> = {};
    for (const [gid, cur] of Object.entries(k.battleGroupOrders)) {
      nextGroupOrders[gid] = {
        ...cur,
        targetPlayerId:
          cur.targetPlayerId && groupSet.has(cur.targetPlayerId) ? null : cur.targetPlayerId,
      };
    }
    next[pid] = { ...k, battleOrders: nextOrders, battleGroupOrders: nextGroupOrders };
  }
  return next;
}

function acceptAllianceBetween(
  state: KingdomWarGameState,
  playerA: string,
  playerB: string,
  currentClock: number,
): GameActionResult<KingdomWarGameState> {
  const maxSize = getKingdomWarMaxAllianceSize(state.playerOrder.length);
  if (maxSize < 2) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_ACTION,
      message: 'İttifak yalnızca 3 veya daha fazla oyunculu maçlarda kurulabilir.',
    };
  }
  const compA = getAllianceComponent(state, playerA);
  if (compA.includes(playerB)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_ACTION,
      message: 'Bu krallıkla zaten müttefiksin.',
    };
  }
  const compB = getAllianceComponent(state, playerB);
  const merged = Array.from(new Set([...compA, ...compB]));
  if (merged.length > maxSize) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_ACTION,
      message: `İttifak en fazla ${maxSize} krallıktan oluşabilir.`,
    };
  }

  const pair = normalizeAlliancePair(playerA, playerB);
  const nextAlliances: Array<[string, string]> = [...state.alliances, pair];
  const nextKingdoms = clearMutualTargetsForAllies(state.kingdomsByPlayerId, merged);

  const tempState: KingdomWarGameState = {
    ...state,
    alliances: nextAlliances,
    kingdomsByPlayerId: nextKingdoms,
  };
  const nextProposals = state.allianceProposals.filter((prop) => {
    if (arePlayersAllied(tempState, prop.fromPlayerId, prop.toPlayerId)) return false;
    const gFrom = getAllianceComponent(tempState, prop.fromPlayerId);
    const gTo = getAllianceComponent(tempState, prop.toPlayerId);
    return gFrom.length + gTo.length <= maxSize;
  });

  const nameA = state.kingdomsByPlayerId[playerA]?.nickname ?? playerA;
  const nameB = state.kingdomsByPlayerId[playerB]?.nickname ?? playerB;
  const alertOut = appendAlert(
    state.recentAlerts,
    state.alertSeq,
    'alliance',
    `🤝 ${nameA} ve ${nameB} ittifak kurdu!`,
    currentClock,
  );
  const updated: KingdomWarGameState = {
    ...tempState,
    allianceProposals: nextProposals,
    recentAlerts: alertOut.alerts,
    alertSeq: alertOut.nextSeq,
    statusMessage: `🤝 ${nameA} ve ${nameB} ittifak kurdu!`,
  };

  if (updated.phase === 'BATTLE') {
    const surviving = updated.playerOrder.filter((pid) => {
      const k = updated.kingdomsByPlayerId[pid]!;
      return (
        !k.isRemoved &&
        !k.isEliminated &&
        updated.battleUnits.some((u) => u.ownerId === pid && u.hp > 0)
      );
    });
    const hasAnyHostile = surviving.some((x, idx) =>
      surviving.slice(idx + 1).some((y) => !arePlayersAllied(updated, x, y)),
    );
    if (!hasAnyHostile && surviving.length > 0) {
      const names = surviving
        .map((id) => updated.kingdomsByPlayerId[id]?.nickname ?? '')
        .filter(Boolean)
        .join(' & ');
      return {
        ok: true,
        state: finishGame(
          updated,
          currentClock,
          `🤝 İttifak zaferi! Ortak kazananlar: ${names}`,
          surviving,
        ),
      };
    }
  }

  return { ok: true, state: updated };
}

function enterBattlePhase(state: KingdomWarGameState, currentClock: number): KingdomWarGameState {
  const battleUnits: ServerBattleUnit[] = [];
  const activeArmies: string[] = [];
  const nextKingdoms: Record<string, ServerKingdomState> = {};

  for (const pid of state.playerOrder) {
    const k = state.kingdomsByPlayerId[pid]!;
    const hasActiveUnits = !k.isRemoved && !k.isSpectator && k.arenaUnits.length > 0;
    if (hasActiveUnits) {
      activeArmies.push(pid);
      const groupOrders: Record<string, KingdomWarUnitOrderState> = {};
      for (const u of k.arenaUnits) {
        const effectiveMaxHp = getEffectiveUnitMaxHp(u.unitType, k.kingdomId, Boolean(u.isElite));
        const groupId = u.groupId || `g-${u.unitType}-1`;
        if (!groupOrders[groupId]) {
          groupOrders[groupId] = { order: 'attack', targetPlayerId: null, moveTarget: null };
        }
        const initialFacingRad = facingDirToRad(u.facing ?? (u.facingLeft ? 'west' : 'east'));
        const initialX = Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, u.x));
        const initialY = Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, u.y));
        battleUnits.push({
          id: `${pid}:${u.id}`,
          ownerId: pid,
          factionColor: k.factionColor,
          unitType: u.unitType,
          groupId,
          isElite: u.isElite ? true : undefined,
          x: initialX,
          y: initialY,
          homeX: u.x,
          homeY: u.y,
          facingLeft: Math.cos(initialFacingRad) < 0,
          facingRad: initialFacingRad,
          hp: effectiveMaxHp,
          maxHp: effectiveMaxHp,
          attackCooldownMs: 0,
          state: 'idle',
          lastAttackSeq: 0,
          stuckMs: 0,
          lastX: initialX,
          lastY: initialY,
          waypointReached: false,
        });
      }
      nextKingdoms[pid] = {
        ...k,
        isEliminated: false,
        battleOrders: createDefaultBattleOrders(),
        battleGroupOrders: groupOrders,
        kills: 0,
        losses: 0,
      };
    } else {
      nextKingdoms[pid] = {
        ...k,
        isSpectator: true,
        isEliminated: true,
        battleOrders: createDefaultBattleOrders(),
        battleGroupOrders: {},
        kills: 0,
        losses: 0,
      };
    }
  }

  // Savaşmak için en az 2 düşman (müttefik olmayan) ordu yoksa doğrudan sonuç ekranına geç
  const hasHostileArmies = activeArmies.some((a, idx) =>
    activeArmies.slice(idx + 1).some((b) => !arePlayersAllied(state, a, b)),
  );
  if (activeArmies.length < 2 || !hasHostileArmies) {
    const winners = activeArmies.length > 0 ? activeArmies : undefined;
    const winnerNames = (winners ?? [])
      .map((id) => state.kingdomsByPlayerId[id]?.nickname ?? '')
      .filter(Boolean)
      .join(' & ');
    return finishGame(
      {
        ...state,
        kingdomsByPlayerId: nextKingdoms,
        battleUnits,
        battleProjectiles: [],
        battleDeaths: [],
        battleHeals: [],
        battleHadCombat: false,
      },
      currentClock,
      winners && winners.length > 1
        ? `🤝 Tüm aktif ordular müttefik olduğu için ortak zafer: ${winnerNames}`
        : winnerNames
          ? `Rakip ordu olmadığı için ${winnerNames} doğrudan kazandı!`
          : 'Savaşacak ordu bulunmadığı için oyun tamamlandı.',
      winners,
    );
  }

  const startAlert = appendAlert(
    state.recentAlerts,
    state.alertSeq,
    'battle_start',
    '⚔️ Savaş başladı! Orduna emir ver.',
    currentClock,
  );

  return {
    ...state,
    clockMs: currentClock,
    phase: 'BATTLE',
    phaseEndsAt: currentClock + KINGDOM_WAR_BATTLE_DURATION_MS,
    kingdomsByPlayerId: nextKingdoms,
    battleUnits,
    battleProjectiles: [],
    battleDeaths: [],
    battleHeals: [],
    recentAlerts: startAlert.alerts,
    alertSeq: startAlert.nextSeq,
    projectileSeq: 0,
    deathSeq: 0,
    healSeq: 0,
    battleHadCombat: true,
    statusMessage: 'Savaş başladı! Orduna Saldır, Savun veya Geri Çekil emri ver.',
  };
}

function advanceBattle(
  state: KingdomWarGameState,
  dtMs: number,
  nextClock: number,
): KingdomWarGameState {
  const dtSec = dtMs / 1000;
  const units = state.battleUnits.map((u) => ({
    ...u,
    lastX: u.x,
    lastY: u.y,
    attackCooldownMs: u.attackCooldownMs > 0 ? u.attackCooldownMs - dtMs : 0,
  }));

  const zoneByPlayerId = new Map<string, KingdomWarArenaZone>();
  for (const z of state.arena?.zones ?? []) {
    zoneByPlayerId.set(z.playerId, z);
  }

  const pendingHits: Array<{
    attackerIdx: number;
    targetIdx: number;
    damage: number;
    isRanged: boolean;
  }> = [];
  const pendingHeals: Array<{
    healerIdx: number;
    targetIdx: number;
    amount: number;
  }> = [];

  const unitCount = units.length;
  const pendingDamage = new Float64Array(unitCount);

  for (let i = 0; i < unitCount; i += 1) {
    const u = units[i]!;
    if (u.hp <= 0) continue;

    const owner = state.kingdomsByPlayerId[u.ownerId];
    const ownerKingdomId = owner?.kingdomId ?? 'merchant';
    const ownerTechs = owner?.researchedTechs ?? [];
    const orderState = owner?.battleGroupOrders[u.groupId] ??
      owner?.battleOrders[u.unitType] ?? {
        order: 'attack',
        targetPlayerId: null,
        moveTarget: null,
      };
    const spec = KINGDOM_WAR_UNIT_SPECS[u.unitType];
    const onHill = isPointOnArenaHill(u.x, u.y);
    const inForest = isPointInArenaForest(u.x, u.y);
    const baseRangePx = getEffectiveUnitAttackRange(u.unitType, ownerKingdomId, ownerTechs);
    const effectiveRangePx =
      u.unitType === 'archer' && onHill
        ? Math.round((baseRangePx * (100 + KINGDOM_WAR_HILL_ARCHER_RANGE_BONUS_PCT)) / 100)
        : baseRangePx;
    const rangeSq = effectiveRangePx * effectiveRangePx;
    const terrainSpeedMul = inForest ? KINGDOM_WAR_FOREST_SPEED_MULTIPLIER : 1;

    const moveToward = (tx: number, ty: number, speedMul = 1) => {
      const dx = tx - u.x;
      const dy = ty - u.y;
      const dist = Math.hypot(dx, dy);
      const step = spec.moveSpeedPxPerSec * speedMul * terrainSpeedMul * dtSec;
      u.attackCooldownMs = Math.max(0, u.attackCooldownMs);
      if (dist <= 4) {
        u.state = 'idle';
        return;
      }
      // Yolu tıkanan asker (stuckMs >= 250ms) takım arkadaşının arkasında durmak yerine kanattan dolanır
      let dirX = dx / dist;
      let dirY = dy / dist;
      let move = Math.min(dist, step);
      if (u.stuckMs >= 250 && dist > 18) {
        const flankSign = (i + Math.floor(u.stuckMs / 500)) % 2 === 0 ? 1 : -1;
        const flankAngle = flankSign * (Math.PI * 0.42);
        const cosA = Math.cos(flankAngle);
        const sinA = Math.sin(flankAngle);
        const rx = dirX * cosA - dirY * sinA;
        const ry = dirX * sinA + dirY * cosA;
        dirX = rx;
        dirY = ry;
        move = step * 1.12;
      }
      let nextX = Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, u.x + dirX * move));
      let nextY = Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, u.y + dirY * move));
      // Geçilemez göl engeli: göle çarpan asker gölün en yakın açık kenarından etrafını dolanır
      if (isPointInArenaLake(nextX, nextY, 18)) {
        const pushed = pushPointOutOfArenaLakes(nextX, nextY, 18);
        if (pushed.hitLake) {
          const lake = pushed.hitLake;
          const lakeCy = (lake.minY + lake.maxY) / 2;
          const lakeCx = (lake.minX + lake.maxX) / 2;
          // Yatay geçiş engellendiyse kuzey/güney kıyısından, dikey engellendiyse batı/doğu kıyısından dolan
          if (Math.abs(dirX) >= Math.abs(dirY)) {
            const goSouth = ty >= lakeCy || (Math.abs(ty - lakeCy) < 40 && u.y >= lakeCy);
            const detourDirY = goSouth ? 1 : -1;
            nextX = u.x + dirX * move * 0.25;
            nextY = u.y + detourDirY * move * 1.05;
          } else {
            const goEast = tx >= lakeCx || (Math.abs(tx - lakeCx) < 40 && u.x >= lakeCx);
            const detourDirX = goEast ? 1 : -1;
            nextX = u.x + detourDirX * move * 1.05;
            nextY = u.y + dirY * move * 0.25;
          }
          const finalPos = pushPointOutOfArenaLakes(
            Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, nextX)),
            Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, nextY)),
            18,
          );
          nextX = finalPos.x;
          nextY = finalPos.y;
          dirX = nextX - u.x;
          dirY = nextY - u.y;
        }
      }
      u.x = Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, nextX));
      u.y = Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, nextY));
      u.facingRad = Math.atan2(dirY, dirX);
      u.facingLeft = Math.cos(u.facingRad) < 0;
      u.state = 'moving';
    };

    // KEŞİŞ (İYİLEŞTİRİCİ) DAVRANIŞI: en yaralı dost birimi iyileştirir, düşmana saldırmaz
    if (spec.isHealer) {
      let bestAllyInRangeIdx = -1;
      let bestAllyInRangeRatio = 1;
      let nearestWoundedIdx = -1;
      let nearestWoundedDistSq = Infinity;
      let nearestFriendlyFighterIdx = -1;
      let nearestFriendlyFighterDistSq = Infinity;

      for (let j = 0; j < unitCount; j += 1) {
        if (i === j) continue;
        const other = units[j]!;
        if (other.hp <= 0 || !arePlayersAllied(state, u.ownerId, other.ownerId)) continue;
        const dx = other.x - u.x;
        const dy = other.y - u.y;
        const dSq = dx * dx + dy * dy;

        if (
          !KINGDOM_WAR_UNIT_SPECS[other.unitType].isHealer &&
          dSq < nearestFriendlyFighterDistSq
        ) {
          nearestFriendlyFighterDistSq = dSq;
          nearestFriendlyFighterIdx = j;
        }
        if (other.hp < other.maxHp) {
          const hpRatio = other.hp / Math.max(1, other.maxHp);
          if (dSq <= rangeSq && hpRatio < bestAllyInRangeRatio) {
            bestAllyInRangeRatio = hpRatio;
            bestAllyInRangeIdx = j;
          }
          if (dSq < nearestWoundedDistSq) {
            nearestWoundedDistSq = dSq;
            nearestWoundedIdx = j;
          }
        }
      }

      const castHeal = (tIdx: number) => {
        const target = units[tIdx]!;
        u.facingRad = Math.atan2(target.y - u.y, target.x - u.x);
        u.facingLeft = Math.cos(u.facingRad) < 0;
        u.state = 'attacking';
        if (u.attackCooldownMs <= 0) {
          u.attackCooldownMs = Math.max(0, u.attackCooldownMs + spec.attackCooldownMs);
          u.lastAttackSeq += 1;
          pendingHeals.push({
            healerIdx: i,
            targetIdx: tIdx,
            amount: spec.healAmount,
          });
        }
      };

      if (orderState.order === 'retreat') {
        const retreatPt = getZoneRetreatPoint(zoneByPlayerId.get(u.ownerId));
        if (Math.hypot(retreatPt.x - u.x, retreatPt.y - u.y) > 36) {
          moveToward(retreatPt.x, retreatPt.y, 1.12);
        } else if (bestAllyInRangeIdx >= 0) {
          castHeal(bestAllyInRangeIdx);
        } else {
          u.state = 'idle';
        }
      } else if (bestAllyInRangeIdx >= 0) {
        castHeal(bestAllyInRangeIdx);
      } else if (orderState.order === 'defend') {
        const distFromHome = Math.hypot(u.x - u.homeX, u.y - u.homeY);
        if (nearestWoundedIdx >= 0 && distFromHome < 150) {
          const target = units[nearestWoundedIdx]!;
          moveToward(target.x, target.y, 0.95);
        } else if (distFromHome > 18) {
          moveToward(u.homeX, u.homeY, 0.95);
        } else {
          u.state = 'idle';
        }
      } else if (nearestWoundedIdx >= 0) {
        const target = units[nearestWoundedIdx]!;
        moveToward(target.x, target.y, 1);
      } else if (nearestFriendlyFighterIdx >= 0) {
        const ally = units[nearestFriendlyFighterIdx]!;
        if (nearestFriendlyFighterDistSq > 72 * 72) {
          moveToward(ally.x, ally.y, 0.96);
        } else {
          // Dost savaşçının yanında hafifçe pozisyon al (düşman varken hareketsiz kalma)
          const orbitAngle = (nextClock / 700 + i * 1.3) % (Math.PI * 2);
          moveToward(ally.x + Math.cos(orbitAngle) * 52, ally.y + Math.sin(orbitAngle) * 42, 0.72);
        }
      } else {
        // Savaşçı dost kalmadıysa yakın düşmana öz-savunma asası vurur (keşiş-keşiş kilitlenmesini önler)
        let nearestEnemyIdx = -1;
        let nearestEnemyDistSq = Infinity;
        for (let j = 0; j < unitCount; j += 1) {
          const other = units[j]!;
          if (other.hp <= 0 || arePlayersAllied(state, u.ownerId, other.ownerId)) continue;
          const dSq = (other.x - u.x) ** 2 + (other.y - u.y) ** 2;
          if (dSq < nearestEnemyDistSq) {
            nearestEnemyDistSq = dSq;
            nearestEnemyIdx = j;
          }
        }
        if (nearestEnemyIdx >= 0) {
          const enemy = units[nearestEnemyIdx]!;
          if (nearestEnemyDistSq <= 54 * 54) {
            u.facingRad = Math.atan2(enemy.y - u.y, enemy.x - u.x);
            u.facingLeft = Math.cos(u.facingRad) < 0;
            u.state = 'attacking';
            if (u.attackCooldownMs <= 0) {
              u.attackCooldownMs = Math.max(0, u.attackCooldownMs + spec.attackCooldownMs);
              u.lastAttackSeq += 1;
              pendingDamage[nearestEnemyIdx] = (pendingDamage[nearestEnemyIdx] ?? 0) + 3;
              pendingHits.push({
                attackerIdx: i,
                targetIdx: nearestEnemyIdx,
                damage: 3,
                isRanged: false,
              });
            }
          } else {
            moveToward(enemy.x, enemy.y, 0.95);
          }
        } else {
          u.state = 'idle';
        }
      }
      continue;
    }

    // Hedef düşman birimini seç:
    // 1) Öncelikli hedef oyuncu varsa onun birimleri tercih edilir.
    // 2) Menzil içinde zaten bu tick'te ölmeye mahkum olmayan (overkill önleyen) en yakın düşman tercih edilir.
    // 3) Yakın dövüşte tek düşmana yığılmayı önlemek için kalabalık hedefe mesafe cezası uygulanır.
    let prefAliveInRangeIdx = -1;
    let prefAliveInRangeDistSq = Infinity;
    let anyAliveInRangeIdx = -1;
    let anyAliveInRangeDistSq = Infinity;
    let preferredIdx = -1;
    let preferredScore = Infinity;
    let preferredDistSq = Infinity;
    let nearestIdx = -1;
    let nearestScore = Infinity;
    let nearestDistSq = Infinity;

    for (let j = 0; j < unitCount; j += 1) {
      if (i === j) continue;
      const other = units[j]!;
      if (other.hp <= 0 || arePlayersAllied(state, u.ownerId, other.ownerId)) continue;
      const dx = other.x - u.x;
      const dy = other.y - u.y;
      const dSq = dx * dx + dy * dy;
      const notDoomed = other.hp - pendingDamage[j]! > 0;
      const isPreferred =
        orderState.targetPlayerId !== null && other.ownerId === orderState.targetPlayerId;

      if (dSq <= rangeSq && notDoomed) {
        if (dSq < anyAliveInRangeDistSq) {
          anyAliveInRangeDistSq = dSq;
          anyAliveInRangeIdx = j;
        }
        if (isPreferred && dSq < prefAliveInRangeDistSq) {
          prefAliveInRangeDistSq = dSq;
          prefAliveInRangeIdx = j;
        }
      }

      // Menzil dışı kovalamacada takılı kalan yakın dövüşçüler kalabalık hedefler yerine boş düşmana yayılır
      let crowdPenalty = 0;
      if (!spec.isRanged && u.stuckMs >= 250 && dSq > rangeSq) {
        for (let k = 0; k < unitCount; k += 1) {
          if (k === i || k === j) continue;
          const mate = units[k]!;
          if (mate.hp <= 0 || mate.ownerId !== u.ownerId) continue;
          const mdx = mate.x - other.x;
          const mdy = mate.y - other.y;
          if (mdx * mdx + mdy * mdy < 52 * 52) {
            crowdPenalty += 22;
          }
        }
      }
      const dist = Math.sqrt(dSq);
      const score = dist + crowdPenalty + (notDoomed ? 0 : 180);

      if (score < nearestScore) {
        nearestScore = score;
        nearestDistSq = dSq;
        nearestIdx = j;
      }
      if (isPreferred && score < preferredScore) {
        preferredScore = score;
        preferredDistSq = dSq;
        preferredIdx = j;
      }
    }

    let targetIdx: number;
    let targetDistSq: number;
    if (prefAliveInRangeIdx >= 0) {
      targetIdx = prefAliveInRangeIdx;
      targetDistSq = prefAliveInRangeDistSq;
    } else if (preferredIdx >= 0) {
      targetIdx = preferredIdx;
      targetDistSq = preferredDistSq;
    } else if (anyAliveInRangeIdx >= 0) {
      targetIdx = anyAliveInRangeIdx;
      targetDistSq = anyAliveInRangeDistSq;
    } else {
      targetIdx = nearestIdx;
      targetDistSq = nearestDistSq;
    }
    const targetDist = targetIdx >= 0 ? Math.sqrt(targetDistSq) : Infinity;

    const attackUnit = (tIdx: number) => {
      const target = units[tIdx]!;
      u.facingRad = Math.atan2(target.y - u.y, target.x - u.x);
      u.facingLeft = Math.cos(u.facingRad) < 0;
      u.state = 'attacking';
      if (u.attackCooldownMs <= 0) {
        const mult = getKingdomWarDamageMultiplier(u.unitType, target.unitType);
        const targetOwner = state.kingdomsByPlayerId[target.ownerId];
        const targetOrder =
          targetOwner?.battleGroupOrders[target.groupId]?.order ??
          targetOwner?.battleOrders[target.unitType]?.order;
        const defendMul = targetOrder === 'defend' ? KINGDOM_WAR_DEFEND_DAMAGE_MULTIPLIER : 1;
        const armorMul = getEffectiveArmorMultiplier(
          targetOwner?.researchedTechs ?? [],
          targetOwner?.kingdomId,
        );
        const directional = computeDirectionalDamageMultiplier(
          target.facingRad,
          target.x,
          target.y,
          u.x,
          u.y,
        );
        const hillDmgMul =
          u.unitType === 'archer' && onHill
            ? (100 + KINGDOM_WAR_HILL_ARCHER_DAMAGE_BONUS_PCT) / 100
            : 1;
        const forestCoverMul =
          spec.isRanged && isPointInArenaForest(target.x, target.y)
            ? KINGDOM_WAR_FOREST_ARROW_DAMAGE_MULTIPLIER
            : 1;
        const baseDmg = getEffectiveUnitAttackDamage(
          u.unitType,
          ownerKingdomId,
          ownerTechs,
          Boolean(u.isElite),
        );
        const rawDamage =
          baseDmg *
          mult *
          defendMul *
          armorMul *
          directional.multiplier *
          hillDmgMul *
          forestCoverMul;
        const damage = Math.max(0.5, Number(rawDamage.toFixed(2)));
        u.attackCooldownMs = Math.max(0, u.attackCooldownMs + spec.attackCooldownMs);
        u.lastAttackSeq += 1;
        pendingDamage[tIdx] = (pendingDamage[tIdx] ?? 0) + damage;
        pendingHits.push({
          attackerIdx: i,
          targetIdx: tIdx,
          damage,
          isRanged: spec.isRanged,
        });
      }
    };

    const waypoint = orderState.moveTarget ?? null;
    if (orderState.order === 'retreat') {
      const retreatPt = waypoint ?? getZoneRetreatPoint(zoneByPlayerId.get(u.ownerId));
      const distToRetreat = Math.hypot(retreatPt.x - u.x, retreatPt.y - u.y);
      if (distToRetreat > 36) {
        moveToward(retreatPt.x, retreatPt.y, 1.12);
      } else if (targetIdx >= 0 && targetDist <= effectiveRangePx) {
        attackUnit(targetIdx);
      } else {
        u.state = 'idle';
      }
    } else if (orderState.order === 'defend') {
      const anchorX = waypoint ? waypoint.x : u.homeX;
      const anchorY = waypoint ? waypoint.y : u.homeY;
      const aggroRange = spec.isRanged ? effectiveRangePx + 90 : 280;
      const distFromAnchor = Math.hypot(u.x - anchorX, u.y - anchorY);
      if (waypoint && distFromAnchor > 44) {
        moveToward(anchorX, anchorY, 1.0);
      } else if (targetIdx >= 0 && targetDist <= effectiveRangePx) {
        attackUnit(targetIdx);
      } else if (targetIdx >= 0 && targetDist <= aggroRange && distFromAnchor < 140) {
        const target = units[targetIdx]!;
        moveToward(target.x, target.y, 0.92);
      } else if (distFromAnchor > 18) {
        moveToward(anchorX, anchorY, 0.95);
      } else {
        u.state = 'idle';
      }
    } else {
      // 'attack' (isteğe bağlı kanat/tepe hareket hedefi destekli; hedefe ulaşınca düşman takibine geçer)
      if (waypoint && !u.waypointReached) {
        if (Math.hypot(waypoint.x - u.x, waypoint.y - u.y) <= 56) {
          u.waypointReached = true;
        }
      }
      if (waypoint && !u.waypointReached) {
        if (targetIdx >= 0 && targetDist <= Math.min(effectiveRangePx, 120)) {
          u.waypointReached = true;
          attackUnit(targetIdx);
        } else {
          moveToward(waypoint.x, waypoint.y, 1);
        }
      } else if (targetIdx >= 0) {
        const target = units[targetIdx]!;
        if (targetDist <= effectiveRangePx) {
          attackUnit(targetIdx);
        } else {
          moveToward(target.x, target.y, 1);
        }
      } else {
        u.state = 'idle';
      }
    }
  }

  // Yumuşak birim ayrıştırma (askerler üst üste tek piksele yığılmasın)
  const sepMinDist = 18;
  const sepMinSq = sepMinDist * sepMinDist;
  for (let i = 0; i < unitCount; i += 1) {
    const a = units[i]!;
    if (a.hp <= 0) continue;
    let pushX = 0;
    let pushY = 0;
    for (let j = i + 1; j < unitCount; j += 1) {
      const b = units[j]!;
      if (b.hp <= 0) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.01 && dSq < sepMinSq) {
        const d = Math.sqrt(dSq);
        const force = (sepMinDist - d) * 0.22;
        const nx = (dx / d) * force;
        const ny = (dy / d) * force;
        pushX += nx;
        pushY += ny;
        b.x = Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, b.x - nx));
        b.y = Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, b.y - ny));
      }
    }
    a.x = Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, a.x + pushX));
    a.y = Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, a.y + pushY));
  }

  // Ayrıştırma sonrası gerçek yer değiştirmeyi ölç: yolu tıkanan asker sonraki tick'te kanattan dolansın
  for (let i = 0; i < unitCount; i += 1) {
    const u = units[i]!;
    if (u.hp <= 0) continue;
    if (u.state === 'moving') {
      const moved = Math.hypot(u.x - u.lastX, u.y - u.lastY);
      u.stuckMs = moved < 3.5 ? u.stuckMs + dtMs : 0;
    } else {
      u.stuckMs = 0;
    }
  }

  // Eşzamanlı hasar uygulama, iyileştirmeler, oklar ve ölüm olayları
  let projectileSeq = state.projectileSeq;
  let deathSeq = state.deathSeq;
  let healSeq = state.healSeq;
  const nextProjectiles = state.battleProjectiles.filter(
    (p) => nextClock - p.launchedAt < PROJECTILE_TTL_MS,
  );
  const nextDeaths = state.battleDeaths.filter((d) => nextClock - d.at < DEATH_EVENT_TTL_MS);
  const nextHeals = state.battleHeals.filter((h) => nextClock - h.at < HEAL_EVENT_TTL_MS);

  const killDeltaByPlayer = new Map<string, number>();
  const lossDeltaByPlayer = new Map<string, number>();
  const damagedPlayers = new Set<string>();

  // Keşiş iyileştirmeleri önce uygulanır (hayattaki dostlara)
  for (const heal of pendingHeals) {
    const healer = units[heal.healerIdx]!;
    const target = units[heal.targetIdx]!;
    if (healer.hp <= 0 || target.hp <= 0 || target.hp >= target.maxHp) continue;
    const applied = Math.min(target.maxHp - target.hp, heal.amount);
    if (applied <= 0) continue;
    target.hp += applied;
    healSeq += 1;
    nextHeals.push({
      id: `heal-${healSeq}`,
      ownerId: healer.ownerId,
      factionColor: healer.factionColor,
      x: Math.round(target.x),
      y: Math.round(target.y),
      amount: applied,
      at: nextClock,
    });
  }

  for (const hit of pendingHits) {
    const attacker = units[hit.attackerIdx]!;
    const target = units[hit.targetIdx]!;
    if (hit.isRanged) {
      projectileSeq += 1;
      nextProjectiles.push({
        id: `proj-${projectileSeq}`,
        ownerId: attacker.ownerId,
        factionColor: attacker.factionColor,
        fromX: Math.round(attacker.x),
        fromY: Math.round(attacker.y - 16),
        toX: Math.round(target.x),
        toY: Math.round(target.y - 12),
        launchedAt: nextClock,
      });
    }
    if (target.hp <= 0) continue;
    target.hp = Math.max(0, target.hp - hit.damage);
    damagedPlayers.add(target.ownerId);
    if (target.hp <= 0) {
      deathSeq += 1;
      nextDeaths.push({
        id: `death-${deathSeq}`,
        ownerId: target.ownerId,
        factionColor: target.factionColor,
        unitType: target.unitType,
        x: Math.round(target.x),
        y: Math.round(target.y),
        at: nextClock,
      });
      killDeltaByPlayer.set(attacker.ownerId, (killDeltaByPlayer.get(attacker.ownerId) ?? 0) + 1);
      lossDeltaByPlayer.set(target.ownerId, (lossDeltaByPlayer.get(target.ownerId) ?? 0) + 1);
    }
  }

  const aliveUnits = units.filter((u) => u.hp > 0);
  const aliveCountByPlayer = new Map<string, number>();
  for (const u of aliveUnits) {
    aliveCountByPlayer.set(u.ownerId, (aliveCountByPlayer.get(u.ownerId) ?? 0) + 1);
  }

  let statusMessage = state.statusMessage;
  let recentAlerts = state.recentAlerts.filter((a) => nextClock - a.at < ALERT_TTL_MS);
  let alertSeq = state.alertSeq;
  const nextKingdoms: Record<string, ServerKingdomState> = {};
  const survivingPlayers: string[] = [];

  for (const pid of state.playerOrder) {
    const k = state.kingdomsByPlayerId[pid]!;
    const alive = aliveCountByPlayer.get(pid) ?? 0;
    const kills = k.kills + (killDeltaByPlayer.get(pid) ?? 0);
    const losses = k.losses + (lossDeltaByPlayer.get(pid) ?? 0);
    const tookHit = damagedPlayers.has(pid);
    const nextDamagedAt =
      tookHit &&
      (k.lastDamagedAt === null || nextClock - k.lastDamagedAt >= UNDER_ATTACK_COOLDOWN_MS)
        ? nextClock
        : k.lastDamagedAt;

    if (!k.isEliminated && alive === 0) {
      statusMessage = `${k.nickname} elendi!`;
      const elimAlert = appendAlert(
        recentAlerts,
        alertSeq,
        'eliminated',
        `💀 ${k.nickname} elendi!`,
        nextClock,
      );
      recentAlerts = elimAlert.alerts;
      alertSeq = elimAlert.nextSeq;
      nextKingdoms[pid] = {
        ...k,
        kills,
        losses,
        lastDamagedAt: nextDamagedAt,
        isEliminated: true,
        isSpectator: true,
      };
    } else {
      if (alive > 0 && !k.isRemoved) {
        survivingPlayers.push(pid);
      }
      nextKingdoms[pid] = {
        ...k,
        kills,
        losses,
        lastDamagedAt: nextDamagedAt,
      };
    }
  }

  const updated: KingdomWarGameState = {
    ...state,
    clockMs: nextClock,
    kingdomsByPlayerId: nextKingdoms,
    battleUnits: aliveUnits,
    battleProjectiles: nextProjectiles.slice(-48),
    battleDeaths: nextDeaths.slice(-48),
    battleHeals: nextHeals.slice(-32),
    recentAlerts,
    alertSeq,
    projectileSeq,
    deathSeq,
    healSeq,
    statusMessage,
  };

  // Kalan düşman tarafları kontrol et
  const hasAnyHostilePair = survivingPlayers.some((a, idx) =>
    survivingPlayers.slice(idx + 1).some((b) => !arePlayersAllied(updated, a, b)),
  );

  if (!hasAnyHostilePair) {
    const winners = survivingPlayers.length > 0 ? survivingPlayers : undefined;
    const names = (winners ?? [])
      .map((id) => updated.kingdomsByPlayerId[id]?.nickname ?? '')
      .filter(Boolean)
      .join(' & ');
    return finishGame(
      updated,
      nextClock,
      names ? `Savaş bitti! Zafer: ${names}` : 'Tüm ordular yok oldu, savaş berabere bitti!',
      winners,
    );
  }

  if (state.phaseEndsAt !== null && nextClock >= state.phaseEndsAt) {
    const summary = buildFinalSummary(updated);
    const top = summary[0];
    const winners = top
      ? summary
          .filter(
            (s) =>
              s.isEliminated === top.isEliminated &&
              s.remainingHp === top.remainingHp &&
              s.aliveUnits === top.aliveUnits,
          )
          .map((s) => s.playerId)
      : undefined;
    const names = (winners ?? [])
      .map((id) => updated.kingdomsByPlayerId[id]?.nickname ?? '')
      .filter(Boolean)
      .join(' & ');
    return finishGame(
      updated,
      nextClock,
      names
        ? `5 dakikalık savaş süresi doldu! Kalan cana göre zafer: ${names}`
        : 'Savaş süresi doldu!',
      winners,
    );
  }

  return updated;
}

function enterFormationPhase(
  state: KingdomWarGameState,
  currentClock: number,
): KingdomWarGameState {
  const zones = buildArenaZonesForPlayers(
    state.playerOrder.map((pid) => {
      const k = state.kingdomsByPlayerId[pid]!;
      return {
        playerId: k.playerId,
        nickname: k.nickname,
        factionColor: k.factionColor,
      };
    }),
  );
  const zoneByPlayerId = new Map(zones.map((z) => [z.playerId, z]));

  const nextKingdoms: Record<string, ServerKingdomState> = {};
  let activeArmies = 0;

  for (const pid of state.playerOrder) {
    const k = state.kingdomsByPlayerId[pid]!;
    const zone = zoneByPlayerId.get(pid);
    const hasArmy = !k.isRemoved && k.soldiers.length > 0 && zone !== undefined;

    if (!hasArmy) {
      nextKingdoms[pid] = {
        ...k,
        trainingQueue: [],
        barracksQueue: [],
        townHallUpgrade: null,
        economyBuild: null,
        activeTechResearch: null,
        isSpectator: true,
        formationReady: true,
        activePreset: null,
        arenaUnits: [],
      };
    } else {
      activeArmies += 1;
      nextKingdoms[pid] = {
        ...k,
        trainingQueue: [],
        barracksQueue: [],
        townHallUpgrade: null,
        economyBuild: null,
        activeTechResearch: null,
        isSpectator: false,
        formationReady: false,
        activePreset: 'balanced',
        arenaUnits: buildPresetArenaUnits(pid, k.kingdomId, k.soldiers, zone, 'balanced'),
      };
    }
  }

  const arena: KingdomWarArenaPublic = {
    width: KINGDOM_WAR_ARENA_WIDTH,
    height: KINGDOM_WAR_ARENA_HEIGHT,
    zones,
  };

  const withArena: KingdomWarGameState = {
    ...state,
    clockMs: currentClock,
    phase: 'FORMATION',
    phaseEndsAt: currentClock + state.formationDurationSeconds * 1000,
    kingdomsByPlayerId: nextKingdoms,
    arena,
    statusMessage: 'Ordu dizilimi başladı! Birimlerini bölgende yerleştir ve Hazırım de.',
  };

  // Hiçbir oyuncunun askeri yoksa dizilim fazını atla
  if (activeArmies === 0) {
    return finishGame(
      withArena,
      currentClock,
      'Hiçbir krallık asker üretmediği için hazırlık puanlarıyla oyun tamamlandı.',
    );
  }

  return withArena;
}

export function createKingdomWarGame(
  deps: PartyPackDeps = {},
): GameModule<
  KingdomWarGameState,
  KingdomWarPublicState,
  KingdomWarPrivateState,
  KingdomWarAction,
  KingdomWarSettings
> {
  const now = resolveNow(deps);

  return {
    id: KINGDOM_WAR_GAME_ID,
    name: 'Krallıkların Savaşı',
    description:
      '2–4 oyuncu hazırlıkta ekonomini büyüt, ortak arenada ordunu diz, 3 dakikalık gerçek zamanlı savaşta emirler ver ve 3+ oyuncuda ittifaklarla kazan!',
    minPlayers: KINGDOM_WAR_MIN_PLAYERS,
    maxPlayers: KINGDOM_WAR_MAX_PLAYERS,
    minPlayersToContinue: KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE,
    tickIntervalMs: 250,
    actionSchema: kingdomWarActionSchema,
    settingsSchema: kingdomWarSettingsSchema,

    validateSettings(_players: GamePlayerInfo[], settings: KingdomWarSettings): string | null {
      const parsed = kingdomWarSettingsSchema.safeParse(settings);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? 'Krallıkların Savaşı ayarları geçersiz.';
      }
      if (parsed.data.matchMode === 'dev2m' && process.env.NODE_ENV === 'production') {
        return '2 dakikalık test modu yalnızca yerel geliştirme ortamında kullanılabilir.';
      }
      return null;
    },

    createInitialState(players: GamePlayerInfo[], rawSettings?: unknown): KingdomWarGameState {
      const parsed = kingdomWarSettingsSchema.safeParse(rawSettings ?? {});
      const settings: KingdomWarSettings = parsed.success
        ? parsed.data
        : kingdomWarSettingsSchema.parse({});
      const allowDevModes = process.env.NODE_ENV !== 'production';
      const matchCfg = resolveKingdomWarMatchConfig(settings, { allowDevModes });
      const baseClock = now();
      const kingdomsByPlayerId: Record<string, ServerKingdomState> = {};
      const playerOrder: string[] = [];

      players.forEach((p, idx) => {
        const factionColor = KINGDOM_WAR_FACTION_COLORS[idx % KINGDOM_WAR_FACTION_COLORS.length]!;
        const kingdomId: KingdomWarKingdomId =
          p.kingdomId ?? KINGDOM_WAR_KINGDOM_IDS[idx % KINGDOM_WAR_KINGDOM_IDS.length]!;
        kingdomsByPlayerId[p.id] = createInitialKingdom(
          p,
          factionColor,
          kingdomId,
          matchCfg.basePopulation,
          matchCfg.resourceNodeMultiplier,
          matchCfg.maxTechPicks,
        );
        playerOrder.push(p.id);
      });

      return {
        settings,
        matchMode: matchCfg.matchMode,
        prepDurationSeconds: matchCfg.prepDurationSeconds,
        formationDurationSeconds: matchCfg.formationDurationSeconds,
        basePopulation: matchCfg.basePopulation,
        phase: 'PREPARATION',
        clockMs: baseClock,
        phaseEndsAt: baseClock + matchCfg.prepDurationSeconds * 1000,
        playerOrder,
        kingdomsByPlayerId,
        arena: null,
        battleUnits: [],
        battleProjectiles: [],
        battleDeaths: [],
        battleHeals: [],
        alliances: [],
        allianceProposals: [],
        recentAlerts: [],
        alertSeq: 0,
        projectileSeq: 0,
        deathSeq: 0,
        healSeq: 0,
        battleHadCombat: false,
        winnerIds: [],
        statusMessage: 'Hazırlık başladı! Köylülerini kaynaklara ata ve kışladan ordunu kur.',
      };
    },

    handleAction(
      state: KingdomWarGameState,
      playerId: string,
      action: KingdomWarAction,
    ): GameActionResult<KingdomWarGameState> {
      const kingdom = state.kingdomsByPlayerId[playerId];
      if (!kingdom || kingdom.isRemoved) {
        return {
          ok: false,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Bu oyunda kayıtlı bir krallığın bulunamadı.',
        };
      }

      if (state.phase === 'GAME_OVER') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun sona erdiği için yeni komut verilemez.',
        };
      }

      // KEŞİF KOMUTU: Altınla gözcü gönderip rakibin anlık ordu bileşimini gör (PREPARATION & FORMATION)
      if (action.type === 'SCOUT_PLAYER') {
        if (state.phase !== 'PREPARATION' && state.phase !== 'FORMATION') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Keşif yalnızca hazırlık veya ordu dizilimi aşamasında yapılabilir.',
          };
        }
        if (action.targetPlayerId === playerId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kendi krallığına gözcü gönderemezsin.',
          };
        }
        const target = state.kingdomsByPlayerId[action.targetPlayerId];
        if (!target || target.isRemoved) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Seçilen krallık bulunamadı.',
          };
        }
        const currentClock = Math.max(state.clockMs, now());
        if (currentClock < kingdom.scoutCooldownEndsAt) {
          const waitSec = Math.ceil((kingdom.scoutCooldownEndsAt - currentClock) / 1000);
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Gözcülerin hazırlanıyor (${waitSec} sn bekle).`,
          };
        }
        if (unitsToWhole(kingdom.goldUnits) < KINGDOM_WAR_SCOUT_COST_GOLD) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Gözcü göndermek için ${KINGDOM_WAR_SCOUT_COST_GOLD} altın gerekli.`,
          };
        }
        const nextScoutSeq = kingdom.scoutSeq + 1;
        const report: KingdomWarScoutReport = {
          id: `scout-${nextScoutSeq}`,
          targetPlayerId: target.playerId,
          targetNickname: target.nickname,
          targetFactionColor: target.factionColor,
          targetKingdomId: target.kingdomId,
          scoutedAt: currentClock,
          townHallLevel: target.townHallLevel,
          totalSoldiers: target.soldiers.length,
          eliteCount: countEliteSoldiers(target.soldiers),
          unitCounts: computeUnitCounts(target.soldiers),
          researchedTechCount: target.researchedTechs.length,
        };
        const nextReports = [
          report,
          ...kingdom.scoutReports.filter((r) => r.targetPlayerId !== target.playerId),
        ].slice(0, 12);

        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          goldUnits: kingdom.goldUnits - KINGDOM_WAR_SCOUT_COST_GOLD * RESOURCE_SCALE,
          scoutReports: nextReports,
          scoutCooldownEndsAt: currentClock + KINGDOM_WAR_SCOUT_COOLDOWN_MS,
          scoutSeq: nextScoutSeq,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      // İTTİFAK KOMUTLARI (3+ oyuncu, FORMATION ve BATTLE fazlarında)
      if (
        action.type === 'PROPOSE_ALLIANCE' ||
        action.type === 'RESPOND_ALLIANCE' ||
        action.type === 'BREAK_ALLIANCE'
      ) {
        if (state.phase !== 'FORMATION' && state.phase !== 'BATTLE') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İttifak yalnızca ordu dizilimi veya savaş aşamasında yönetilebilir.',
          };
        }
        if (state.playerOrder.length < KINGDOM_WAR_MIN_PLAYERS_FOR_ALLIANCE) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İttifak yalnızca 3 veya daha fazla oyunculu maçlarda kurulabilir.',
          };
        }
        if (kingdom.isSpectator || kingdom.isEliminated) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İzleyici veya elenmiş krallık ittifak işlemi yapamaz.',
          };
        }

        const currentClock = Math.max(state.clockMs, now());

        if (action.type === 'PROPOSE_ALLIANCE') {
          if (action.targetPlayerId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendine ittifak teklif edemezsin.',
            };
          }
          const target = state.kingdomsByPlayerId[action.targetPlayerId];
          if (!target || target.isRemoved || target.isSpectator || target.isEliminated) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Seçilen krallık şu an ittifak kuramaz.',
            };
          }
          if (arePlayersAllied(state, playerId, action.targetPlayerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu krallıkla zaten müttefiksin.',
            };
          }
          const maxSize = getKingdomWarMaxAllianceSize(state.playerOrder.length);
          const mergedSize =
            getAllianceComponent(state, playerId).length +
            getAllianceComponent(state, action.targetPlayerId).length;
          if (mergedSize > maxSize) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `İttifak en fazla ${maxSize} krallıktan oluşabilir.`,
            };
          }
          const reverseExists = state.allianceProposals.some(
            (p) => p.fromPlayerId === action.targetPlayerId && p.toPlayerId === playerId,
          );
          if (reverseExists) {
            return acceptAllianceBetween(state, action.targetPlayerId, playerId, currentClock);
          }
          const alreadySent = state.allianceProposals.some(
            (p) => p.fromPlayerId === playerId && p.toPlayerId === action.targetPlayerId,
          );
          if (alreadySent) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu krallığa zaten bekleyen bir ittifak teklifin var.',
            };
          }

          return {
            ok: true,
            state: {
              ...state,
              allianceProposals: [
                ...state.allianceProposals,
                {
                  fromPlayerId: playerId,
                  toPlayerId: action.targetPlayerId,
                  createdAt: currentClock,
                },
              ],
            },
          };
        }

        if (action.type === 'RESPOND_ALLIANCE') {
          const propIdx = state.allianceProposals.findIndex(
            (p) => p.fromPlayerId === action.fromPlayerId && p.toPlayerId === playerId,
          );
          if (propIdx < 0) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yanıtlanacak bekleyen bir ittifak teklifi bulunamadı.',
            };
          }
          if (!action.accept) {
            const nextProposals = state.allianceProposals.filter((_, idx) => idx !== propIdx);
            return {
              ok: true,
              state: {
                ...state,
                allianceProposals: nextProposals,
              },
            };
          }
          const proposer = state.kingdomsByPlayerId[action.fromPlayerId];
          if (!proposer || proposer.isRemoved || proposer.isSpectator || proposer.isEliminated) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Teklif gönderen krallık artık oyunda değil.',
            };
          }
          return acceptAllianceBetween(state, action.fromPlayerId, playerId, currentClock);
        }

        // BREAK_ALLIANCE
        if (
          action.targetPlayerId === playerId ||
          !arePlayersAllied(state, playerId, action.targetPlayerId)
        ) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu krallıkla aktif bir ittifakın bulunmuyor.',
          };
        }
        const nextAlliances = state.alliances.filter(
          ([a, b]) =>
            !(
              (a === playerId && b === action.targetPlayerId) ||
              (b === playerId && a === action.targetPlayerId)
            ),
        );
        const targetName = state.kingdomsByPlayerId[action.targetPlayerId]?.nickname ?? '';
        const breakAlert = appendAlert(
          state.recentAlerts,
          state.alertSeq,
          'alliance',
          `💔 ${kingdom.nickname} – ${targetName} ittifakı bozuldu!`,
          currentClock,
        );
        return {
          ok: true,
          state: {
            ...state,
            alliances: nextAlliances,
            recentAlerts: breakAlert.alerts,
            alertSeq: breakAlert.nextSeq,
            statusMessage: `💔 ${kingdom.nickname} ile ${targetName} arasındaki ittifak bozuldu!`,
          },
        };
      }

      // 4. AŞAMA — SAVAŞ EMİR KOMUTLARI (Saldır / Savun / Geri Çekil + Hedef Seç)
      if (action.type === 'SET_BATTLE_ORDER') {
        if (state.phase !== 'BATTLE') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Savaş emirleri yalnızca savaş aşamasında verilebilir.',
          };
        }
        if (kingdom.isEliminated || kingdom.isSpectator) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Ordun elendiği için izleyici modundasın; emir veremezsin.',
          };
        }
        let resolvedTargetId: string | null = action.targetPlayerId ?? null;
        if (resolvedTargetId !== null) {
          if (resolvedTargetId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendi krallığını hedef seçemezsin.',
            };
          }
          const targetKingdom = state.kingdomsByPlayerId[resolvedTargetId];
          if (!targetKingdom || targetKingdom.isRemoved || targetKingdom.isEliminated) {
            resolvedTargetId = null;
          } else if (arePlayersAllied(state, playerId, resolvedTargetId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Müttefikine saldıramazsın.',
            };
          }
        }

        const clampedMoveTarget = action.moveTarget
          ? {
              x: Math.round(
                Math.max(ARENA_PLAYABLE_MIN_X, Math.min(ARENA_PLAYABLE_MAX_X, action.moveTarget.x)),
              ),
              y: Math.round(
                Math.max(ARENA_PLAYABLE_MIN_Y, Math.min(ARENA_PLAYABLE_MAX_Y, action.moveTarget.y)),
              ),
            }
          : action.moveTarget === null
            ? null
            : undefined;

        const nextOrders: KingdomWarBattleOrdersByType = {
          infantry: { ...kingdom.battleOrders.infantry },
          archer: { ...kingdom.battleOrders.archer },
          lancer: { ...kingdom.battleOrders.lancer },
          shieldbearer: { ...kingdom.battleOrders.shieldbearer },
          monk: { ...kingdom.battleOrders.monk },
        };
        const nextGroupOrders: Record<string, KingdomWarUnitOrderState> = {
          ...kingdom.battleGroupOrders,
        };

        const withOptionalMoveTarget = (
          order: KingdomWarUnitOrderState['order'],
          targetPlayerId: string | null,
          prevMove: { x: number; y: number } | null | undefined,
        ): KingdomWarUnitOrderState => {
          const nextMove = clampedMoveTarget !== undefined ? clampedMoveTarget : (prevMove ?? null);
          return nextMove
            ? { order, targetPlayerId, moveTarget: nextMove }
            : { order, targetPlayerId };
        };

        if (action.groupId) {
          const prevGroup = nextGroupOrders[action.groupId] ?? {
            order: 'attack' as const,
            targetPlayerId: null,
          };
          nextGroupOrders[action.groupId] = withOptionalMoveTarget(
            action.order,
            action.targetPlayerId !== undefined ? resolvedTargetId : prevGroup.targetPlayerId,
            prevGroup.moveTarget,
          );
        } else {
          const scopes: readonly KingdomWarUnitType[] =
            action.scope === 'all' ? KINGDOM_WAR_UNIT_TYPES : [action.scope];
          const scopeSet = new Set<KingdomWarUnitType>(scopes);
          for (const uType of scopes) {
            nextOrders[uType] = withOptionalMoveTarget(
              action.order,
              action.targetPlayerId !== undefined
                ? resolvedTargetId
                : nextOrders[uType].targetPlayerId,
              nextOrders[uType].moveTarget,
            );
          }
          // Kapsam dahilindeki tüm alt grupları da güncelle
          const knownGroups = new Set<string>(Object.keys(nextGroupOrders));
          for (const u of kingdom.arenaUnits) {
            if (scopeSet.has(u.unitType)) knownGroups.add(u.groupId);
          }
          for (const gid of knownGroups) {
            const sample = kingdom.arenaUnits.find((u) => u.groupId === gid);
            if (sample && !scopeSet.has(sample.unitType)) continue;
            const prevGroup = nextGroupOrders[gid] ?? {
              order: 'attack' as const,
              targetPlayerId: null,
            };
            nextGroupOrders[gid] = withOptionalMoveTarget(
              action.order,
              action.targetPlayerId !== undefined ? resolvedTargetId : prevGroup.targetPlayerId,
              prevGroup.moveTarget,
            );
          }
        }

        const nextBattleUnits =
          clampedMoveTarget !== undefined
            ? state.battleUnits.map((u) => {
                if (u.ownerId !== playerId) return u;
                const matches = action.groupId
                  ? u.groupId === action.groupId
                  : action.scope === 'all' || u.unitType === action.scope;
                return matches ? { ...u, waypointReached: false, stuckMs: 0 } : u;
              })
            : state.battleUnits;

        return {
          ok: true,
          state: {
            ...state,
            battleUnits: nextBattleUnits,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: {
                ...kingdom,
                battleOrders: nextOrders,
                battleGroupOrders: nextGroupOrders,
              },
            },
          },
        };
      }

      // 3. AŞAMA — ORTAK ARENA DİZİLİM KOMUTLARI
      if (
        action.type === 'PLACE_FORMATION_GROUP' ||
        action.type === 'SPLIT_FORMATION_GROUP' ||
        action.type === 'MERGE_FORMATION_GROUPS' ||
        action.type === 'SET_GROUP_FACING' ||
        action.type === 'APPLY_FORMATION_PRESET' ||
        action.type === 'SET_FORMATION_READY'
      ) {
        if (state.phase !== 'FORMATION') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu komut yalnızca ordu dizilimi aşamasında kullanılabilir.',
          };
        }
        if (kingdom.isSpectator) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Askerin olmadığı için izleyici modundasın; dizilim yapamazsın.',
          };
        }
        const zone = state.arena?.zones.find((z) => z.playerId === playerId);
        if (!zone) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Arena bölgen bulunamadı.',
          };
        }

        if (action.type === 'PLACE_FORMATION_GROUP') {
          if (!isPointInArenaZone(zone, action.x, action.y)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendi bölgene yerleştir.',
            };
          }
          const matchesTarget = (u: KingdomWarArenaUnit) =>
            action.groupId ? u.groupId === action.groupId : u.unitType === action.unitType;
          const groupUnits = kingdom.arenaUnits.filter(matchesTarget);
          if (groupUnits.length === 0) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu gruptan yerleştirilecek askerin yok.',
            };
          }
          const slots = computeFormationGroupPositions(zone, groupUnits.length, action.x, action.y);
          let groupCursor = 0;
          const nextUnits = kingdom.arenaUnits.map((u) => {
            if (!matchesTarget(u)) return u;
            const pos = slots[groupCursor] ?? { x: u.x, y: u.y };
            groupCursor += 1;
            return { ...u, x: pos.x, y: pos.y };
          });
          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: {
                  ...kingdom,
                  arenaUnits: nextUnits,
                  activePreset: null,
                  formationReady: false,
                },
              },
            },
          };
        }

        if (action.type === 'SPLIT_FORMATION_GROUP') {
          const existingGroups = computeFormationGroups(kingdom.arenaUnits);
          if (existingGroups.length >= KINGDOM_WAR_MAX_FORMATION_GROUPS) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `En fazla ${KINGDOM_WAR_MAX_FORMATION_GROUPS} grup oluşturabilirsin.`,
            };
          }
          const targetUnits = kingdom.arenaUnits.filter((u) => u.groupId === action.groupId);
          if (targetUnits.length < 2) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Grubu bölmek için en az 2 asker gerekli.',
            };
          }
          const unitType = targetUnits[0]!.unitType;
          const facing = targetUnits[0]!.facing;
          const usedIds = new Set(existingGroups.map((g) => g.id));
          let suffix = 2;
          while (usedIds.has(`g-${unitType}-${suffix}`)) {
            suffix += 1;
          }
          const newGroupId = `g-${unitType}-${suffix}`;
          const firstHalfCount = Math.ceil(targetUnits.length / 2);
          const secondHalfCount = targetUnits.length - firstHalfCount;

          const avgX = Math.round(
            targetUnits.reduce((sum, u) => sum + u.x, 0) / targetUnits.length,
          );
          const avgY = Math.round(
            targetUnits.reduce((sum, u) => sum + u.y, 0) / targetUnits.length,
          );
          const offsetY = Math.min(72, Math.max(44, Math.round((zone.maxY - zone.minY) * 0.16)));
          const anchor1Y = Math.max(zone.minY + 34, Math.min(zone.maxY - 34, avgY - offsetY));
          const anchor2Y = Math.max(zone.minY + 34, Math.min(zone.maxY - 34, avgY + offsetY));

          const slots1 = computeFormationGroupPositions(zone, firstHalfCount, avgX, anchor1Y);
          const slots2 = computeFormationGroupPositions(zone, secondHalfCount, avgX, anchor2Y);

          let seen = 0;
          const nextUnits = kingdom.arenaUnits.map((u) => {
            if (u.groupId !== action.groupId) return u;
            if (seen < firstHalfCount) {
              const pos = slots1[seen] ?? { x: u.x, y: u.y };
              seen += 1;
              return { ...u, x: pos.x, y: pos.y, facing };
            }
            const pos = slots2[seen - firstHalfCount] ?? { x: u.x, y: u.y };
            seen += 1;
            return { ...u, groupId: newGroupId, x: pos.x, y: pos.y, facing };
          });

          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: {
                  ...kingdom,
                  arenaUnits: nextUnits,
                  activePreset: null,
                  formationReady: false,
                },
              },
            },
          };
        }

        if (action.type === 'MERGE_FORMATION_GROUPS') {
          const sameType = kingdom.arenaUnits.filter((u) => u.unitType === action.unitType);
          if (sameType.length === 0) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Birleştirilecek birim bulunamadı.',
            };
          }
          const primaryGroupId = `g-${action.unitType}-1`;
          const facing = sameType[0]!.facing;
          const avgX = Math.round(sameType.reduce((s, u) => s + u.x, 0) / sameType.length);
          const avgY = Math.round(sameType.reduce((s, u) => s + u.y, 0) / sameType.length);
          const slots = computeFormationGroupPositions(zone, sameType.length, avgX, avgY);

          let cursor = 0;
          const nextUnits = kingdom.arenaUnits.map((u) => {
            if (u.unitType !== action.unitType) return u;
            const pos = slots[cursor] ?? { x: u.x, y: u.y };
            cursor += 1;
            return {
              ...u,
              groupId: primaryGroupId,
              facing,
              facingLeft: facing === 'west',
              x: pos.x,
              y: pos.y,
            };
          });

          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: {
                  ...kingdom,
                  arenaUnits: nextUnits,
                  activePreset: null,
                  formationReady: false,
                },
              },
            },
          };
        }

        if (action.type === 'SET_GROUP_FACING') {
          const hasGroup = kingdom.arenaUnits.some((u) => u.groupId === action.groupId);
          if (!hasGroup) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Cephe yönü değiştirilecek grup bulunamadı.',
            };
          }
          const nextUnits = kingdom.arenaUnits.map((u) =>
            u.groupId === action.groupId
              ? { ...u, facing: action.facing, facingLeft: action.facing === 'west' }
              : u,
          );
          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: {
                  ...kingdom,
                  arenaUnits: nextUnits,
                  formationReady: false,
                },
              },
            },
          };
        }

        if (action.type === 'APPLY_FORMATION_PRESET') {
          const nextUnits = buildPresetArenaUnits(
            playerId,
            kingdom.kingdomId,
            kingdom.soldiers,
            zone,
            action.preset,
          );
          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: {
                  ...kingdom,
                  arenaUnits: nextUnits,
                  activePreset: action.preset,
                  formationReady: false,
                },
              },
            },
          };
        }

        // SET_FORMATION_READY
        const nextState: KingdomWarGameState = {
          ...state,
          kingdomsByPlayerId: {
            ...state.kingdomsByPlayerId,
            [playerId]: {
              ...kingdom,
              formationReady: action.ready,
            },
          },
        };
        const { readyCount, activeCount } = getFormationCounts(nextState);
        if (activeCount > 0 && readyCount >= activeCount) {
          return {
            ok: true,
            state: enterBattlePhase(nextState, Math.max(nextState.clockMs, now())),
          };
        }
        return { ok: true, state: nextState };
      }

      if (state.phase !== 'PREPARATION') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Hazırlık süresi sona erdiği için ekonomi komutu verilemez.',
        };
      }

      if (action.type === 'ASSIGN_VILLAGER') {
        const idx = kingdom.villagers.findIndex((v) => v.id === action.villagerId);
        if (idx < 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Seçilen köylü bulunamadı.',
          };
        }
        if (action.task !== 'idle' && !pickNodeForTask(kingdom, action.task, action.nodeId)) {
          const resLabel =
            action.task === 'wood' ? 'odun' : action.task === 'gold' ? 'altın' : 'yiyecek';
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Tüm ${resLabel} kaynakları tükendi! Yeni kaynak alanı açabilirsin.`,
          };
        }
        const nextKingdom = assignVillagerToTask(kingdom, idx, action.task, action.nodeId);
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'ADJUST_TASK') {
        if (action.delta === 1) {
          const idleIdx = kingdom.villagers.findIndex((v) => v.task === 'idle');
          if (idleIdx < 0) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Boşta köylü yok. Başka görevden köylü azalt veya yeni köylü eğit.',
            };
          }
          if (!pickNodeForTask(kingdom, action.task)) {
            const resLabel =
              action.task === 'wood' ? 'odun' : action.task === 'gold' ? 'altın' : 'yiyecek';
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Tüm ${resLabel} kaynakları tükendi! Yeni kaynak alanı açabilirsin.`,
            };
          }
          const nextKingdom = assignVillagerToTask(kingdom, idleIdx, action.task);
          return {
            ok: true,
            state: {
              ...state,
              kingdomsByPlayerId: {
                ...state.kingdomsByPlayerId,
                [playerId]: nextKingdom,
              },
            },
          };
        }

        let targetIdx = -1;
        for (let i = kingdom.villagers.length - 1; i >= 0; i -= 1) {
          if (kingdom.villagers[i]!.task === action.task) {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx < 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu görevde atanmış köylü bulunmuyor.',
          };
        }
        const nextKingdom = assignVillagerToTask(kingdom, targetIdx, 'idle');
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'TRAIN_VILLAGER') {
        const pop = computePopulation(kingdom);
        if (pop.used >= pop.max) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Nüfus sınırına (${pop.max}) ulaşıldı.`,
          };
        }
        if (kingdom.trainingQueue.length >= KINGDOM_WAR_MAX_TRAIN_QUEUE) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Köylü eğitim kuyruğu dolu (en fazla ${KINGDOM_WAR_MAX_TRAIN_QUEUE}).`,
          };
        }
        if (unitsToWhole(kingdom.foodUnits) < KINGDOM_WAR_VILLAGER_COST_FOOD) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Yeni köylü için ${KINGDOM_WAR_VILLAGER_COST_FOOD} yiyecek gerekli.`,
          };
        }

        const nextSeq = kingdom.trainSeq + 1;
        const effectiveVillagerMs = getEffectiveVillagerTrainMs(kingdom.townHallLevel);
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits - KINGDOM_WAR_VILLAGER_COST_FOOD * RESOURCE_SCALE,
          trainSeq: nextSeq,
          trainingQueue: [
            ...kingdom.trainingQueue,
            {
              id: `train-${nextSeq}`,
              remainingMs: effectiveVillagerMs,
              totalMs: effectiveVillagerMs,
            },
          ],
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_TRAIN') {
        if (kingdom.trainingQueue.length === 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilecek köylü eğitimi yok.',
          };
        }
        const idx = action.itemId
          ? kingdom.trainingQueue.findIndex((item) => item.id === action.itemId)
          : kingdom.trainingQueue.length - 1;
        if (idx < 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilmek istenen köylü eğitimi kuyrukta bulunamadı.',
          };
        }
        const nextQueue = kingdom.trainingQueue.slice();
        nextQueue.splice(idx, 1);
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits + KINGDOM_WAR_VILLAGER_COST_FOOD * RESOURCE_SCALE,
          trainingQueue: nextQueue,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'UPGRADE_TOWN_HALL') {
        if (kingdom.townHallLevel >= KINGDOM_WAR_TOWN_HALL_MAX_LEVEL) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Yönetim Binası zaten maksimum seviyede (Sv.${KINGDOM_WAR_TOWN_HALL_MAX_LEVEL}).`,
          };
        }
        if (kingdom.townHallUpgrade !== null) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Yönetim Binası yükseltmesi zaten devam ediyor.',
          };
        }

        const targetLevel = (kingdom.townHallLevel + 1) as 2 | 3 | 4;
        const spec = KINGDOM_WAR_TOWN_HALL_LEVELS[targetLevel];
        const missing: string[] = [];
        if (unitsToWhole(kingdom.woodUnits) < spec.upgradeWoodCost) {
          missing.push(`${spec.upgradeWoodCost} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < spec.upgradeGoldCost) {
          missing.push(`${spec.upgradeGoldCost} altın`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Sv.${targetLevel} yükseltmesi için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }

        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits - spec.upgradeWoodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - spec.upgradeGoldCost * RESOURCE_SCALE,
          townHallUpgrade: {
            targetLevel,
            remainingMs: spec.upgradeMs,
            totalMs: spec.upgradeMs,
            woodCost: spec.upgradeWoodCost,
            goldCost: spec.upgradeGoldCost,
          },
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_TOWN_HALL_UPGRADE') {
        if (!kingdom.townHallUpgrade) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilecek Yönetim Binası yükseltmesi yok.',
          };
        }
        const { woodCost, goldCost } = kingdom.townHallUpgrade;
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits + woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + goldCost * RESOURCE_SCALE,
          townHallUpgrade: null,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'UPGRADE_BARRACKS') {
        if (kingdom.barracksUpgrade) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kışla zaten yükseltiliyor.',
          };
        }
        if (kingdom.barracksLevel >= KINGDOM_WAR_BARRACKS_MAX_LEVEL) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Kışla zaten en yüksek seviyede (Sv.${KINGDOM_WAR_BARRACKS_MAX_LEVEL}).`,
          };
        }
        const targetLevel = (kingdom.barracksLevel + 1) as 2 | 3;
        const spec = KINGDOM_WAR_BARRACKS_LEVELS[targetLevel];
        if (kingdom.townHallLevel < spec.requiredTownHall) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Kışla Sv.${targetLevel} için Yönetim Binası Sv.${spec.requiredTownHall} gerekli.`,
          };
        }
        const missing: string[] = [];
        if (unitsToWhole(kingdom.woodUnits) < spec.upgradeWoodCost) {
          missing.push(`${spec.upgradeWoodCost} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < spec.upgradeGoldCost) {
          missing.push(`${spec.upgradeGoldCost} altın`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Kışla Sv.${targetLevel} için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits - spec.upgradeWoodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - spec.upgradeGoldCost * RESOURCE_SCALE,
          barracksUpgrade: {
            targetLevel,
            remainingMs: spec.upgradeMs,
            totalMs: spec.upgradeMs,
            woodCost: spec.upgradeWoodCost,
            goldCost: spec.upgradeGoldCost,
          },
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_BARRACKS_UPGRADE') {
        if (!kingdom.barracksUpgrade) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilecek Kışla yükseltmesi yok.',
          };
        }
        const { woodCost, goldCost } = kingdom.barracksUpgrade;
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits + woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + goldCost * RESOURCE_SCALE,
          barracksUpgrade: null,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'TRAIN_UNIT') {
        const pop = computePopulation(kingdom);
        if (pop.used >= pop.max) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Nüfus sınırına (${pop.max}) ulaşıldı.`,
          };
        }
        if (kingdom.barracksQueue.length >= KINGDOM_WAR_MAX_BARRACKS_QUEUE) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Kışla kuyruğu dolu (en fazla ${KINGDOM_WAR_MAX_BARRACKS_QUEUE}).`,
          };
        }

        const spec = KINGDOM_WAR_UNIT_SPECS[action.unitType];
        const isElite = Boolean(action.isElite);
        if (kingdom.townHallLevel < spec.requiredTownHall) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${spec.name} için Yönetim Binası Sv.${spec.requiredTownHall} gerekli.`,
          };
        }
        if (kingdom.barracksLevel < spec.requiredBarracks) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${spec.name} için Kışla Sv.${spec.requiredBarracks} gerekli.`,
          };
        }
        if (isElite) {
          if (!spec.supportsElite) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `${spec.name} biriminin elit sürümü bulunmuyor.`,
            };
          }
          if (kingdom.townHallLevel < KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Elit ${spec.name} için Yönetim Binası Sv.${KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL} gerekli.`,
            };
          }
          if (kingdom.barracksLevel < KINGDOM_WAR_ELITE_REQUIRED_BARRACKS) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Elit ${spec.name} için Kışla Sv.${KINGDOM_WAR_ELITE_REQUIRED_BARRACKS} gerekli.`,
            };
          }
        }

        const cost = getKingdomWarUnitCost(action.unitType, isElite, kingdom.kingdomId);
        const missing: string[] = [];
        if (unitsToWhole(kingdom.foodUnits) < cost.food) {
          missing.push(`${cost.food} yiyecek`);
        }
        if (unitsToWhole(kingdom.woodUnits) < cost.wood) {
          missing.push(`${cost.wood} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < cost.gold) {
          missing.push(`${cost.gold} altın`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${isElite ? `Elit ${spec.name}` : spec.name} için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }

        const nextSeq = kingdom.barracksTrainSeq + 1;
        const effectiveTrainMs = getEffectiveUnitTrainMs(
          spec.id,
          kingdom.kingdomId,
          kingdom.townHallLevel,
          isElite,
          kingdom.barracksLevel,
        );
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits - cost.food * RESOURCE_SCALE,
          woodUnits: kingdom.woodUnits - cost.wood * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - cost.gold * RESOURCE_SCALE,
          barracksTrainSeq: nextSeq,
          barracksQueue: [
            ...kingdom.barracksQueue,
            {
              id: `btrain-${nextSeq}`,
              unitType: spec.id,
              isElite: isElite ? true : undefined,
              remainingMs: effectiveTrainMs,
              totalMs: effectiveTrainMs,
            },
          ],
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_UNIT_TRAIN') {
        if (kingdom.barracksQueue.length === 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kışlada iptal edilecek asker eğitimi yok.',
          };
        }
        const idx = action.itemId
          ? kingdom.barracksQueue.findIndex((item) => item.id === action.itemId)
          : kingdom.barracksQueue.length - 1;
        if (idx < 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilmek istenen eğitim kuyrukta bulunamadı.',
          };
        }

        const removed = kingdom.barracksQueue[idx]!;
        const cost = getKingdomWarUnitCost(
          removed.unitType,
          Boolean(removed.isElite),
          kingdom.kingdomId,
        );
        const nextBarracksQueue = kingdom.barracksQueue.slice();
        nextBarracksQueue.splice(idx, 1);

        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits + cost.food * RESOURCE_SCALE,
          woodUnits: kingdom.woodUnits + cost.wood * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + cost.gold * RESOURCE_SCALE,
          barracksQueue: nextBarracksQueue,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'UNLOCK_RESOURCE_ZONE') {
        if (kingdom.unlockedZones.includes(action.zoneId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu kaynak alanı zaten açılmış.',
          };
        }
        const zSpec = KINGDOM_WAR_EXPANSION_ZONES[action.zoneId];
        const missing: string[] = [];
        if (unitsToWhole(kingdom.woodUnits) < zSpec.woodCost) {
          missing.push(`${zSpec.woodCost} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < zSpec.goldCost) {
          missing.push(`${zSpec.goldCost} altın`);
        }
        if (unitsToWhole(kingdom.foodUnits) < zSpec.foodCost) {
          missing.push(`${zSpec.foodCost} yiyecek`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${zSpec.name} açmak için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }
        const addedNodes = createExpansionZoneNodes(action.zoneId, kingdom.resourceNodeMultiplier);
        let nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits - zSpec.woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - zSpec.goldCost * RESOURCE_SCALE,
          foodUnits: kingdom.foodUnits - zSpec.foodCost * RESOURCE_SCALE,
          unlockedZones: [...kingdom.unlockedZones, action.zoneId],
          resourceNodes: [...kingdom.resourceNodes, ...addedNodes],
        };
        // Bu kaynak türünde çalışan köylü yoksa boşta bekleyen 1 köylüyü otomatik yeni alana yönlendir
        const hasAssignedWorker = nextKingdom.villagers.some((v) => v.task === zSpec.resourceKind);
        if (!hasAssignedWorker && addedNodes[0]) {
          const idleIdx = nextKingdom.villagers.findIndex((v) => v.task === 'idle');
          if (idleIdx >= 0) {
            nextKingdom = assignVillagerToTask(
              nextKingdom,
              idleIdx,
              zSpec.resourceKind,
              addedNodes[0].id,
            );
          }
        }
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'BUILD_ECONOMY_BUILDING') {
        if (kingdom.economyBuild !== null) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu an zaten bir ekonomi binası inşa ediliyor.',
          };
        }
        const currentLevel = action.kind === 'farm' ? kingdom.farmLevel : kingdom.warehouseLevel;
        if (currentLevel >= KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL) {
          const bName = KINGDOM_WAR_ECONOMY_BUILDING_SPECS[action.kind].name;
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${bName} zaten maksimum seviyede (Sv.${KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL}).`,
          };
        }
        const targetLevel = (currentLevel + 1) as 1 | 2 | 3;
        const bMeta = KINGDOM_WAR_ECONOMY_BUILDING_SPECS[action.kind];
        const bSpec = bMeta.levels[targetLevel];
        if (kingdom.townHallLevel < bSpec.requiredTownHall) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${bMeta.name} Sv.${targetLevel} için Yönetim Binası Sv.${bSpec.requiredTownHall} gerekli.`,
          };
        }
        const missing: string[] = [];
        if (unitsToWhole(kingdom.woodUnits) < bSpec.woodCost) {
          missing.push(`${bSpec.woodCost} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < bSpec.goldCost) {
          missing.push(`${bSpec.goldCost} altın`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${bMeta.name} Sv.${targetLevel} için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits - bSpec.woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - bSpec.goldCost * RESOURCE_SCALE,
          economyBuild: {
            kind: action.kind,
            targetLevel,
            remainingMs: bSpec.buildMs,
            totalMs: bSpec.buildMs,
            woodCost: bSpec.woodCost,
            goldCost: bSpec.goldCost,
          },
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_ECONOMY_BUILDING') {
        if (!kingdom.economyBuild) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilecek ekonomi binası inşaatı yok.',
          };
        }
        const { woodCost, goldCost } = kingdom.economyBuild;
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits + woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + goldCost * RESOURCE_SCALE,
          economyBuild: null,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'RESEARCH_TECH') {
        if (kingdom.activeTechResearch !== null) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Demircide zaten bir teknoloji araştırılıyor.',
          };
        }
        if (kingdom.researchedTechs.includes(action.techId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu teknoloji zaten araştırıldı.',
          };
        }
        if (kingdom.researchedTechs.length >= kingdom.maxTechPicks) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Bu maç modunda en fazla ${kingdom.maxTechPicks} teknoloji seçebilirsin.`,
          };
        }
        const tSpec = KINGDOM_WAR_TECH_SPECS[action.techId];
        if (kingdom.townHallLevel < tSpec.requiredTownHall) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${tSpec.name} için Yönetim Binası Sv.${tSpec.requiredTownHall} gerekli.`,
          };
        }
        if (tSpec.prerequisite && !kingdom.researchedTechs.includes(tSpec.prerequisite)) {
          const prevName = KINGDOM_WAR_TECH_SPECS[tSpec.prerequisite].name;
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `Önce ${prevName} teknolojisini araştırmalısın.`,
          };
        }
        const missing: string[] = [];
        if (unitsToWhole(kingdom.woodUnits) < tSpec.woodCost) {
          missing.push(`${tSpec.woodCost} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < tSpec.goldCost) {
          missing.push(`${tSpec.goldCost} altın`);
        }
        if (unitsToWhole(kingdom.foodUnits) < tSpec.foodCost) {
          missing.push(`${tSpec.foodCost} yiyecek`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${tSpec.name} için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits - tSpec.woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - tSpec.goldCost * RESOURCE_SCALE,
          foodUnits: kingdom.foodUnits - tSpec.foodCost * RESOURCE_SCALE,
          activeTechResearch: {
            techId: action.techId,
            remainingMs: tSpec.researchMs,
            totalMs: tSpec.researchMs,
            woodCost: tSpec.woodCost,
            goldCost: tSpec.goldCost,
            foodCost: tSpec.foodCost,
          },
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      if (action.type === 'CANCEL_TECH_RESEARCH') {
        if (!kingdom.activeTechResearch) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İptal edilecek teknoloji araştırması yok.',
          };
        }
        const { woodCost, goldCost, foodCost } = kingdom.activeTechResearch;
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          woodUnits: kingdom.woodUnits + woodCost * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + goldCost * RESOURCE_SCALE,
          foodUnits: kingdom.foodUnits + foodCost * RESOURCE_SCALE,
          activeTechResearch: null,
        };
        return {
          ok: true,
          state: {
            ...state,
            kingdomsByPlayerId: {
              ...state.kingdomsByPlayerId,
              [playerId]: nextKingdom,
            },
          },
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz krallık komutu.',
      };
    },

    onTick(state: KingdomWarGameState, dtMs: number): KingdomWarGameState {
      if (state.phase === 'GAME_OVER' || dtMs <= 0) return state;

      if (state.phase === 'FORMATION') {
        if (state.phaseEndsAt === null) {
          return state;
        }
        const effectiveNow = Math.max(now(), state.clockMs + dtMs);
        if (effectiveNow < state.phaseEndsAt) {
          return state;
        }
        return enterBattlePhase(state, effectiveNow);
      }

      if (state.phase === 'BATTLE') {
        const remainingMs =
          state.phaseEndsAt !== null ? Math.max(0, state.phaseEndsAt - state.clockMs) : dtMs;
        const effectiveMs = Math.min(Math.max(0, dtMs), remainingMs);
        const nextClock = state.clockMs + effectiveMs;
        return advanceBattle(state, effectiveMs, nextClock);
      }

      const remainingPrepMs =
        state.phaseEndsAt !== null ? Math.max(0, state.phaseEndsAt - state.clockMs) : dtMs;
      const effectiveMs = Math.min(Math.max(0, dtMs), remainingPrepMs);
      const nextClock = state.clockMs + effectiveMs;

      const nextKingdoms: Record<string, ServerKingdomState> = {};
      for (const pid of state.playerOrder) {
        const k = state.kingdomsByPlayerId[pid]!;
        nextKingdoms[pid] = advanceKingdom(k, effectiveMs);
      }

      const updated: KingdomWarGameState = {
        ...state,
        clockMs: nextClock,
        kingdomsByPlayerId: nextKingdoms,
      };

      if (state.phaseEndsAt !== null && nextClock >= state.phaseEndsAt) {
        return enterFormationPhase(updated, nextClock);
      }

      return updated;
    },

    onPlayerLeave(
      state: KingdomWarGameState,
      playerId: string,
      permanent = false,
    ): KingdomWarGameState {
      const kingdom = state.kingdomsByPlayerId[playerId];
      if (!kingdom) return state;

      if (!permanent) {
        if (!kingdom.isConnected) return state;
        return {
          ...state,
          kingdomsByPlayerId: {
            ...state.kingdomsByPlayerId,
            [playerId]: { ...kingdom, isConnected: false },
          },
        };
      }

      if (kingdom.isRemoved) return state;
      const nextState: KingdomWarGameState = {
        ...state,
        kingdomsByPlayerId: {
          ...state.kingdomsByPlayerId,
          [playerId]: {
            ...kingdom,
            isConnected: false,
            isRemoved: true,
            isEliminated: state.phase === 'BATTLE' ? true : kingdom.isEliminated,
          },
        },
        alliances: state.alliances.filter(([a, b]) => a !== playerId && b !== playerId),
        allianceProposals: state.allianceProposals.filter(
          (p) => p.fromPlayerId !== playerId && p.toPlayerId !== playerId,
        ),
        battleUnits:
          state.phase === 'BATTLE'
            ? state.battleUnits.filter((u) => u.ownerId !== playerId)
            : state.battleUnits,
        statusMessage: `${kingdom.nickname} oyundan ayrıldı.`,
      };

      if (
        state.phase === 'PREPARATION' ||
        state.phase === 'FORMATION' ||
        state.phase === 'BATTLE'
      ) {
        const activeCount = state.playerOrder.filter(
          (pid) => !nextState.kingdomsByPlayerId[pid]!.isRemoved,
        ).length;
        if (activeCount < KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE) {
          return finishGame(nextState, Math.max(state.clockMs, now()));
        }
        if (state.phase === 'FORMATION') {
          const { readyCount, activeCount: formActive } = getFormationCounts(nextState);
          if (formActive === 0 || readyCount >= formActive) {
            return enterBattlePhase(nextState, Math.max(state.clockMs, now()));
          }
        }
        if (state.phase === 'BATTLE') {
          const surviving = state.playerOrder.filter((pid) => {
            const k = nextState.kingdomsByPlayerId[pid]!;
            return (
              !k.isRemoved &&
              !k.isEliminated &&
              nextState.battleUnits.some((u) => u.ownerId === pid && u.hp > 0)
            );
          });
          const hasHostile = surviving.some((a, idx) =>
            surviving.slice(idx + 1).some((b) => !arePlayersAllied(nextState, a, b)),
          );
          if (!hasHostile) {
            return finishGame(
              nextState,
              Math.max(state.clockMs, now()),
              undefined,
              surviving.length > 0 ? surviving : undefined,
            );
          }
        }
      }

      return nextState;
    },

    onPlayerReturn(state: KingdomWarGameState, playerId: string): KingdomWarGameState {
      const kingdom = state.kingdomsByPlayerId[playerId];
      if (!kingdom || kingdom.isRemoved || kingdom.isConnected) return state;
      return {
        ...state,
        kingdomsByPlayerId: {
          ...state.kingdomsByPlayerId,
          [playerId]: { ...kingdom, isConnected: true },
        },
      };
    },

    getPublicState(state: KingdomWarGameState): KingdomWarPublicState {
      const { readyCount, activeCount } = getFormationCounts(state);
      const revealCombatStats = state.phase === 'BATTLE' || state.phase === 'GAME_OVER';
      return {
        phase: state.phase,
        matchMode: state.matchMode,
        prepDurationSeconds: state.prepDurationSeconds,
        formationDurationSeconds: state.formationDurationSeconds,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.playerOrder.map((pid) => {
          const k = state.kingdomsByPlayerId[pid]!;
          const combat = revealCombatStats
            ? computePlayerBattleSnapshot(state, pid)
            : { aliveUnits: 0, remainingHp: 0 };
          return {
            id: k.playerId,
            nickname: k.nickname,
            factionColor: k.factionColor,
            kingdomId: k.kingdomId,
            isConnected: k.isConnected,
            isRemoved: k.isRemoved,
            isSpectator: k.isSpectator,
            isEliminated: k.isEliminated,
            formationReady: k.formationReady,
            aliveUnits: combat.aliveUnits,
            remainingHp: combat.remainingHp,
            kills: revealCombatStats ? k.kills : 0,
            losses: revealCombatStats ? k.losses : 0,
          };
        }),
        arena: state.arena,
        battle:
          state.phase === 'BATTLE'
            ? {
                units: state.battleUnits.map((u) => ({
                  id: u.id,
                  ownerId: u.ownerId,
                  factionColor: u.factionColor,
                  unitType: u.unitType,
                  groupId: u.groupId,
                  isElite: u.isElite ? true : undefined,
                  x: Math.round(u.x),
                  y: Math.round(u.y),
                  facingLeft: u.facingLeft,
                  facingRad: Math.round(u.facingRad * 100) / 100,
                  hp: u.hp <= 0 ? 0 : Math.max(1, Math.round(u.hp)),
                  maxHp: u.maxHp,
                  state: u.state,
                  lastAttackSeq: u.lastAttackSeq,
                })),
                projectiles: state.battleProjectiles,
                recentDeaths: state.battleDeaths,
                recentHeals: state.battleHeals,
              }
            : null,
        alliances: state.alliances.map(([a, b]) => [a, b] as [string, string]),
        maxAllianceSize: getKingdomWarMaxAllianceSize(state.playerOrder.length),
        recentAlerts: state.recentAlerts,
        formationReadyCount: readyCount,
        formationActiveCount: activeCount,
        finalSummary: state.phase === 'GAME_OVER' ? buildFinalSummary(state) : null,
        winnerIds: state.winnerIds,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: KingdomWarGameState, playerId: string): KingdomWarPrivateState | null {
      const kingdom = state.kingdomsByPlayerId[playerId];
      if (!kingdom) return null;

      const taskCounts = computeTaskCounts(kingdom.villagers);
      const unitCounts = computeUnitCounts(kingdom.soldiers);
      const population = computePopulation(kingdom);
      const levelSpec = KINGDOM_WAR_TOWN_HALL_LEVELS[kingdom.townHallLevel];
      const kSpec = KINGDOM_WAR_KINGDOM_SPECS[kingdom.kingdomId];
      const totalGatherBonusPct = getKingdomGatherBonusPct(kingdom);
      const zoneBonuses = getExpansionZoneBonuses(kingdom.unlockedZones);
      const passiveFood = getFarmBonuses(kingdom.farmLevel).passiveFoodPerMin;
      const woodMul =
        (100 + totalGatherBonusPct + kSpec.woodBonusPct + zoneBonuses.woodBonusPct) / 100;
      const goldMul = (100 + totalGatherBonusPct + zoneBonuses.goldBonusPct) / 100;
      const foodMul = (100 + totalGatherBonusPct + zoneBonuses.foodBonusPct) / 100;
      const expansionZones: KingdomWarExpansionZoneState[] = KINGDOM_WAR_EXPANSION_ZONE_IDS.map(
        (id) => ({
          id,
          unlocked: kingdom.unlockedZones.includes(id),
        }),
      );

      return {
        playerId: kingdom.playerId,
        factionColor: kingdom.factionColor,
        kingdomId: kingdom.kingdomId,
        resources: {
          wood: unitsToWhole(kingdom.woodUnits),
          gold: unitsToWhole(kingdom.goldUnits),
          food: unitsToWhole(kingdom.foodUnits),
        },
        ratesPerMin: {
          wood:
            Math.round(
              (taskCounts.wood * KINGDOM_WAR_RATES_PER_MIN.wood * woodMul +
                zoneBonuses.woodPassivePerMin) *
                10,
            ) / 10,
          gold:
            Math.round(
              (taskCounts.gold * KINGDOM_WAR_RATES_PER_MIN.gold * goldMul +
                zoneBonuses.goldPassivePerMin) *
                10,
            ) / 10,
          food:
            Math.round(
              (taskCounts.food * KINGDOM_WAR_RATES_PER_MIN.food * foodMul +
                passiveFood +
                zoneBonuses.foodPassivePerMin) *
                10,
            ) / 10,
        },
        taskCounts,
        unitCounts,
        eliteCount: countEliteSoldiers(kingdom.soldiers),
        scoutReports: kingdom.scoutReports.map((r) => ({
          ...r,
          unitCounts: { ...r.unitCounts },
        })),
        scoutCooldownEndsAt:
          kingdom.scoutCooldownEndsAt > Math.max(state.clockMs, now())
            ? kingdom.scoutCooldownEndsAt
            : null,
        townHallLevel: kingdom.townHallLevel,
        gatherBonusPct: totalGatherBonusPct,
        trainSpeedBonusPct: levelSpec.trainSpeedBonusPct,
        townHallUpgrade: kingdom.townHallUpgrade
          ? {
              ...kingdom.townHallUpgrade,
              remainingMs: Math.ceil(kingdom.townHallUpgrade.remainingMs),
            }
          : null,
        barracksLevel: kingdom.barracksLevel,
        barracksUpgrade: kingdom.barracksUpgrade
          ? {
              ...kingdom.barracksUpgrade,
              remainingMs: Math.ceil(kingdom.barracksUpgrade.remainingMs),
            }
          : null,
        farmLevel: kingdom.farmLevel,
        warehouseLevel: kingdom.warehouseLevel,
        economyBuild: kingdom.economyBuild
          ? {
              ...kingdom.economyBuild,
              remainingMs: Math.ceil(kingdom.economyBuild.remainingMs),
            }
          : null,
        expansionZones,
        researchedTechs: [...kingdom.researchedTechs],
        maxTechPicks: kingdom.maxTechPicks,
        activeTechResearch: kingdom.activeTechResearch
          ? {
              ...kingdom.activeTechResearch,
              remainingMs: Math.ceil(kingdom.activeTechResearch.remainingMs),
            }
          : null,
        population,
        buildings: kingdom.buildings,
        resourceNodes: kingdom.resourceNodes.map(toPublicResourceNode),
        villagers: kingdom.villagers.map((v) => ({
          id: v.id,
          task: v.task,
          activity: v.activity,
          x: Math.round(v.x),
          y: Math.round(v.y),
          targetX: Math.round(v.targetX),
          targetY: Math.round(v.targetY),
          facingLeft: v.facingLeft,
          carrying: v.carrying,
          assignedNodeId: v.assignedNodeId,
        })),
        soldiers: kingdom.soldiers.map((s) => ({
          id: s.id,
          unitType: s.unitType,
          isElite: s.isElite ? true : undefined,
          activity: s.activity,
          x: Math.round(s.x),
          y: Math.round(s.y),
          targetX: Math.round(s.targetX),
          targetY: Math.round(s.targetY),
          facingLeft: s.facingLeft,
        })),
        trainingQueue: kingdom.trainingQueue.map((q) => ({
          id: q.id,
          remainingMs: Math.ceil(q.remainingMs),
          totalMs: q.totalMs,
        })),
        barracksQueue: kingdom.barracksQueue.map((q) => ({
          id: q.id,
          unitType: q.unitType,
          isElite: q.isElite ? true : undefined,
          remainingMs: Math.ceil(q.remainingMs),
          totalMs: q.totalMs,
        })),
        maxPopulation: population.max,
        maxTrainQueue: KINGDOM_WAR_MAX_TRAIN_QUEUE,
        maxBarracksQueue: KINGDOM_WAR_MAX_BARRACKS_QUEUE,
        villagerCostFood: KINGDOM_WAR_VILLAGER_COST_FOOD,
        villagerTrainMs: getEffectiveVillagerTrainMs(kingdom.townHallLevel),
        totalGathered: {
          wood: unitsToWhole(kingdom.totalWoodUnits),
          gold: unitsToWhole(kingdom.totalGoldUnits),
          food: unitsToWhole(kingdom.totalFoodUnits),
        },
        isSpectator: kingdom.isSpectator,
        isEliminated: kingdom.isEliminated,
        formationReady: kingdom.formationReady,
        activePreset: kingdom.activePreset,
        myZone: state.arena?.zones.find((z) => z.playerId === playerId) ?? null,
        formationGroups: computeFormationGroups(kingdom.arenaUnits),
        arenaUnits: kingdom.arenaUnits.map((u) => ({ ...u })),
        battleOrders: {
          infantry: { ...kingdom.battleOrders.infantry },
          archer: { ...kingdom.battleOrders.archer },
          lancer: { ...kingdom.battleOrders.lancer },
          shieldbearer: { ...kingdom.battleOrders.shieldbearer },
          monk: { ...kingdom.battleOrders.monk },
        },
        battleGroupOrders: Object.fromEntries(
          Object.entries(kingdom.battleGroupOrders).map(([gid, ord]) => [
            gid,
            { ...ord, moveTarget: ord.moveTarget ? { ...ord.moveTarget } : null },
          ]),
        ),
        alliedPlayerIds: getAlliedPlayerIds(state, playerId),
        incomingAllianceProposals: state.allianceProposals
          .filter((p) => p.toPlayerId === playerId)
          .map((p) => ({ ...p })),
        outgoingAllianceProposals: state.allianceProposals
          .filter((p) => p.fromPlayerId === playerId)
          .map((p) => ({ ...p })),
        underAttackAt: kingdom.lastDamagedAt,
      };
    },

    isFinished: (state: KingdomWarGameState) => state.phase === 'GAME_OVER',

    getFinalStandings(state: KingdomWarGameState) {
      const summary = buildFinalSummary(state);
      const winnerSet = new Set(state.winnerIds);
      return buildStandingsFromScores(
        summary.map((row) => ({
          playerId: row.playerId,
          score: state.battleHadCombat
            ? winnerSet.has(row.playerId)
              ? 10_000_000
              : (row.isEliminated ? 0 : 1_000_000) + row.remainingHp * 10 + row.aliveUnits
            : winnerSet.has(row.playerId) && state.winnerIds.length > 1
              ? 10_000_000
              : row.score,
        })),
      );
    },
  };
}

export const kingdomWarGame = createKingdomWarGame();
