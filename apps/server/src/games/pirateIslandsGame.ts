import {
  DEFAULT_PIRATE_ISLANDS_SETTINGS,
  ERROR_CODES,
  PIRATE_BUILDING_IDS,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_INITIAL_RESOURCES,
  PIRATE_INITIAL_WORKER_COUNT,
  PIRATE_ISLAND_EVENT_KINDS,
  PIRATE_ISLAND_PLOT_COUNT,
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  PIRATE_ISLANDS_MAX_PLAYERS,
  PIRATE_ISLANDS_MIN_PLAYERS,
  PIRATE_ISLANDS_MIN_PLAYERS_TO_CONTINUE,
  PIRATE_ISLANDS_OBSTACLES,
  PIRATE_MARKET_BASE_PRICES,
  PIRATE_MARKET_MAX_PRICE,
  PIRATE_MARKET_MIN_PRICE,
  PIRATE_MAX_EXPEDITION_BONUS_PCT,
  PIRATE_MORTAR_AOE_RADIUS,
  PIRATE_MORTAR_FLIGHT_MS,
  PIRATE_MORTAR_MAX_RANGE,
  PIRATE_MORTAR_MIN_RANGE,
  PIRATE_REAR_HIT_MULTIPLIER,
  PIRATE_SAFE_ZONE_CENTER_X,
  PIRATE_SAFE_ZONE_CENTER_Y,
  PIRATE_SAFE_ZONE_DAMAGE_PER_SEC,
  PIRATE_SAFE_ZONE_MAX_RADIUS,
  PIRATE_SAFE_ZONE_MIN_RADIUS,
  PIRATE_SAFE_ZONE_SHRINK_DELAY_MS,
  computePirateShipStats,
  getPirateBuildingBuildCost,
  getPirateBuildingUpgradeCost,
  getPirateBuildingUpgradeDurationMs,
  getPirateHullCost,
  getPirateMaxWorkersForTavern,
  getPirateModuleCost,
  getPirateShipSlotCount,
  getPirateSpyCostGold,
  getPirateWorkerRecruitCostGold,
  pirateIslandsActionSchema,
  pirateIslandsSettingsSchema,
  type GameActionResult,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type PirateActiveExpeditionPublic,
  type PirateActiveUpgradePublic,
  type PirateBattleShipPublic,
  type PirateBuildingId,
  type PirateCombatEventPublic,
  type PirateExpeditionOutcomePublic,
  type PirateHullId,
  type PirateIslandEventKind,
  type PirateIslandEventPublic,
  type PirateIslandsAction,
  type PirateIslandsDurationMode,
  type PirateIslandsPhase,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PirateIslandsSettings,
  type PirateIslandsStandingPublic,
  type PirateMarketPrices,
  type PirateModuleId,
  type PiratePlotBuildingId,
  type PirateProjectilePublic,
  type PirateResourceBundle,
  type PirateSafeZonePublic,
  type PirateSpyReportPublic,
  type PlayerColorId,
} from '@parti/shared';
import { resolveNextInt, resolveNow, type PartyPackDeps } from './partyPackHelpers';

interface ServerPiratePlayer {
  id: string;
  nickname: string;
  color: PlayerColorId;
  isConnected: boolean;
  isReady: boolean;
  resources: PirateResourceBundle;
  plots: Array<PiratePlotBuildingId | null>;
  buildings: Record<PirateBuildingId, number>;
  activeUpgrade: PirateActiveUpgradePublic | null;
  workers: {
    total: number;
    lumber: number;
    forge: number;
    market: number;
  };
  activeExpedition: PirateActiveExpeditionPublic | null;
  lastExpeditionOutcome: PirateExpeditionOutcomePublic | null;
  expeditionsCompleted: number;
  expeditionBonusPct: number;
  claimedEventId: number | null;
  hullId: PirateHullId;
  modules: PirateModuleId[];
  spyReports: Record<string, PirateSpyReportPublic>;
  ship: {
    x: number;
    y: number;
    headingRad: number;
    speed: number;
    waypointX: number | null;
    waypointY: number | null;
    hp: number;
    maxHp: number;
    alive: boolean;
    eliminatedAt: number | null;
    portCooldownMs: number;
    starboardCooldownMs: number;
    mortarCooldownMs: number;
    lastPortFireAt: number;
    lastStarboardFireAt: number;
    kills: number;
    damageDealt: number;
    rearHitsLanded: number;
  };
}

interface ServerPirateProjectile {
  id: string;
  kind: 'cannonball' | 'mortar';
  ownerId: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  elapsedMs: number;
  durationMs: number;
  damage: number;
  aoeRadius: number;
}

export interface PirateIslandsGameState {
  phase: PirateIslandsPhase;
  durationMode: PirateIslandsDurationMode;
  phaseRemainingMs: number;
  phaseTotalMs: number;
  lastTickMs: number;
  marketPrices: PirateMarketPrices;
  activeEvent: PirateIslandEventPublic | null;
  nextEventInMs: number;
  eventSeq: number;
  safeZone: PirateSafeZonePublic;
  players: ServerPiratePlayer[];
  projectiles: ServerPirateProjectile[];
  combatEvents: PirateCombatEventPublic[];
  nextProjectileSeq: number;
  nextEventSeq: number;
  winReason: 'last_ship' | 'hp_ratio' | null;
  winnerId: string | null;
  standings: PirateIslandsStandingPublic[];
}

const DEFAULT_PLAYER_COLORS: readonly PlayerColorId[] = [
  'amber',
  'sky',
  'rose',
  'emerald',
  'violet',
  'orange',
];

const EVENT_META: Record<
  PirateIslandEventKind,
  { title: string; description: string; durationMs: number }
> = {
  storm: {
    title: 'Kasırga Fırtınası',
    description: 'Fırtına adayı vurdu! Üretim -%20, riskli sefer daha tehlikeli.',
    durationMs: 36_000,
  },
  merchant_ship: {
    title: 'Tüccar Gemisi',
    description: 'Kıyıya tüccar yanaştı: 90 Altına +140 Kereste ve +140 Demir al!',
    durationMs: 42_000,
  },
  treasure_map: {
    title: 'Hazine Haritası',
    description: 'Kumsalda sandık belirdi! Dokun ve +160 Altın +60 Demir kap!',
    durationMs: 42_000,
  },
};

function cloneResources(r: PirateResourceBundle): PirateResourceBundle {
  return { gold: r.gold, wood: r.wood, iron: r.iron };
}

function canAfford(have: PirateResourceBundle, cost: PirateResourceBundle): boolean {
  return have.gold >= cost.gold && have.wood >= cost.wood && have.iron >= cost.iron;
}

function spendResources(
  have: PirateResourceBundle,
  cost: PirateResourceBundle,
): PirateResourceBundle {
  return {
    gold: Math.max(0, have.gold - cost.gold),
    wood: Math.max(0, have.wood - cost.wood),
    iron: Math.max(0, have.iron - cost.iron),
  };
}

function addResources(
  have: PirateResourceBundle,
  gain: PirateResourceBundle,
): PirateResourceBundle {
  return {
    gold: have.gold + gain.gold,
    wood: have.wood + gain.wood,
    iron: have.iron + gain.iron,
  };
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function shortestAngleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}

function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    return Math.hypot(cx - x1, cy - y1) <= r;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) <= r;
}

function segmentBlockedByObstacle(x1: number, y1: number, x2: number, y2: number): boolean {
  for (const obs of PIRATE_ISLANDS_OBSTACLES) {
    if (!obs.blocksBroadside) continue;
    if (segmentIntersectsCircle(x1, y1, x2, y2, obs.x, obs.y, obs.radius)) {
      return true;
    }
  }
  return false;
}

function resolveShipPosition(x: number, y: number, radius: number): { x: number; y: number } {
  let nx = Math.max(radius, Math.min(PIRATE_ISLANDS_ARENA_WIDTH - radius, x));
  let ny = Math.max(radius, Math.min(PIRATE_ISLANDS_ARENA_HEIGHT - radius, y));
  for (const obs of PIRATE_ISLANDS_OBSTACLES) {
    const dx = nx - obs.x;
    const dy = ny - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = obs.radius + radius;
    if (dist < minDist) {
      if (dist > 0.001) {
        nx = obs.x + (dx / dist) * minDist;
        ny = obs.y + (dy / dist) * minDist;
      } else {
        nx = obs.x + minDist;
      }
    }
  }
  nx = Math.max(radius, Math.min(PIRATE_ISLANDS_ARENA_WIDTH - radius, nx));
  ny = Math.max(radius, Math.min(PIRATE_ISLANDS_ARENA_HEIGHT - radius, ny));
  return { x: nx, y: ny };
}

