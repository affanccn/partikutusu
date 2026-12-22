import {
  ERROR_CODES,
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_FACTION_COLORS,
  KINGDOM_WAR_FORMATION_DURATION_MS,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_INITIAL_FOOD,
  KINGDOM_WAR_INITIAL_GOLD,
  KINGDOM_WAR_INITIAL_VILLAGERS,
  KINGDOM_WAR_INITIAL_WOOD,
  KINGDOM_WAR_MAX_BARRACKS_QUEUE,
  KINGDOM_WAR_MAX_PLAYERS,
  KINGDOM_WAR_MAX_TRAIN_QUEUE,
  KINGDOM_WAR_MIN_PLAYERS,
  KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE,
  KINGDOM_WAR_RATES_PER_MIN,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_UNIT_TYPES,
  KINGDOM_WAR_VILLAGER_COST_FOOD,
  KINGDOM_WAR_VILLAGER_TRAIN_MS,
  buildArenaZonesForPlayers,
  buildStandingsFromScores,
  computeFormationGroupPositions,
  computePresetGroupAnchors,
  isPointInArenaZone,
  kingdomWarActionSchema,
  kingdomWarSettingsSchema,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type KingdomWarAction,
  type KingdomWarArenaPublic,
  type KingdomWarArenaUnit,
  type KingdomWarArenaZone,
  type KingdomWarBarracksQueueItem,
  type KingdomWarBuilding,
  type KingdomWarFactionColor,
  type KingdomWarFinalSummary,
  type KingdomWarFormationPreset,
  type KingdomWarPhase,
  type KingdomWarPopulation,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarResourceKind,
  type KingdomWarResourceNode,
  type KingdomWarSettings,
  type KingdomWarSoldierPublic,
  type KingdomWarTownHallLevel,
  type KingdomWarTownHallUpgradeState,
  type KingdomWarTrainQueueItem,
  type KingdomWarUnitType,
  type KingdomWarVillagerPublic,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import { resolveNow, type PartyPackDeps } from './partyPackHelpers';

interface ServerVillager extends KingdomWarVillagerPublic {
  workTimerMs: number;
}

export interface ServerKingdomState {
  playerId: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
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
  buildings: KingdomWarBuilding[];
  resourceNodes: KingdomWarResourceNode[];
  villagers: ServerVillager[];
  soldiers: KingdomWarSoldierPublic[];
  trainingQueue: KingdomWarTrainQueueItem[];
  barracksQueue: KingdomWarBarracksQueueItem[];
  villagerSeq: number;
  soldierSeq: number;
  trainSeq: number;
  barracksTrainSeq: number;
  /** 3. aşama ortak arena & dizilim (4. aşama savaş verisine hazır) */
  isSpectator: boolean;
  formationReady: boolean;
  activePreset: KingdomWarFormationPreset | null;
  arenaUnits: KingdomWarArenaUnit[];
}

export interface KingdomWarGameState {
  settings: KingdomWarSettings;
  phase: KingdomWarPhase;
  clockMs: number;
  phaseEndsAt: number | null;
  playerOrder: string[];
  kingdomsByPlayerId: Record<string, ServerKingdomState>;
  arena: KingdomWarArenaPublic | null;
  winnerIds: string[];
  statusMessage: string | null;
}

const CASTLE_POS = { x: 960, y: 680 };
const BARRACKS_POS = { x: 1520, y: 660 };
const DROP_OFF_POS = { x: 960, y: 785 };
const BARRACKS_SPAWN_POS = { x: 1520, y: 742 };

/** 1 kaynak = 6_000_000 birim (60_000 ms * 100% toplama katsayısı) -> 0 kayan nokta sapması */
const RESOURCE_SCALE = 6_000_000;
const VILLAGER_SPEED_PX_PER_SEC = 104;
const SOLDIER_SPEED_PX_PER_SEC = 116;
const WORK_CYCLE_DURATION_MS = 3_200;

/** Kışla güney-doğusunda 50 askere kadar düzenli, çakışmasız saf ızgarası (5 sıra x 10 sütun = 50 yer) */
const BARRACKS_FORMATION_ROWS: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = [
  // Sıra 0 (ön saf — Piyadelerin öncelikli sırası)
  Array.from({ length: 10 }, (_, c) => ({ x: 1340 + c * 48, y: 848 })),
  // Sıra 1 (ikinci saf — Piyade / Mızraklı)
  Array.from({ length: 10 }, (_, c) => ({ x: 1340 + c * 48, y: 896 })),
  // Sıra 2 (orta saf — Mızraklıların öncelikli sırası)
  Array.from({ length: 10 }, (_, c) => ({ x: 1340 + c * 48, y: 944 })),
  // Sıra 3 (arka saf — Okçuların öncelikli sırası)
  Array.from({ length: 10 }, (_, c) => ({ x: 1340 + c * 48, y: 992 })),
  // Sıra 4 (yedek arka saf — Sv.3 50 nüfus desteği)
  Array.from({ length: 10 }, (_, c) => ({ x: 1340 + c * 48, y: 1040 })),
];

const UNIT_PREFERRED_ROW_ORDER: Record<KingdomWarUnitType, readonly number[]> = {
  infantry: [0, 1, 2, 3, 4],
  lancer: [2, 1, 0, 3, 4],
  archer: [3, 4, 2, 1, 0],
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
  ];
}