export function computePlayerRatesPerSec(
  player: ServerPiratePlayer,
  mode: PirateIslandsDurationMode,
  activeEventKind: PirateIslandEventKind | null = null,
): PirateResourceBundle {
  const gatherScale = PIRATE_ISLANDS_DURATION_SPECS[mode].gatherScale;
  const stormPenalty = activeEventKind === 'storm' ? 0.8 : 1.0;
  const unassigned = Math.max(
    0,
    player.workers.total - player.workers.lumber - player.workers.forge - player.workers.market,
  );
  const lumberFactor = player.buildings.lumber > 0 ? 1 + (player.buildings.lumber - 1) * 0.32 : 0;
  const forgeFactor = player.buildings.forge > 0 ? 1 + (player.buildings.forge - 1) * 0.32 : 0;
  const marketFactor = player.buildings.market > 0 ? 1 + (player.buildings.market - 1) * 0.32 : 0;
  const governorBase = 1.2 + (player.buildings.governor - 1) * 0.55;

  const goldRate =
    (governorBase + unassigned * 0.45 + player.workers.market * 2.6 * marketFactor) *
    gatherScale *
    stormPenalty;
  const woodRate =
    (governorBase * 0.95 + unassigned * 0.5 + player.workers.lumber * 2.8 * lumberFactor) *
    gatherScale *
    stormPenalty;
  const ironRate =
    (governorBase * 0.6 + unassigned * 0.3 + player.workers.forge * 1.95 * forgeFactor) *
    gatherScale *
    stormPenalty;

  return {
    gold: Number(goldRate.toFixed(2)),
    wood: Number(woodRate.toFixed(2)),
    iron: Number(ironRate.toFixed(2)),
  };
}

function computeProsperityScore(player: ServerPiratePlayer): number {
  const buildingSum = PIRATE_BUILDING_IDS.reduce((sum, id) => sum + player.buildings[id], 0);
  return (
    buildingSum * 100 +
    player.workers.total * 45 +
    player.expeditionsCompleted * 65 +
    player.modules.length * 40
  );
}

function createSpawnPoints(count: number): Array<{ x: number; y: number; headingRad: number }> {
  const cx = PIRATE_ISLANDS_ARENA_WIDTH / 2;
  const cy = PIRATE_ISLANDS_ARENA_HEIGHT / 2;
  const rx = 910;
  const ry = 530;
  const points: Array<{ x: number; y: number; headingRad: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 3;
    const x = Math.round(cx + Math.cos(angle) * rx);
    const y = Math.round(cy + Math.sin(angle) * ry);
    const headingRad = Math.atan2(cy - y, cx - x);
    points.push({ x, y, headingRad });
  }
  return points;
}

function computeStandings(players: readonly ServerPiratePlayer[]): PirateIslandsStandingPublic[] {
  const sorted = [...players].sort((a, b) => {
    if (a.ship.alive !== b.ship.alive) return a.ship.alive ? -1 : 1;
    if (a.ship.alive && b.ship.alive) {
      const ratioA = a.ship.maxHp > 0 ? a.ship.hp / a.ship.maxHp : 0;
      const ratioB = b.ship.maxHp > 0 ? b.ship.hp / b.ship.maxHp : 0;
      if (Math.abs(ratioB - ratioA) > 0.0001) return ratioB - ratioA;
      if (b.ship.hp !== a.ship.hp) return b.ship.hp - a.ship.hp;
    } else {
      const elimA = a.ship.eliminatedAt ?? 0;
      const elimB = b.ship.eliminatedAt ?? 0;
      if (elimB !== elimA) return elimB - elimA;
    }
    if (b.ship.damageDealt !== a.ship.damageDealt) return b.ship.damageDealt - a.ship.damageDealt;
    if (b.ship.kills !== a.ship.kills) return b.ship.kills - a.ship.kills;
    return computeProsperityScore(b) - computeProsperityScore(a);
  });

  return sorted.map((p, idx) => {
    const hpRatio = p.ship.maxHp > 0 ? Math.max(0, p.ship.hp / p.ship.maxHp) : 0;
    const score = Math.round(
      (p.ship.alive ? 1000 + hpRatio * 500 : 0) +
        p.ship.kills * 250 +
        p.ship.damageDealt * 0.4 +
        p.ship.rearHitsLanded * 60 +
        computeProsperityScore(p) * 0.15,
    );
    return {
      playerId: p.id,
      nickname: p.nickname,
      color: p.color,
      rank: idx + 1,
      score,
      alive: p.ship.alive,
      hpRatio: Number(hpRatio.toFixed(3)),
      hp: Math.round(p.ship.hp),
      maxHp: Math.round(p.ship.maxHp),
      kills: p.ship.kills,
      damageDealt: Math.round(p.ship.damageDealt),
      rearHitsLanded: p.ship.rearHitsLanded,
      hullId: p.hullId,
      modules: [...p.modules],
    };
  });
}

function transitionToShipyard(state: PirateIslandsGameState): PirateIslandsGameState {
  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[state.durationMode];
  const shipyardMs = modeSpec.shipyardDurationSeconds * 1000;
  const players = state.players.map((p) => {
    let nextResources = cloneResources(p.resources);
    const nextBuildings = { ...p.buildings };
    const nextPlots = [...p.plots];
    if (p.activeUpgrade) {
      nextBuildings[p.activeUpgrade.buildingId] = p.activeUpgrade.targetLevel;
      if (p.activeUpgrade.plotIndex !== null && p.activeUpgrade.buildingId !== 'governor') {
        nextPlots[p.activeUpgrade.plotIndex] = p.activeUpgrade.buildingId;
      }
    }
    let expCompleted = p.expeditionsCompleted;
    let expBonus = p.expeditionBonusPct;
    if (p.activeExpedition) {
      const expSpec = PIRATE_EXPEDITION_SPECS[p.activeExpedition.mode];
      nextResources = addResources(nextResources, expSpec.rewardSuccess);
      expCompleted += 1;
      expBonus = Math.min(PIRATE_MAX_EXPEDITION_BONUS_PCT, expBonus + expSpec.bonusPct);
    }
    return {
      ...p,
      isReady: false,
      resources: nextResources,
      plots: nextPlots,
      buildings: nextBuildings,
      activeUpgrade: null,
      activeExpedition: null,
      expeditionsCompleted: expCompleted,
      expeditionBonusPct: expBonus,
    };
  });

  return {
    ...state,
    phase: 'SHIPYARD',
    phaseRemainingMs: shipyardMs,
    phaseTotalMs: shipyardMs,
    activeEvent: null,
    players,
  };
}

function transitionToBattle(state: PirateIslandsGameState): PirateIslandsGameState {
  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[state.durationMode];
  const battleMs = modeSpec.battleDurationSeconds * 1000;
  const spawns = createSpawnPoints(state.players.length);
  const players = state.players.map((p, idx) => {
    const stats = computePirateShipStats({
      hullId: p.hullId,
      modules: p.modules,
      shipyardLevel: p.buildings.shipyard,
      forgeLevel: p.buildings.forge,
      tavernLevel: p.buildings.tavern,
      expeditionBonusPct: p.expeditionBonusPct,
      mode: state.durationMode,
    });
    const sp = spawns[idx] ?? { x: 400, y: 400, headingRad: 0 };
    return {
      ...p,
      isReady: false,
      ship: {
        ...p.ship,
        x: sp.x,
        y: sp.y,
        headingRad: sp.headingRad,
        speed: 0,
        waypointX: null,
        waypointY: null,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        alive: true,
        eliminatedAt: null,
        portCooldownMs: 0,
        starboardCooldownMs: 0,
        mortarCooldownMs: 0,
      },
    };
  });

  return {
    ...state,
    phase: 'BATTLE',
    phaseRemainingMs: battleMs,
    phaseTotalMs: battleMs,
    safeZone: {
      x: PIRATE_SAFE_ZONE_CENTER_X,
      y: PIRATE_SAFE_ZONE_CENTER_Y,
      radius: PIRATE_SAFE_ZONE_MAX_RADIUS,
      maxRadius: PIRATE_SAFE_ZONE_MAX_RADIUS,
      minRadius: PIRATE_SAFE_ZONE_MIN_RADIUS,
    },
    players,
    projectiles: [],
    combatEvents: [],
  };
}