function createIslandResourceNodes(): KingdomWarResourceNode[] {
  return [
    // Batı & Kuzeybatı Ormanı (Odun — binalardan uzak, geniş ormanlık alan)
    { id: 'wood-1', kind: 'wood', variant: 0, x: 360, y: 340 },
    { id: 'wood-2', kind: 'wood', variant: 1, x: 520, y: 280 },
    { id: 'wood-3', kind: 'wood', variant: 0, x: 330, y: 520 },
    { id: 'wood-4', kind: 'wood', variant: 1, x: 500, y: 480 },
    { id: 'wood-5', kind: 'wood', variant: 0, x: 360, y: 720 },
    { id: 'wood-6', kind: 'wood', variant: 1, x: 520, y: 690 },
    // Kuzeydoğu Altın Kayalıkları Platosu (Altın — yüksek kaya platosu, Kışladan uzak)
    { id: 'gold-1', kind: 'gold', variant: 0, x: 1696, y: 300 },
    { id: 'gold-2', kind: 'gold', variant: 1, x: 1860, y: 290 },
    { id: 'gold-3', kind: 'gold', variant: 2, x: 1760, y: 424 },
    { id: 'gold-4', kind: 'gold', variant: 0, x: 1940, y: 432 },
    // Güneybatı Çayırı — Koyunlar (Yiyecek — meydandan ve talim saflarından ayrı)
    { id: 'food-1', kind: 'food', variant: 0, x: 470, y: 1140 },
    { id: 'food-2', kind: 'food', variant: 1, x: 630, y: 1220 },
    { id: 'food-3', kind: 'food', variant: 0, x: 790, y: 1145 },
    { id: 'food-4', kind: 'food', variant: 1, x: 950, y: 1225 },
    { id: 'food-5', kind: 'food', variant: 0, x: 1090, y: 1155 },
  ];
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
    buildings: createIslandBuildings(),
    resourceNodes: createIslandResourceNodes(),
    villagers,
    soldiers: [],
    trainingQueue: [],
    barracksQueue: [],
    villagerSeq: KINGDOM_WAR_INITIAL_VILLAGERS,
    soldierSeq: 0,
    trainSeq: 0,
    barracksTrainSeq: 0,
    isSpectator: false,
    formationReady: false,
    activePreset: null,
    arenaUnits: [],
  };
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
  };
  for (const s of soldiers) {
    counts[s.unitType] += 1;
  }
  return counts;
}

function computePopulation(kingdom: ServerKingdomState): KingdomWarPopulation {
  const villagers = kingdom.villagers.length;
  const soldiers = kingdom.soldiers.length;
  const queued = kingdom.trainingQueue.length + kingdom.barracksQueue.length;
  const maxPop = KINGDOM_WAR_TOWN_HALL_LEVELS[kingdom.townHallLevel].maxPopulation;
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
    soldierScore += KINGDOM_WAR_UNIT_SPECS[s.unitType].scoreValue;
  }
  const townHallBonus = (k.townHallLevel - 1) * 200;
  return Math.floor(
    wood + gold * 1.25 + food + k.villagers.length * 40 + soldierScore + townHallBonus,
  );
}

function pickNodeForTask(
  kingdom: ServerKingdomState,
  kind: KingdomWarResourceKind,
  preferredNodeId?: string,
): KingdomWarResourceNode {
  const nodesOfKind = kingdom.resourceNodes.filter((n) => n.kind === kind);
  if (preferredNodeId) {
    const matched = nodesOfKind.find((n) => n.id === preferredNodeId);
    if (matched) return matched;
  }
  let best = nodesOfKind[0]!;
  let bestCount = Infinity;
  for (const node of nodesOfKind) {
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
      kingdom.resourceNodes.find((n) => n.id === v.assignedNodeId) ??
      kingdom.resourceNodes.find((n) => n.kind === v.task);
    const offsetAngle = (villagerIndex % 6) * (Math.PI / 3);
    const nextTargetX = node ? Math.round(node.x + Math.cos(offsetAngle) * 34) : v.x;
    const nextTargetY = node ? Math.round(node.y + Math.sin(offsetAngle) * 20 + 14) : v.y;
    return {
      ...v,
      x: v.targetX,
      y: v.targetY,
      activity: 'moving_to_node',
      carrying: null,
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

function advanceKingdom(kingdom: ServerKingdomState, dtMs: number): ServerKingdomState {
  if (kingdom.isRemoved || dtMs <= 0) return kingdom;

  const counts = computeTaskCounts(kingdom.villagers);
  const gatherFactor = 100 + KINGDOM_WAR_TOWN_HALL_LEVELS[kingdom.townHallLevel].gatherBonusPct;
  const woodDeltaUnits = counts.wood * KINGDOM_WAR_RATES_PER_MIN.wood * gatherFactor * dtMs;
  const goldDeltaUnits = counts.gold * KINGDOM_WAR_RATES_PER_MIN.gold * gatherFactor * dtMs;
  const foodDeltaUnits = counts.food * KINGDOM_WAR_RATES_PER_MIN.food * gatherFactor * dtMs;

  let nextVillagers = kingdom.villagers.map((v, idx) => advanceVillager(v, idx, kingdom, dtMs));
  let nextSoldiers = kingdom.soldiers.map((s) => advanceSoldier(s, dtMs));
  let nextQueue = kingdom.trainingQueue;
  let nextBarracksQueue = kingdom.barracksQueue;
  let nextVillagerSeq = kingdom.villagerSeq;
  let nextSoldierSeq = kingdom.soldierSeq;
  let nextTownHallLevel = kingdom.townHallLevel;
  let nextTownHallUpgrade = kingdom.townHallUpgrade;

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
    villagers: nextVillagers,
    soldiers: nextSoldiers,
    trainingQueue: nextQueue,
    barracksQueue: nextBarracksQueue,
    villagerSeq: nextVillagerSeq,
    soldierSeq: nextSoldierSeq,
  };
}

function buildFinalSummary(state: KingdomWarGameState): KingdomWarFinalSummary[] {
  return state.playerOrder
    .map((pid) => {
      const k = state.kingdomsByPlayerId[pid]!;
      return {
        playerId: k.playerId,
        nickname: k.nickname,
        factionColor: k.factionColor,
        wood: unitsToWhole(k.woodUnits),
        gold: unitsToWhole(k.goldUnits),
        food: unitsToWhole(k.foodUnits),
        villagerCount: k.villagers.length,
        soldierCount: k.soldiers.length,
        unitCounts: computeUnitCounts(k.soldiers),
        townHallLevel: k.townHallLevel,
        score: computeKingdomScore(k),
      };
    })
    .sort((a, b) => b.score - a.score);
}

function buildPresetArenaUnits(
  ownerId: string,
  soldiers: ReadonlyArray<{ id: string; unitType: KingdomWarUnitType }>,
  zone: KingdomWarArenaZone,
  preset: KingdomWarFormationPreset,
): KingdomWarArenaUnit[] {
  const anchors = computePresetGroupAnchors(zone, preset);
  const result: KingdomWarArenaUnit[] = [];

  for (const unitType of KINGDOM_WAR_UNIT_TYPES) {
    const group = soldiers.filter((s) => s.unitType === unitType);
    if (group.length === 0) continue;
    const anchor = anchors[unitType];
    const slots = computeFormationGroupPositions(zone, group.length, anchor.x, anchor.y);
    const maxHp = KINGDOM_WAR_UNIT_SPECS[unitType].maxHp;
    group.forEach((unit, idx) => {
      const pos = slots[idx] ?? anchor;
      result.push({
        id: unit.id,
        ownerId,
        unitType,
        x: pos.x,
        y: pos.y,
        facingLeft: zone.facingLeft,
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
): KingdomWarGameState {
  const summary = buildFinalSummary(state);
  const activeSummary = summary.filter((s) => !state.kingdomsByPlayerId[s.playerId]?.isRemoved);
  const pool = activeSummary.length > 0 ? activeSummary : summary;
  const topScore = pool.length > 0 ? pool[0]!.score : 0;
  const winnerIds = pool.filter((s) => s.score === topScore).map((s) => s.playerId);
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
        ? `Ordu dizilimi tamamlandı! En güçlü krallık: ${winnerNames}`
        : 'Oyun tamamlandı!'),
  };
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
        isSpectator: false,
        formationReady: false,
        activePreset: 'balanced',
        arenaUnits: buildPresetArenaUnits(pid, k.soldiers, zone, 'balanced'),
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
    phaseEndsAt: currentClock + KINGDOM_WAR_FORMATION_DURATION_MS,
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
      '2–4 oyuncu 5 dakikalık hazırlıkta ekonomini büyüt, kışladan piyade, okçu ve mızraklı yetiştirip krallığını güçlendir!',
    minPlayers: KINGDOM_WAR_MIN_PLAYERS,
    maxPlayers: KINGDOM_WAR_MAX_PLAYERS,
    minPlayersToContinue: KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE,
    tickIntervalMs: 500,
    actionSchema: kingdomWarActionSchema,
    settingsSchema: kingdomWarSettingsSchema,

    createInitialState(players: GamePlayerInfo[], rawSettings?: unknown): KingdomWarGameState {
      const parsed = kingdomWarSettingsSchema.safeParse(rawSettings ?? {});
      const settings: KingdomWarSettings = parsed.success
        ? parsed.data
        : kingdomWarSettingsSchema.parse({});
      const baseClock = now();
      const kingdomsByPlayerId: Record<string, ServerKingdomState> = {};
      const playerOrder: string[] = [];

      players.forEach((p, idx) => {
        const factionColor = KINGDOM_WAR_FACTION_COLORS[idx % KINGDOM_WAR_FACTION_COLORS.length]!;
        kingdomsByPlayerId[p.id] = createInitialKingdom(p, factionColor);
        playerOrder.push(p.id);
      });

      return {
        settings,
        phase: 'PREPARATION',
        clockMs: baseClock,
        phaseEndsAt: baseClock + settings.prepDurationSeconds * 1000,
        playerOrder,
        kingdomsByPlayerId,
        arena: null,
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

      // 3. AŞAMA — ORTAK ARENA DİZİLİM KOMUTLARI
      if (
        action.type === 'PLACE_FORMATION_GROUP' ||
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
          const groupUnits = kingdom.arenaUnits.filter((u) => u.unitType === action.unitType);
          if (groupUnits.length === 0) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu birim tipinden yerleştirilecek askerin yok.',
            };
          }
          const slots = computeFormationGroupPositions(zone, groupUnits.length, action.x, action.y);
          let groupCursor = 0;
          const nextUnits = kingdom.arenaUnits.map((u) => {
            if (u.unitType !== action.unitType) return u;
            const pos = slots[groupCursor] ?? { x: u.x, y: u.y };
            groupCursor += 1;
            return { ...u, x: pos.x, y: pos.y, facingLeft: zone.facingLeft };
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

        if (action.type === 'APPLY_FORMATION_PRESET') {
          const nextUnits = buildPresetArenaUnits(playerId, kingdom.soldiers, zone, action.preset);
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
            state: finishGame(
              nextState,
              Math.max(nextState.clockMs, now()),
              'Tüm ordular hazır! Dizilim aşaması tamamlandı.',
            ),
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
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits - KINGDOM_WAR_VILLAGER_COST_FOOD * RESOURCE_SCALE,
          trainSeq: nextSeq,
          trainingQueue: [
            ...kingdom.trainingQueue,
            {
              id: `train-${nextSeq}`,
              remainingMs: KINGDOM_WAR_VILLAGER_TRAIN_MS,
              totalMs: KINGDOM_WAR_VILLAGER_TRAIN_MS,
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

        const targetLevel = (kingdom.townHallLevel + 1) as 2 | 3;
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
        const missing: string[] = [];
        if (unitsToWhole(kingdom.foodUnits) < spec.food) {
          missing.push(`${spec.food} yiyecek`);
        }
        if (unitsToWhole(kingdom.woodUnits) < spec.wood) {
          missing.push(`${spec.wood} odun`);
        }
        if (unitsToWhole(kingdom.goldUnits) < spec.gold) {
          missing.push(`${spec.gold} altın`);
        }
        if (missing.length > 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `${spec.name} için yetersiz kaynak (${missing.join(' + ')} gerekli).`,
          };
        }

        const nextSeq = kingdom.barracksTrainSeq + 1;
        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits - spec.food * RESOURCE_SCALE,
          woodUnits: kingdom.woodUnits - spec.wood * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits - spec.gold * RESOURCE_SCALE,
          barracksTrainSeq: nextSeq,
          barracksQueue: [
            ...kingdom.barracksQueue,
            {
              id: `btrain-${nextSeq}`,
              unitType: spec.id,
              remainingMs: spec.trainMs,
              totalMs: spec.trainMs,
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
        const spec = KINGDOM_WAR_UNIT_SPECS[removed.unitType];
        const nextBarracksQueue = kingdom.barracksQueue.slice();
        nextBarracksQueue.splice(idx, 1);

        const nextKingdom: ServerKingdomState = {
          ...kingdom,
          foodUnits: kingdom.foodUnits + spec.food * RESOURCE_SCALE,
          woodUnits: kingdom.woodUnits + spec.wood * RESOURCE_SCALE,
          goldUnits: kingdom.goldUnits + spec.gold * RESOURCE_SCALE,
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
        return finishGame(state, effectiveNow);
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
          [playerId]: { ...kingdom, isConnected: false, isRemoved: true },
        },
        statusMessage: `${kingdom.nickname} oyundan ayrıldı.`,
      };

      if (state.phase === 'PREPARATION' || state.phase === 'FORMATION') {
        const activeCount = state.playerOrder.filter(
          (pid) => !nextState.kingdomsByPlayerId[pid]!.isRemoved,
        ).length;
        if (activeCount < KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE) {
          return finishGame(nextState, Math.max(state.clockMs, now()));
        }
        if (state.phase === 'FORMATION') {
          const { readyCount, activeCount: formActive } = getFormationCounts(nextState);
          if (formActive === 0 || readyCount >= formActive) {
            return finishGame(nextState, Math.max(state.clockMs, now()));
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
      return {
        phase: state.phase,
        prepDurationSeconds: state.settings.prepDurationSeconds,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.playerOrder.map((pid) => {
          const k = state.kingdomsByPlayerId[pid]!;
          return {
            id: k.playerId,
            nickname: k.nickname,
            factionColor: k.factionColor,
            isConnected: k.isConnected,
            isRemoved: k.isRemoved,
            isSpectator: k.isSpectator,
            formationReady: k.formationReady,
          };
        }),
        arena: state.arena,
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
      const gatherMul = (100 + levelSpec.gatherBonusPct) / 100;

      return {
        playerId: kingdom.playerId,
        factionColor: kingdom.factionColor,
        resources: {
          wood: unitsToWhole(kingdom.woodUnits),
          gold: unitsToWhole(kingdom.goldUnits),
          food: unitsToWhole(kingdom.foodUnits),
        },
        ratesPerMin: {
          wood: Math.round(taskCounts.wood * KINGDOM_WAR_RATES_PER_MIN.wood * gatherMul * 10) / 10,
          gold: Math.round(taskCounts.gold * KINGDOM_WAR_RATES_PER_MIN.gold * gatherMul * 10) / 10,
          food: Math.round(taskCounts.food * KINGDOM_WAR_RATES_PER_MIN.food * gatherMul * 10) / 10,
        },
        taskCounts,
        unitCounts,
        townHallLevel: kingdom.townHallLevel,
        gatherBonusPct: levelSpec.gatherBonusPct,
        townHallUpgrade: kingdom.townHallUpgrade
          ? {
              ...kingdom.townHallUpgrade,
              remainingMs: Math.ceil(kingdom.townHallUpgrade.remainingMs),
            }
          : null,
        population,
        buildings: kingdom.buildings,
        resourceNodes: kingdom.resourceNodes,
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
          remainingMs: Math.ceil(q.remainingMs),
          totalMs: q.totalMs,
        })),
        maxPopulation: population.max,
        maxTrainQueue: KINGDOM_WAR_MAX_TRAIN_QUEUE,
        maxBarracksQueue: KINGDOM_WAR_MAX_BARRACKS_QUEUE,
        villagerCostFood: KINGDOM_WAR_VILLAGER_COST_FOOD,
        villagerTrainMs: KINGDOM_WAR_VILLAGER_TRAIN_MS,
        totalGathered: {
          wood: unitsToWhole(kingdom.totalWoodUnits),
          gold: unitsToWhole(kingdom.totalGoldUnits),
          food: unitsToWhole(kingdom.totalFoodUnits),
        },
        isSpectator: kingdom.isSpectator,
        formationReady: kingdom.formationReady,
        activePreset: kingdom.activePreset,
        myZone: state.arena?.zones.find((z) => z.playerId === playerId) ?? null,
        arenaUnits: kingdom.arenaUnits.map((u) => ({ ...u })),
      };
    },

    isFinished: (state: KingdomWarGameState) => state.phase === 'GAME_OVER',

    getFinalStandings(state: KingdomWarGameState) {
      return buildStandingsFromScores(
        state.playerOrder.map((pid) => ({
          playerId: pid,
          score: computeKingdomScore(state.kingdomsByPlayerId[pid]!),
        })),
      );
    },
  };
}

export const kingdomWarGame = createKingdomWarGame();