function shouldAdvancePhaseByReady(players: readonly ServerPiratePlayer[]): boolean {
  const connected = players.filter((p) => p.isConnected);
  if (connected.length === 0) return false;
  return connected.every((p) => p.isReady);
}

export function createPirateIslandsGame(
  deps: PartyPackDeps = {},
): GameModule<
  PirateIslandsGameState,
  PirateIslandsPublicState,
  PirateIslandsPrivateState,
  PirateIslandsAction,
  PirateIslandsSettings
> {
  const nowFn = resolveNow(deps);
  const nextInt = resolveNextInt(deps);

  return {
    id: PIRATE_ISLANDS_GAME_ID,
    name: 'Korsan Adaları',
    description:
      'Boş arsalara binalarını kur, küçük teknenle sefer gönder, tersanede gemini donat ve daralan fırtına alanında son korsan ol!',
    minPlayers: PIRATE_ISLANDS_MIN_PLAYERS,
    maxPlayers: PIRATE_ISLANDS_MAX_PLAYERS,
    minPlayersToContinue: PIRATE_ISLANDS_MIN_PLAYERS_TO_CONTINUE,
    tickIntervalMs: 100,
    actionSchema: pirateIslandsActionSchema,
    settingsSchema: pirateIslandsSettingsSchema,

    validateSettings(_players: GamePlayerInfo[], settings: PirateIslandsSettings): string | null {
      if (settings.durationMode === 'dev2m' && process.env.NODE_ENV === 'production') {
        return '2 dakikalık test modu yalnızca yerel geliştirme ortamında kullanılabilir.';
      }
      return null;
    },

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: PirateIslandsSettings,
    ): PirateIslandsGameState {
      const parsed = pirateIslandsSettingsSchema.safeParse(rawSettings ?? {});
      const settings: PirateIslandsSettings = parsed.success
        ? parsed.data
        : DEFAULT_PIRATE_ISLANDS_SETTINGS;
      const mode = settings.durationMode;
      const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[mode];
      const islandMs = modeSpec.islandDurationSeconds * 1000;
      const spawns = createSpawnPoints(players.length);

      const serverPlayers: ServerPiratePlayer[] = players.map((p, idx) => {
        const sp = spawns[idx] ?? { x: 400, y: 400, headingRad: 0 };
        const color = p.color ?? DEFAULT_PLAYER_COLORS[idx % DEFAULT_PLAYER_COLORS.length]!;
        return {
          id: p.id,
          nickname: p.nickname,
          color,
          isConnected: true,
          isReady: false,
          resources: cloneResources(PIRATE_INITIAL_RESOURCES),
          plots: Array.from({ length: PIRATE_ISLAND_PLOT_COUNT }, () => null),
          buildings: {
            governor: 1,
            lumber: 0,
            forge: 0,
            market: 0,
            tavern: 0,
            shipyard: 0,
          },
          activeUpgrade: null,
          workers: {
            total: PIRATE_INITIAL_WORKER_COUNT,
            lumber: 0,
            forge: 0,
            market: 0,
          },
          activeExpedition: null,
          lastExpeditionOutcome: null,
          expeditionsCompleted: 0,
          expeditionBonusPct: 0,
          claimedEventId: null,
          hullId: 'fast',
          modules: [],
          spyReports: {},
          ship: {
            x: sp.x,
            y: sp.y,
            headingRad: sp.headingRad,
            speed: 0,
            waypointX: null,
            waypointY: null,
            hp: 620,
            maxHp: 620,
            alive: true,
            eliminatedAt: null,
            portCooldownMs: 0,
            starboardCooldownMs: 0,
            mortarCooldownMs: 0,
            lastPortFireAt: 0,
            lastStarboardFireAt: 0,
            kills: 0,
            damageDealt: 0,
            rearHitsLanded: 0,
          },
        };
      });

      return {
        phase: 'ISLAND',
        durationMode: mode,
        phaseRemainingMs: islandMs,
        phaseTotalMs: islandMs,
        lastTickMs: nowFn(),
        marketPrices: {
          wood: PIRATE_MARKET_BASE_PRICES.wood,
          iron: PIRATE_MARKET_BASE_PRICES.iron,
        },
        activeEvent: null,
        nextEventInMs: modeSpec.eventIntervalMs,
        eventSeq: 1,
        safeZone: {
          x: PIRATE_SAFE_ZONE_CENTER_X,
          y: PIRATE_SAFE_ZONE_CENTER_Y,
          radius: PIRATE_SAFE_ZONE_MAX_RADIUS,
          maxRadius: PIRATE_SAFE_ZONE_MAX_RADIUS,
          minRadius: PIRATE_SAFE_ZONE_MIN_RADIUS,
        },
        players: serverPlayers,
        projectiles: [],
        combatEvents: [],
        nextProjectileSeq: 1,
        nextEventSeq: 1,
        winReason: null,
        winnerId: null,
        standings: [],
      };
    },

    handleAction(
      state: PirateIslandsGameState,
      playerId: string,
      action: PirateIslandsAction,
    ): GameActionResult<PirateIslandsGameState> {
      if (state.phase === 'FINISHED') {
        return { ok: false, code: ERROR_CODES.INVALID_ACTION, message: 'Oyun zaten sona erdi.' };
      }

      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx === -1) {
        return { ok: false, code: ERROR_CODES.PLAYER_NOT_FOUND, message: 'Oyuncu bulunamadı.' };
      }
      const player = state.players[playerIdx]!;
      const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[state.durationMode];

      if (action.type === 'TOGGLE_READY') {
        if (state.phase !== 'ISLAND' && state.phase !== 'SHIPYARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Hazır durumu yalnızca Ada veya Tersane aşamasında değiştirilebilir.',
          };
        }
        const nextPlayers = state.players.map((p, i) =>
          i === playerIdx ? { ...p, isReady: !p.isReady } : p,
        );
        const nextState: PirateIslandsGameState = { ...state, players: nextPlayers };
        if (shouldAdvancePhaseByReady(nextPlayers)) {
          return {
            ok: true,
            state:
              state.phase === 'ISLAND'
                ? transitionToShipyard(nextState)
                : transitionToBattle(nextState),
          };
        }
        return { ok: true, state: nextState };
      }

      if (action.type === 'MARKET_TRADE') {
        if (state.phase !== 'ISLAND' && state.phase !== 'SHIPYARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Pazar yalnızca Ada veya Tersane aşamasında kullanılabilir.',
          };
        }
        if (state.phase === 'ISLAND' && player.buildings.market < 1) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Pazar takası için önce boş bir arsaya Ticaret İskelesi kurmalısın.',
          };
        }
        const unitPrice = state.marketPrices[action.resource];
        const goldDelta = Math.max(10, Math.round((unitPrice * action.amount) / 50));
        const nextResources = cloneResources(player.resources);
        const nextPrices = { ...state.marketPrices };

        if (action.side === 'buy') {
          if (nextResources.gold < goldDelta) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Alım için ${goldDelta} altın gerekiyor.`,
            };
          }
          nextResources.gold -= goldDelta;
          nextResources[action.resource] += action.amount;
          const bump = Math.max(4, Math.round(unitPrice * 0.08));
          nextPrices[action.resource] = Math.min(PIRATE_MARKET_MAX_PRICE, unitPrice + bump);
        } else {
          if (nextResources[action.resource] < action.amount) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Satmak için en az ${action.amount} kaynak gerekiyor.`,
            };
          }
          const sellGold = Math.max(8, Math.round(goldDelta * 0.88));
          nextResources[action.resource] -= action.amount;
          nextResources.gold += sellGold;
          const drop = Math.max(4, Math.round(unitPrice * 0.08));
          nextPrices[action.resource] = Math.max(PIRATE_MARKET_MIN_PRICE, unitPrice - drop);
        }

        const nextPlayers = state.players.map((p, i) =>
          i === playerIdx ? { ...p, resources: nextResources } : p,
        );
        return { ok: true, state: { ...state, marketPrices: nextPrices, players: nextPlayers } };
      }

      if (state.phase === 'ISLAND') {
        switch (action.type) {
          case 'BUILD_ON_PLOT': {
            if (player.activeUpgrade) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Zaten devam eden bir inşaatın var.',
              };
            }
            if (player.plots[action.plotIndex] !== null) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu arsa zaten dolu.',
              };
            }
            if (player.buildings[action.buildingId] > 0) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu bina adanda zaten kurulu.',
              };
            }
            const cost = getPirateBuildingBuildCost(action.buildingId, state.durationMode);
            if (!canAfford(player.resources, cost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu binayı kurmak için yeterli kaynağın yok.',
              };
            }
            const durationMs = getPirateBuildingUpgradeDurationMs(
              action.buildingId,
              1,
              state.durationMode,
            );
            const nextPlots = [...player.plots];
            nextPlots[action.plotIndex] = action.buildingId;
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    plots: nextPlots,
                    activeUpgrade: {
                      buildingId: action.buildingId,
                      plotIndex: action.plotIndex,
                      targetLevel: 1,
                      remainingMs: durationMs,
                      totalMs: durationMs,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'DEMOLISH_PLOT': {
            const bId = player.plots[action.plotIndex];
            if (!bId) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu arsa zaten boş.',
              };
            }
            if (player.activeUpgrade?.plotIndex === action.plotIndex) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'İnşaatı süren bina yıkılamaz.',
              };
            }
            const baseCost = getPirateBuildingBuildCost(bId, state.durationMode);
            const refund: PirateResourceBundle = {
              gold: Math.round(baseCost.gold * 0.5),
              wood: Math.round(baseCost.wood * 0.5),
              iron: Math.round(baseCost.iron * 0.5),
            };
            const nextPlots = [...player.plots];
            nextPlots[action.plotIndex] = null;
            const nextBuildings = { ...player.buildings, [bId]: 0 };
            const nextWorkers = { ...player.workers };
            if (bId === 'lumber') nextWorkers.lumber = 0;
            if (bId === 'forge') nextWorkers.forge = 0;
            if (bId === 'market') nextWorkers.market = 0;

            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: addResources(p.resources, refund),
                    plots: nextPlots,
                    buildings: nextBuildings,
                    workers: nextWorkers,
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'UPGRADE_BUILDING': {
            if (player.activeUpgrade) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Zaten devam eden bir bina inşaatın var.',
              };
            }
            const currentLevel = player.buildings[action.buildingId];
            if (currentLevel < 1) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Yükseltmeden önce bu binayı boş bir arsaya kurmalısın.',
              };
            }
            if (currentLevel >= modeSpec.maxBuildingLevel) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu bina bu oyun modu için azami seviyeye ulaştı.',
              };
            }
            if (action.buildingId !== 'governor' && currentLevel >= player.buildings.governor) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Önce Korsan Konağı seviyesini yükseltmelisin.',
              };
            }
            const targetLevel = currentLevel + 1;
            const cost = getPirateBuildingUpgradeCost(
              action.buildingId,
              targetLevel,
              state.durationMode,
            );
            if (!canAfford(player.resources, cost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Yükseltme için yeterli kaynağın yok.',
              };
            }
            const durationMs = getPirateBuildingUpgradeDurationMs(
              action.buildingId,
              targetLevel,
              state.durationMode,
            );
            const plotIndex =
              action.buildingId === 'governor'
                ? null
                : player.plots.findIndex((id) => id === action.buildingId);
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    activeUpgrade: {
                      buildingId: action.buildingId,
                      plotIndex: plotIndex === -1 ? null : plotIndex,
                      targetLevel,
                      remainingMs: durationMs,
                      totalMs: durationMs,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'RECRUIT_WORKER': {
            const maxWorkers = getPirateMaxWorkersForTavern(
              player.buildings.tavern,
              state.durationMode,
            );
            if (player.workers.total >= maxWorkers) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Ada işçi kapasitesi dolu. Taverna kur veya yükselt!',
              };
            }
            const goldCost = getPirateWorkerRecruitCostGold(
              player.workers.total,
              state.durationMode,
            );
            if (player.resources.gold < goldCost) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: `İşçi almak için ${goldCost} altın gerekiyor.`,
              };
            }
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: { ...p.resources, gold: p.resources.gold - goldCost },
                    workers: {
                      ...p.workers,
                      total: p.workers.total + 1,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'SET_BUILDING_WORKERS': {
            if (player.buildings[action.buildingId] < 1) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'İşçi atamak için önce bu bina kurulmuş olmalı.',
              };
            }
            const otherAssigned =
              (action.buildingId === 'lumber' ? 0 : player.workers.lumber) +
              (action.buildingId === 'forge' ? 0 : player.workers.forge) +
              (action.buildingId === 'market' ? 0 : player.workers.market);
            const maxForThis = Math.max(0, player.workers.total - otherAssigned);
            if (action.count > maxForThis) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: `En fazla ${maxForThis} işçi atayabilirsin.`,
              };
            }
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    workers: {
                      ...p.workers,
                      [action.buildingId]: action.count,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'START_EXPEDITION': {
            if (player.activeExpedition) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Tekne zaten denizde seferde.',
              };
            }
            const spec = PIRATE_EXPEDITION_SPECS[action.mode];
            const cost: PirateResourceBundle = {
              gold: Math.round(spec.cost.gold * modeSpec.costScale),
              wood: Math.round(spec.cost.wood * modeSpec.costScale),
              iron: Math.round(spec.cost.iron * modeSpec.costScale),
            };
            if (!canAfford(player.resources, cost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Sefer göndermek için yeterli kaynağın yok.',
              };
            }
            const durationMs =
              state.durationMode === 'dev2m' ? Math.round(spec.durationMs * 0.45) : spec.durationMs;
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    activeExpedition: {
                      mode: action.mode,
                      remainingMs: durationMs,
                      totalMs: durationMs,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'CLAIM_EVENT': {
            const ev = state.activeEvent;
            if (!ev || ev.kind === 'storm') {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Şu an toplanabilecek bir olay fırsatı yok.',
              };
            }
            if (player.claimedEventId === ev.id) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu olayın ödülünü zaten aldın.',
              };
            }
            let nextRes = cloneResources(player.resources);
            if (ev.kind === 'merchant_ship') {
              if (nextRes.gold < 90) {
                return {
                  ok: false,
                  code: ERROR_CODES.INVALID_ACTION,
                  message: 'Tüccar paketi için 90 altın gerekiyor.',
                };
              }
              nextRes.gold -= 90;
              nextRes.wood += 140;
              nextRes.iron += 140;
            } else if (ev.kind === 'treasure_map') {
              nextRes = addResources(nextRes, { gold: 160, wood: 0, iron: 60 });
            }
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx ? { ...p, resources: nextRes, claimedEventId: ev.id } : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          default:
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu hamle Ada aşamasında kullanılamaz.',
            };
        }
      }

      if (state.phase === 'SHIPYARD') {
        switch (action.type) {
          case 'SELECT_HULL': {
            if (player.hullId === action.hullId) {
              return { ok: true, state };
            }
            const refundHull = getPirateHullCost(player.hullId, state.durationMode);
            let pool = addResources(player.resources, refundHull);
            const newHullCost = getPirateHullCost(action.hullId, state.durationMode);
            if (!canAfford(pool, newHullCost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu gemi gövdesini seçmek için yeterli kaynağın yok.',
              };
            }
            pool = spendResources(pool, newHullCost);

            const nextSlots = getPirateShipSlotCount(
              action.hullId,
              player.buildings.shipyard,
              state.durationMode,
            );
            const keptModules = player.modules.slice(0, nextSlots);
            const droppedModules = player.modules.slice(nextSlots);
            for (const dropped of droppedModules) {
              pool = addResources(
                pool,
                getPirateModuleCost(dropped, state.durationMode, player.buildings.shipyard),
              );
            }

            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? { ...p, resources: pool, hullId: action.hullId, modules: keptModules }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'EQUIP_MODULE': {
            const maxSlots = getPirateShipSlotCount(
              player.hullId,
              player.buildings.shipyard,
              state.durationMode,
            );
            if (player.modules.length >= maxSlots) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: `Tüm donanım yuvaların (${maxSlots}) dolu. Önce bir modül çıkar.`,
              };
            }
            const cost = getPirateModuleCost(
              action.moduleId,
              state.durationMode,
              player.buildings.shipyard,
            );
            if (!canAfford(player.resources, cost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Bu donanımı takmak için yeterli kaynağın yok.',
              };
            }
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    modules: [...p.modules, action.moduleId],
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'UNEQUIP_MODULE': {
            if (action.slotIndex < 0 || action.slotIndex >= player.modules.length) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Geçersiz donanım yuvası.',
              };
            }
            const removed = player.modules[action.slotIndex]!;
            const refund = getPirateModuleCost(
              removed,
              state.durationMode,
              player.buildings.shipyard,
            );
            const nextModules = player.modules.filter((_, idx) => idx !== action.slotIndex);
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: addResources(p.resources, refund),
                    modules: nextModules,
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'SPY_OPPONENT': {
            if (action.targetPlayerId === playerId) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Kendi gemini gözetleyemezsin.',
              };
            }
            const target = state.players.find((p) => p.id === action.targetPlayerId);
            if (!target) {
              return {
                ok: false,
                code: ERROR_CODES.PLAYER_NOT_FOUND,
                message: 'Gözetlenecek rakip bulunamadı.',
              };
            }
            const spyCost = getPirateSpyCostGold(state.durationMode);
            if (player.resources.gold < spyCost) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: `Gözetleme için ${spyCost} altın gerekiyor.`,
              };
            }
            const targetStats = computePirateShipStats({
              hullId: target.hullId,
              modules: target.modules,
              shipyardLevel: target.buildings.shipyard,
              forgeLevel: target.buildings.forge,
              tavernLevel: target.buildings.tavern,
              expeditionBonusPct: target.expeditionBonusPct,
              mode: state.durationMode,
            });
            const report: PirateSpyReportPublic = {
              targetPlayerId: target.id,
              targetNickname: target.nickname,
              hullId: target.hullId,
              maxSlots: targetStats.maxSlots,
              modules: [...target.modules],
              stats: targetStats,
              scoutedAtMs: nowFn(),
            };
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: { ...p.resources, gold: p.resources.gold - spyCost },
                    spyReports: { ...p.spyReports, [target.id]: report },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          default:
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu hamle Tersane aşamasında kullanılamaz.',
            };
        }
      }

      if (state.phase === 'BATTLE') {
        if (!player.ship.alive) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Gemin battığı için izleyici modundasın.',
          };
        }
        const stats = computePirateShipStats({
          hullId: player.hullId,
          modules: player.modules,
          shipyardLevel: player.buildings.shipyard,
          forgeLevel: player.buildings.forge,
          tavernLevel: player.buildings.tavern,
          expeditionBonusPct: player.expeditionBonusPct,
          mode: state.durationMode,
        });

        switch (action.type) {
          case 'STEER_SHIP': {
            const tx = Math.max(
              stats.radius,
              Math.min(PIRATE_ISLANDS_ARENA_WIDTH - stats.radius, action.x),
            );
            const ty = Math.max(
              stats.radius,
              Math.min(PIRATE_ISLANDS_ARENA_HEIGHT - stats.radius, action.y),
            );
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx ? { ...p, ship: { ...p.ship, waypointX: tx, waypointY: ty } } : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'STOP_SHIP': {
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx ? { ...p, ship: { ...p.ship, waypointX: null, waypointY: null } } : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'FIRE_MORTAR': {
            if (!stats.hasMortar) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Geminde havan topu yok.',
              };
            }
            if (player.ship.mortarCooldownMs > 0) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Havan henüz dolmadı.',
              };
            }
            const dx = action.x - player.ship.x;
            const dy = action.y - player.ship.y;
            const rawDist = Math.hypot(dx, dy);
            const clampedDist = Math.max(
              PIRATE_MORTAR_MIN_RANGE,
              Math.min(PIRATE_MORTAR_MAX_RANGE, rawDist),
            );
            const angle = rawDist > 0.001 ? Math.atan2(dy, dx) : player.ship.headingRad;
            const targetX = Math.max(
              40,
              Math.min(
                PIRATE_ISLANDS_ARENA_WIDTH - 40,
                player.ship.x + Math.cos(angle) * clampedDist,
              ),
            );
            const targetY = Math.max(
              40,
              Math.min(
                PIRATE_ISLANDS_ARENA_HEIGHT - 40,
                player.ship.y + Math.sin(angle) * clampedDist,
              ),
            );

            const proj: ServerPirateProjectile = {
              id: `pr-${state.nextProjectileSeq}`,
              kind: 'mortar',
              ownerId: player.id,
              startX: player.ship.x,
              startY: player.ship.y,
              targetX,
              targetY,
              x: player.ship.x,
              y: player.ship.y,
              vx: (targetX - player.ship.x) / (PIRATE_MORTAR_FLIGHT_MS / 1000),
              vy: (targetY - player.ship.y) / (PIRATE_MORTAR_FLIGHT_MS / 1000),
              elapsedMs: 0,
              durationMs: PIRATE_MORTAR_FLIGHT_MS,
              damage: stats.mortarDamage,
              aoeRadius: PIRATE_MORTAR_AOE_RADIUS,
            };

            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? { ...p, ship: { ...p.ship, mortarCooldownMs: stats.mortarCooldownMs } }
                : p,
            );
            return {
              ok: true,
              state: {
                ...state,
                players: nextPlayers,
                projectiles: [...state.projectiles, proj],
                nextProjectileSeq: state.nextProjectileSeq + 1,
              },
            };
          }

          default:
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu hamle Deniz Savaşı aşamasında kullanılamaz.',
            };
        }
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Bu aşama için hamle henüz desteklenmiyor.',
      };
    },

    onTick(state: PirateIslandsGameState, dtMs: number): PirateIslandsGameState {
      if (state.phase === 'FINISHED') {
        return state;
      }
      const clampedDtMs = Math.max(0, Math.min(2_000, dtMs));
      if (clampedDtMs === 0) return state;
      const dtSec = clampedDtMs / 1000;
      const now = nowFn();

      if (state.phase === 'ISLAND') {
        const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[state.durationMode];
        const nextRemaining = Math.max(0, state.phaseRemainingMs - clampedDtMs);

        // Periyodik ada olayları (2-3 dk'da bir; dev2m'de 32 sn)
        let nextEvent = state.activeEvent;
        let nextEventInMs = state.nextEventInMs;
        let eventSeq = state.eventSeq;
        if (nextEvent) {
          const rem = nextEvent.remainingMs - clampedDtMs;
          if (rem <= 0) {
            nextEvent = null;
            nextEventInMs = modeSpec.eventIntervalMs;
          } else {
            nextEvent = { ...nextEvent, remainingMs: rem };
          }
        } else {
          nextEventInMs -= clampedDtMs;
          if (nextEventInMs <= 0) {
            const kind =
              PIRATE_ISLAND_EVENT_KINDS[(eventSeq - 1) % PIRATE_ISLAND_EVENT_KINDS.length]!;
            const meta = EVENT_META[kind];
            nextEvent = {
              id: eventSeq,
              kind,
              title: meta.title,
              description: meta.description,
              remainingMs: meta.durationMs,
              totalMs: meta.durationMs,
            };
            eventSeq += 1;
            nextEventInMs = modeSpec.eventIntervalMs;
          }
        }

        // Pazar fiyatları zamanla baz fiyata yavaşça döner
        const driftToward = (cur: number, base: number) => {
          if (Math.abs(cur - base) < 0.2) return base;
          const step = Math.sign(base - cur) * Math.min(Math.abs(base - cur), dtSec * 0.25);
          return Number((cur + step).toFixed(2));
        };
        const nextMarketPrices: PirateMarketPrices = {
          wood: driftToward(state.marketPrices.wood, PIRATE_MARKET_BASE_PRICES.wood),
          iron: driftToward(state.marketPrices.iron, PIRATE_MARKET_BASE_PRICES.iron),
        };

        const activeKind = nextEvent?.kind ?? null;
        const nextPlayers = state.players.map((p) => {
          const rates = computePlayerRatesPerSec(p, state.durationMode, activeKind);
          let nextResources: PirateResourceBundle = {
            gold: p.resources.gold + rates.gold * dtSec,
            wood: p.resources.wood + rates.wood * dtSec,
            iron: p.resources.iron + rates.iron * dtSec,
          };
          const nextBuildings = { ...p.buildings };
          let nextUpgrade = p.activeUpgrade;
          if (nextUpgrade) {
            const rem = nextUpgrade.remainingMs - clampedDtMs;
            if (rem <= 0) {
              nextBuildings[nextUpgrade.buildingId] = nextUpgrade.targetLevel;
              nextUpgrade = null;
            } else {
              nextUpgrade = { ...nextUpgrade, remainingMs: rem };
            }
          }

          let nextExp = p.activeExpedition;
          let lastOutcome = p.lastExpeditionOutcome;
          let expCompleted = p.expeditionsCompleted;
          let expBonus = p.expeditionBonusPct;
          if (nextExp) {
            const rem = nextExp.remainingMs - clampedDtMs;
            if (rem <= 0) {
              const spec = PIRATE_EXPEDITION_SPECS[nextExp.mode];
              const chance =
                activeKind === 'storm' ? spec.stormSuccessChancePct : spec.successChancePct;
              const roll = nextInt(1, 100);
              const success = roll <= chance;
              const rawReward = success ? spec.rewardSuccess : spec.rewardFail;
              const scale = modeSpec.costScale;
              const reward: PirateResourceBundle = {
                gold: Math.round(rawReward.gold * scale),
                wood: Math.round(rawReward.wood * scale),
                iron: Math.round(rawReward.iron * scale),
              };
              nextResources = addResources(nextResources, reward);
              expCompleted += 1;
              if (success) {
                expBonus = Math.min(PIRATE_MAX_EXPEDITION_BONUS_PCT, expBonus + spec.bonusPct);
              }
              lastOutcome = { mode: nextExp.mode, success, reward, atMs: now };
              nextExp = null;
            } else {
              nextExp = { ...nextExp, remainingMs: rem };
            }
          }
          return {
            ...p,
            resources: nextResources,
            buildings: nextBuildings,
            activeUpgrade: nextUpgrade,
            activeExpedition: nextExp,
            lastExpeditionOutcome: lastOutcome,
            expeditionsCompleted: expCompleted,
            expeditionBonusPct: expBonus,
          };
        });

        const updated: PirateIslandsGameState = {
          ...state,
          phaseRemainingMs: nextRemaining,
          lastTickMs: now,
          marketPrices: nextMarketPrices,
          activeEvent: nextEvent,
          nextEventInMs,
          eventSeq,
          players: nextPlayers,
        };
        if (nextRemaining <= 0) {
          return transitionToShipyard(updated);
        }
        return updated;
      }

      if (state.phase === 'SHIPYARD') {
        const nextRemaining = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        const updated: PirateIslandsGameState = {
          ...state,
          phaseRemainingMs: nextRemaining,
          lastTickMs: now,
        };
        if (nextRemaining <= 0) {
          return transitionToBattle(updated);
        }
        return updated;
      }

      if (state.phase === 'BATTLE') {
        const nextRemaining = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        const elapsedBattleMs = state.phaseTotalMs - nextRemaining;
        const shrinkSpan = Math.max(1, state.phaseTotalMs - PIRATE_SAFE_ZONE_SHRINK_DELAY_MS);
        const shrinkProgress = Math.max(
          0,
          Math.min(1, (elapsedBattleMs - PIRATE_SAFE_ZONE_SHRINK_DELAY_MS) / shrinkSpan),
        );
        const nextSafeRadius = Math.round(
          PIRATE_SAFE_ZONE_MAX_RADIUS -
            (PIRATE_SAFE_ZONE_MAX_RADIUS - PIRATE_SAFE_ZONE_MIN_RADIUS) * shrinkProgress,
        );
        const nextSafeZone: PirateSafeZonePublic = {
          ...state.safeZone,
          radius: nextSafeRadius,
        };

        let projSeq = state.nextProjectileSeq;
        let eventSeq = state.nextEventSeq;
        const events = state.combatEvents.filter((ev) => now - ev.atMs <= 2_500);
        const pushEvent = (ev: Omit<PirateCombatEventPublic, 'id' | 'atMs'>) => {
          events.push({ ...ev, id: eventSeq, atMs: now });
          eventSeq += 1;
        };

        const statsById = new Map<string, ReturnType<typeof computePirateShipStats>>();
        for (const p of state.players) {
          statsById.set(
            p.id,
            computePirateShipStats({
              hullId: p.hullId,
              modules: p.modules,
              shipyardLevel: p.buildings.shipyard,
              forgeLevel: p.buildings.forge,
              tavernLevel: p.buildings.tavern,
              expeditionBonusPct: p.expeditionBonusPct,
              mode: state.durationMode,
            }),
          );
        }

        // 1. Gemi hareketi, çarpışma, onarım, güvenli alan fırtına hasarı ve cooldown azaltma
        const nextPlayers = state.players.map((p) => {
          if (!p.ship.alive) return p;
          const st = statsById.get(p.id)!;
          let { x, y, headingRad, speed, waypointX, waypointY, hp, eliminatedAt } = p.ship;
          let alive: boolean = p.ship.alive;

          if (!p.isConnected) {
            headingRad = normalizeAngle(headingRad + st.turnRateRad * 0.45 * dtSec);
            speed = st.speed * 0.45;
          } else if (waypointX !== null && waypointY !== null) {
            const dx = waypointX - x;
            const dy = waypointY - y;
            const dist = Math.hypot(dx, dy);
            if (dist < 18) {
              waypointX = null;
              waypointY = null;
              speed = Math.max(0, speed - st.speed * 1.4 * dtSec);
            } else {
              const targetAngle = Math.atan2(dy, dx);
              const diff = shortestAngleDiff(headingRad, targetAngle);
              const maxTurn = st.turnRateRad * dtSec;
              headingRad =
                Math.abs(diff) <= maxTurn
                  ? targetAngle
                  : normalizeAngle(headingRad + Math.sign(diff) * maxTurn);
              speed = Math.min(st.speed, speed + st.speed * 1.8 * dtSec);
            }
          } else {
            speed = Math.max(0, speed - st.speed * 1.5 * dtSec);
          }

          if (speed > 0.5) {
            const rawX = x + Math.cos(headingRad) * speed * dtSec;
            const rawY = y + Math.sin(headingRad) * speed * dtSec;
            const resolved = resolveShipPosition(rawX, rawY, st.radius);
            x = resolved.x;
            y = resolved.y;
          }

          if (st.regenPerSec > 0 && hp < st.maxHp) {
            hp = Math.min(st.maxHp, hp + st.regenPerSec * dtSec);
          }

          // Daralan güvenli alan dışındaki fırtına hasarı
          const distFromCenter = Math.hypot(x - nextSafeZone.x, y - nextSafeZone.y);
          if (distFromCenter > nextSafeZone.radius) {
            const stormDmg = PIRATE_SAFE_ZONE_DAMAGE_PER_SEC * dtSec;
            hp = Math.max(0, hp - stormDmg);
            if (hp <= 0) {
              alive = false;
              eliminatedAt = now;
              pushEvent({ kind: 'sunk', x: Math.round(x), y: Math.round(y), targetPlayerId: p.id });
            }
          }

          return {
            ...p,
            ship: {
              ...p.ship,
              x,
              y,
              headingRad,
              speed,
              waypointX,
              waypointY,
              hp,
              alive,
              eliminatedAt,
              portCooldownMs: Math.max(0, p.ship.portCooldownMs - clampedDtMs),
              starboardCooldownMs: Math.max(0, p.ship.starboardCooldownMs - clampedDtMs),
              mortarCooldownMs: Math.max(0, p.ship.mortarCooldownMs - clampedDtMs),
            },
          };
        });

        const spawnedProjectiles: ServerPirateProjectile[] = [];
        const BROADSIDES_HALF_ARC = 0.91;
        const CANNON_SPEED = 560;

        // 2. Otomatik İskele & Sancak Yan Top Ateşi
        for (const attacker of nextPlayers) {
          if (!attacker.ship.alive) continue;
          const st = statsById.get(attacker.id)!;

          const sides: Array<{
            side: 'port' | 'starboard';
            normalAngle: number;
            ready: boolean;
          }> = [
            {
              side: 'port',
              normalAngle: normalizeAngle(attacker.ship.headingRad - Math.PI / 2),
              ready: attacker.ship.portCooldownMs <= 0,
            },
            {
              side: 'starboard',
              normalAngle: normalizeAngle(attacker.ship.headingRad + Math.PI / 2),
              ready: attacker.ship.starboardCooldownMs <= 0,
            },
          ];

          for (const sideInfo of sides) {
            if (!sideInfo.ready) continue;
            let bestTarget: ServerPiratePlayer | null = null;
            let bestDist = Infinity;

            for (const target of nextPlayers) {
              if (target.id === attacker.id || !target.ship.alive) continue;
              const dx = target.ship.x - attacker.ship.x;
              const dy = target.ship.y - attacker.ship.y;
              const dist = Math.hypot(dx, dy);
              if (dist > st.cannonRange || dist >= bestDist) continue;

              const angleToTarget = Math.atan2(dy, dx);
              if (
                Math.abs(shortestAngleDiff(sideInfo.normalAngle, angleToTarget)) >
                BROADSIDES_HALF_ARC
              ) {
                continue;
              }
              if (
                segmentBlockedByObstacle(
                  attacker.ship.x,
                  attacker.ship.y,
                  target.ship.x,
                  target.ship.y,
                )
              ) {
                continue;
              }
              bestTarget = target;
              bestDist = dist;
            }

            if (bestTarget) {
              const dx = bestTarget.ship.x - attacker.ship.x;
              const dy = bestTarget.ship.y - attacker.ship.y;
              const dist = Math.max(1, Math.hypot(dx, dy));
              const vx = (dx / dist) * CANNON_SPEED;
              const vy = (dy / dist) * CANNON_SPEED;
              const durationMs = Math.max(
                200,
                Math.round((st.cannonRange / CANNON_SPEED) * 1000) + 120,
              );

              spawnedProjectiles.push({
                id: `pr-${projSeq}`,
                kind: 'cannonball',
                ownerId: attacker.id,
                startX: attacker.ship.x,
                startY: attacker.ship.y,
                targetX: bestTarget.ship.x,
                targetY: bestTarget.ship.y,
                x: attacker.ship.x,
                y: attacker.ship.y,
                vx,
                vy,
                elapsedMs: 0,
                durationMs,
                damage: st.cannonDamage,
                aoeRadius: 0,
              });
              projSeq += 1;

              if (sideInfo.side === 'port') {
                attacker.ship.portCooldownMs = st.cannonCooldownMs;
                attacker.ship.lastPortFireAt = now;
              } else {
                attacker.ship.starboardCooldownMs = st.cannonCooldownMs;
                attacker.ship.lastStarboardFireAt = now;
              }
            }
          }
        }

        const applyDamageToShip = (
          target: ServerPiratePlayer,
          attackerId: string,
          rawDmg: number,
          projDirX: number,
          projDirY: number,
          hitX: number,
          hitY: number,
        ) => {
          const tStats = statsById.get(target.id)!;
          const dirLen = Math.hypot(projDirX, projDirY);
          const ux = dirLen > 0.001 ? projDirX / dirLen : 0;
          const uy = dirLen > 0.001 ? projDirY / dirLen : 0;
          const shipFwdX = Math.cos(target.ship.headingRad);
          const shipFwdY = Math.sin(target.ship.headingRad);
          const dot = ux * shipFwdX + uy * shipFwdY;
          const isRearHit = dot >= 0.5;
          const rearMult = isRearHit ? PIRATE_REAR_HIT_MULTIPLIER : 1;
          const finalDmg = Math.max(5, Math.round(rawDmg * rearMult * (1 - tStats.armorPct / 100)));

          target.ship.hp = Math.max(0, target.ship.hp - finalDmg);
          const attacker = nextPlayers.find((p) => p.id === attackerId);
          if (attacker) {
            attacker.ship.damageDealt += finalDmg;
            if (isRearHit) attacker.ship.rearHitsLanded += 1;
          }

          pushEvent({
            kind: isRearHit ? 'rear_hit' : 'hit',
            x: Math.round(hitX),
            y: Math.round(hitY),
            damage: finalDmg,
            targetPlayerId: target.id,
          });

          if (target.ship.hp <= 0 && target.ship.alive) {
            target.ship.alive = false;
            target.ship.eliminatedAt = now;
            if (attacker) attacker.ship.kills += 1;
            pushEvent({
              kind: 'sunk',
              x: Math.round(target.ship.x),
              y: Math.round(target.ship.y),
              targetPlayerId: target.id,
            });
          }
        };

        // 3. Mermileri ilerlet ve çarpışmaları çöz
        const activeProjectiles: ServerPirateProjectile[] = [];
        for (const pr of [...state.projectiles, ...spawnedProjectiles]) {
          const nextElapsed = pr.elapsedMs + clampedDtMs;
          const nextX = pr.x + pr.vx * dtSec;
          const nextY = pr.y + pr.vy * dtSec;

          if (pr.kind === 'cannonball') {
            let blocked = false;
            for (const obs of PIRATE_ISLANDS_OBSTACLES) {
              if (obs.blocksBroadside && Math.hypot(nextX - obs.x, nextY - obs.y) <= obs.radius) {
                blocked = true;
                break;
              }
            }
            if (blocked) {
              pushEvent({ kind: 'blocked', x: Math.round(nextX), y: Math.round(nextY) });
              continue;
            }

            let hitTarget: ServerPiratePlayer | null = null;
            for (const candidate of nextPlayers) {
              if (candidate.id === pr.ownerId || !candidate.ship.alive) continue;
              const cStats = statsById.get(candidate.id)!;
              if (
                Math.hypot(nextX - candidate.ship.x, nextY - candidate.ship.y) <=
                cStats.radius + 8
              ) {
                hitTarget = candidate;
                break;
              }
            }
            if (hitTarget) {
              applyDamageToShip(hitTarget, pr.ownerId, pr.damage, pr.vx, pr.vy, nextX, nextY);
              continue;
            }

            if (nextElapsed >= pr.durationMs) {
              pushEvent({ kind: 'splash', x: Math.round(nextX), y: Math.round(nextY) });
              continue;
            }

            activeProjectiles.push({ ...pr, x: nextX, y: nextY, elapsedMs: nextElapsed });
          } else {
            if (nextElapsed >= pr.durationMs) {
              let anyHit = false;
              for (const candidate of nextPlayers) {
                if (candidate.id === pr.ownerId || !candidate.ship.alive) continue;
                const cStats = statsById.get(candidate.id)!;
                const dist = Math.hypot(
                  candidate.ship.x - pr.targetX,
                  candidate.ship.y - pr.targetY,
                );
                if (dist <= pr.aoeRadius + cStats.radius * 0.5) {
                  anyHit = true;
                  const falloff = Math.max(
                    0.55,
                    1 - (dist / (pr.aoeRadius + cStats.radius)) * 0.45,
                  );
                  applyDamageToShip(
                    candidate,
                    pr.ownerId,
                    pr.damage * falloff,
                    pr.targetX - pr.startX,
                    pr.targetY - pr.startY,
                    candidate.ship.x,
                    candidate.ship.y,
                  );
                }
              }
              if (!anyHit) {
                pushEvent({ kind: 'splash', x: Math.round(pr.targetX), y: Math.round(pr.targetY) });
              }
              continue;
            }
            activeProjectiles.push({ ...pr, x: nextX, y: nextY, elapsedMs: nextElapsed });
          }
        }

        const trimmedEvents = events.slice(-24);
        const alivePlayers = nextPlayers.filter((p) => p.ship.alive);

        if (alivePlayers.length <= 1) {
          const standings = computeStandings(nextPlayers);
          return {
            ...state,
            phase: 'FINISHED',
            phaseRemainingMs: 0,
            lastTickMs: now,
            safeZone: nextSafeZone,
            players: nextPlayers,
            projectiles: [],
            combatEvents: trimmedEvents,
            nextProjectileSeq: projSeq,
            nextEventSeq: eventSeq,
            winReason: 'last_ship',
            winnerId: standings[0]?.playerId ?? null,
            standings,
          };
        }

        if (nextRemaining <= 0) {
          const standings = computeStandings(nextPlayers);
          return {
            ...state,
            phase: 'FINISHED',
            phaseRemainingMs: 0,
            lastTickMs: now,
            safeZone: nextSafeZone,
            players: nextPlayers,
            projectiles: [],
            combatEvents: trimmedEvents,
            nextProjectileSeq: projSeq,
            nextEventSeq: eventSeq,
            winReason: 'hp_ratio',
            winnerId: standings[0]?.playerId ?? null,
            standings,
          };
        }

        return {
          ...state,
          phaseRemainingMs: nextRemaining,
          lastTickMs: now,
          safeZone: nextSafeZone,
          players: nextPlayers,
          projectiles: activeProjectiles,
          combatEvents: trimmedEvents,
          nextProjectileSeq: projSeq,
          nextEventSeq: eventSeq,
        };
      }

      return state;
    },

    onPlayerLeave(
      state: PirateIslandsGameState,
      playerId: string,
      permanent = false,
    ): PirateIslandsGameState {
      const exists = state.players.some((p) => p.id === playerId);
      if (!exists) return state;

      const nextPlayers = state.players.map((p) => {
        if (p.id !== playerId) return p;
        return {
          ...p,
          isConnected: false,
          ship: permanent ? { ...p.ship, alive: false, hp: 0, eliminatedAt: nowFn() } : p.ship,
        };
      });

      if (permanent && state.phase === 'BATTLE') {
        const alivePlayers = nextPlayers.filter((p) => p.ship.alive);
        if (alivePlayers.length <= 1) {
          const standings = computeStandings(nextPlayers);
          return {
            ...state,
            phase: 'FINISHED',
            phaseRemainingMs: 0,
            players: nextPlayers,
            winReason: 'last_ship',
            winnerId: standings[0]?.playerId ?? null,
            standings,
          };
        }
      }

      if (
        (state.phase === 'ISLAND' || state.phase === 'SHIPYARD') &&
        shouldAdvancePhaseByReady(nextPlayers)
      ) {
        const nextState = { ...state, players: nextPlayers };
        return state.phase === 'ISLAND'
          ? transitionToShipyard(nextState)
          : transitionToBattle(nextState);
      }

      return { ...state, players: nextPlayers };
    },

    onPlayerReturn(state: PirateIslandsGameState, playerId: string): PirateIslandsGameState {
      const exists = state.players.some((p) => p.id === playerId);
      if (!exists) return state;
      return {
        ...state,
        players: state.players.map((p) => (p.id === playerId ? { ...p, isConnected: true } : p)),
      };
    },

    getPublicState(state: PirateIslandsGameState): PirateIslandsPublicState {
      const ships: PirateBattleShipPublic[] =
        state.phase === 'BATTLE' || state.phase === 'FINISHED'
          ? state.players.map((p) => {
              const stats = computePirateShipStats({
                hullId: p.hullId,
                modules: p.modules,
                shipyardLevel: p.buildings.shipyard,
                forgeLevel: p.buildings.forge,
                tavernLevel: p.buildings.tavern,
                expeditionBonusPct: p.expeditionBonusPct,
                mode: state.durationMode,
              });
              return {
                playerId: p.id,
                nickname: p.nickname,
                color: p.color,
                hullId: p.hullId,
                x: Math.round(p.ship.x),
                y: Math.round(p.ship.y),
                headingRad: Number(p.ship.headingRad.toFixed(3)),
                speed: Math.round(p.ship.speed),
                maxSpeed: stats.speed,
                waypointX: p.ship.waypointX !== null ? Math.round(p.ship.waypointX) : null,
                waypointY: p.ship.waypointY !== null ? Math.round(p.ship.waypointY) : null,
                hp: Math.round(p.ship.hp),
                maxHp: p.ship.maxHp,
                alive: p.ship.alive,
                hasMortar: stats.hasMortar,
                mortarCooldownMs: Math.round(p.ship.mortarCooldownMs),
                mortarMaxCooldownMs: stats.mortarCooldownMs,
                portCooldownMs: Math.round(p.ship.portCooldownMs),
                starboardCooldownMs: Math.round(p.ship.starboardCooldownMs),
                lastPortFireAt: p.ship.lastPortFireAt,
                lastStarboardFireAt: p.ship.lastStarboardFireAt,
                kills: p.ship.kills,
                damageDealt: Math.round(p.ship.damageDealt),
                rearHitsLanded: p.ship.rearHitsLanded,
              };
            })
          : [];

      const projectiles: PirateProjectilePublic[] = state.projectiles.map((pr) => ({
        id: pr.id,
        kind: pr.kind,
        ownerId: pr.ownerId,
        startX: Math.round(pr.startX),
        startY: Math.round(pr.startY),
        x: Math.round(pr.x),
        y: Math.round(pr.y),
        targetX: Math.round(pr.targetX),
        targetY: Math.round(pr.targetY),
        progress: Number(Math.min(1, pr.elapsedMs / Math.max(1, pr.durationMs)).toFixed(3)),
        aoeRadius: pr.aoeRadius,
      }));

      return {
        phase: state.phase,
        durationMode: state.durationMode,
        phaseRemainingMs: Math.round(state.phaseRemainingMs),
        phaseTotalMs: state.phaseTotalMs,
        serverNowMs: state.lastTickMs,
        marketPrices: {
          wood: Math.round(state.marketPrices.wood),
          iron: Math.round(state.marketPrices.iron),
        },
        activeEvent: state.activeEvent ? { ...state.activeEvent } : null,
        safeZone: { ...state.safeZone },
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          color: p.color,
          isConnected: p.isConnected,
          isReady: p.isReady,
          prosperityScore: computeProsperityScore(p),
          alive: p.ship.alive,
          kills: p.ship.kills,
          damageDealt: Math.round(p.ship.damageDealt),
          rearHitsLanded: p.ship.rearHitsLanded,
          hp: Math.round(p.ship.hp),
          maxHp: p.ship.maxHp,
          hpRatio: p.ship.maxHp > 0 ? Number((p.ship.hp / p.ship.maxHp).toFixed(3)) : 0,
          hullId: state.phase === 'BATTLE' || state.phase === 'FINISHED' ? p.hullId : 'fast',
        })),
        obstacles: PIRATE_ISLANDS_OBSTACLES,
        ships,
        projectiles,
        combatEvents: state.combatEvents,
        winReason: state.winReason,
        winnerId: state.winnerId,
        standings: state.standings,
      };
    },

    getPrivateState(
      state: PirateIslandsGameState,
      playerId: string,
    ): PirateIslandsPrivateState | null {
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return null;
      const maxWorkers = getPirateMaxWorkersForTavern(player.buildings.tavern, state.durationMode);
      const unassigned = Math.max(
        0,
        player.workers.total - player.workers.lumber - player.workers.forge - player.workers.market,
      );
      const shipStats = computePirateShipStats({
        hullId: player.hullId,
        modules: player.modules,
        shipyardLevel: player.buildings.shipyard,
        forgeLevel: player.buildings.forge,
        tavernLevel: player.buildings.tavern,
        expeditionBonusPct: player.expeditionBonusPct,
        mode: state.durationMode,
      });

      return {
        playerId: player.id,
        resources: {
          gold: Math.floor(player.resources.gold),
          wood: Math.floor(player.resources.wood),
          iron: Math.floor(player.resources.iron),
        },
        ratesPerSec: computePlayerRatesPerSec(
          player,
          state.durationMode,
          state.activeEvent?.kind ?? null,
        ),
        plots: [...player.plots],
        buildings: { ...player.buildings },
        activeUpgrade: player.activeUpgrade ? { ...player.activeUpgrade } : null,
        workers: {
          total: player.workers.total,
          max: maxWorkers,
          unassigned,
          lumber: player.workers.lumber,
          forge: player.workers.forge,
          market: player.workers.market,
        },
        activeExpedition: player.activeExpedition ? { ...player.activeExpedition } : null,
        lastExpeditionOutcome: player.lastExpeditionOutcome
          ? { ...player.lastExpeditionOutcome }
          : null,
        expeditionsCompleted: player.expeditionsCompleted,
        expeditionBonusPct: player.expeditionBonusPct,
        eventClaimed: state.activeEvent !== null && player.claimedEventId === state.activeEvent.id,
        hullId: player.hullId,
        modules: [...player.modules],
        shipStats,
        spyReports: { ...player.spyReports },
        isSpectator: state.phase === 'BATTLE' && !player.ship.alive,
      };
    },

    isFinished(state: PirateIslandsGameState): boolean {
      return state.phase === 'FINISHED';
    },

    getFinalStandings(state: PirateIslandsGameState): GameFinalStanding[] {
      const list = state.standings.length > 0 ? state.standings : computeStandings(state.players);
      return list.map((s) => ({
        playerId: s.playerId,
        nickname: s.nickname,
        score: s.score,
        rank: s.rank,
      }));
    },
  };
}

export const pirateIslandsGame = createPirateIslandsGame();
