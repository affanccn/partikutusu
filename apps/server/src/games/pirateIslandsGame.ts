import {
  DEFAULT_PIRATE_ISLANDS_SETTINGS,
  ERROR_CODES,
  PIRATE_BUILDING_IDS,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_INITIAL_RESOURCES,
  PIRATE_INITIAL_WORKERS,
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  PIRATE_ISLANDS_MAX_PLAYERS,
  PIRATE_ISLANDS_MIN_PLAYERS,
  PIRATE_ISLANDS_MIN_PLAYERS_TO_CONTINUE,
  PIRATE_ISLANDS_OBSTACLES,
  PIRATE_MAX_EXPEDITION_BONUS_PCT,
  computePirateShipStats,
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
  type PirateHullId,
  type PirateIslandsAction,
  type PirateIslandsDurationMode,
  type PirateIslandsPhase,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PirateIslandsSettings,
  type PirateIslandsStandingPublic,
  type PirateModuleId,
  type PirateProjectilePublic,
  type PirateResourceBundle,
  type PirateResourceKind,
  type PirateSpyReportPublic,
  type PlayerColorId,
} from '@parti/shared';
import { resolveNow, type PartyPackDeps } from './partyPackHelpers';

interface ServerPiratePlayer {
  id: string;
  nickname: string;
  color: PlayerColorId;
  isConnected: boolean;
  isReady: boolean;
  resources: PirateResourceBundle;
  buildings: Record<PirateBuildingId, number>;
  activeUpgrade: PirateActiveUpgradePublic | null;
  workers: {
    total: number;
    wood: number;
    iron: number;
    gold: number;
  };
  activeExpedition: PirateActiveExpeditionPublic | null;
  expeditionsCompleted: number;
  expeditionBonusPct: number;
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

function cloneResources(r: PirateResourceBundle): PirateResourceBundle {
  return { gold: r.gold, wood: r.wood, iron: r.iron };
}

function canAfford(have: PirateResourceBundle, cost: PirateResourceBundle): boolean {
  return have.gold >= cost.gold && have.wood >= cost.wood && have.iron >= cost.iron;
}

function spendResources(have: PirateResourceBundle, cost: PirateResourceBundle): PirateResourceBundle {
  return {
    gold: Math.max(0, have.gold - cost.gold),
    wood: Math.max(0, have.wood - cost.wood),
    iron: Math.max(0, have.iron - cost.iron),
  };
}

function addResources(have: PirateResourceBundle, gain: PirateResourceBundle): PirateResourceBundle {
  return {
    gold: have.gold + gain.gold,
    wood: have.wood + gain.wood,
    iron: have.iron + gain.iron,
  };
}

export function computePlayerRatesPerSec(
  player: ServerPiratePlayer,
  mode: PirateIslandsDurationMode,
): PirateResourceBundle {
  const gatherScale = PIRATE_ISLANDS_DURATION_SPECS[mode].gatherScale;
  const lumberFactor = 1 + Math.max(0, player.buildings.lumber - 1) * 0.3;
  const forgeFactor = 1 + Math.max(0, player.buildings.forge - 1) * 0.3;
  const marketFactor = 1 + Math.max(0, player.buildings.market - 1) * 0.3;
  const governorPassive = 0.8 + (player.buildings.governor - 1) * 0.45;

  return {
    gold: Number(((governorPassive + player.workers.gold * 2.2 * marketFactor) * gatherScale).toFixed(2)),
    wood: Number(((governorPassive * 0.9 + player.workers.wood * 2.4 * lumberFactor) * gatherScale).toFixed(2)),
    iron: Number(((governorPassive * 0.55 + player.workers.iron * 1.6 * forgeFactor) * gatherScale).toFixed(2)),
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
  const rx = 930;
  const ry = 540;
  const points: Array<{ x: number; y: number; headingRad: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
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
    if (p.activeUpgrade) {
      nextBuildings[p.activeUpgrade.buildingId] = p.activeUpgrade.targetLevel;
    }
    let expCompleted = p.expeditionsCompleted;
    let expBonus = p.expeditionBonusPct;
    if (p.activeExpedition) {
      const expSpec = PIRATE_EXPEDITION_SPECS[p.activeExpedition.tier];
      nextResources = addResources(nextResources, expSpec.rewardMin);
      expCompleted += 1;
      expBonus = Math.min(PIRATE_MAX_EXPEDITION_BONUS_PCT, expBonus + expSpec.bonusPct);
    }
    return {
      ...p,
      isReady: false,
      resources: nextResources,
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

  return {
    id: PIRATE_ISLANDS_GAME_ID,
    name: 'Korsan Adaları',
    description:
      'Adanı büyüt, tersanede gemi gövdeni ve toplarını donat, rakiplerini gözetle ve deniz savaşında son kalan korsan ol!',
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
          buildings: {
            governor: 1,
            lumber: 1,
            forge: 1,
            market: 1,
            tavern: 1,
            shipyard: 1,
          },
          activeUpgrade: null,
          workers: {
            total: PIRATE_INITIAL_WORKERS.wood + PIRATE_INITIAL_WORKERS.iron + PIRATE_INITIAL_WORKERS.gold,
            wood: PIRATE_INITIAL_WORKERS.wood,
            iron: PIRATE_INITIAL_WORKERS.iron,
            gold: PIRATE_INITIAL_WORKERS.gold,
          },
          activeExpedition: null,
          expeditionsCompleted: 0,
          expeditionBonusPct: 0,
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

      if (action.type === 'TRADE_RESOURCE') {
        if (state.phase !== 'ISLAND' && state.phase !== 'SHIPYARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Takas yalnızca Ada veya Tersane aşamasında yapılabilir.',
          };
        }
        if (action.give === action.receive) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Aynı kaynak birbiriyle takas edilemez.',
          };
        }
        if (player.resources[action.give] < action.amount) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Takas için yeterli kaynağın yok.',
          };
        }
        const marketLevel = player.buildings.market;
        const rate = Math.min(0.85, 0.55 + (marketLevel - 1) * 0.08);
        const received = Math.max(10, Math.round(action.amount * rate));
        const nextResources = {
          ...player.resources,
          [action.give]: player.resources[action.give] - action.amount,
          [action.receive]: player.resources[action.receive] + received,
        };
        const nextPlayers = state.players.map((p, i) =>
          i === playerIdx ? { ...p, resources: nextResources } : p,
        );
        return { ok: true, state: { ...state, players: nextPlayers } };
      }

      if (state.phase === 'ISLAND') {
        switch (action.type) {
          case 'UPGRADE_BUILDING': {
            if (player.activeUpgrade) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Zaten devam eden bir bina inşaatın var.',
              };
            }
            const currentLevel = player.buildings[action.buildingId];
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
            const cost = getPirateBuildingUpgradeCost(action.buildingId, targetLevel, state.durationMode);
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
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    activeUpgrade: {
                      buildingId: action.buildingId,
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
                message: 'Ada işçi kapasitesi dolu. Tavernayı yükselt!',
              };
            }
            const goldCost = getPirateWorkerRecruitCostGold(player.workers.total, state.durationMode);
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
                      gold: p.workers.gold + 1,
                    },
                  }
                : p,
            );
            return { ok: true, state: { ...state, players: nextPlayers } };
          }

          case 'ASSIGN_WORKERS': {
            const sum = action.wood + action.iron + action.gold;
            if (sum !== player.workers.total) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: `Dağıtılan işçi toplamı (${sum}), mevcut işçi sayına (${player.workers.total}) eşit olmalıdır.`,
              };
            }
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    workers: {
                      total: p.workers.total,
                      wood: action.wood,
                      iron: action.iron,
                      gold: action.gold,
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
                message: 'Zaten denizde olan bir seferin var.',
              };
            }
            const spec = PIRATE_EXPEDITION_SPECS[action.tier];
            const cost: PirateResourceBundle = {
              gold: Math.round(spec.cost.gold * modeSpec.costScale),
              wood: Math.round(spec.cost.wood * modeSpec.costScale),
              iron: Math.round(spec.cost.iron * modeSpec.costScale),
            };
            if (!canAfford(player.resources, cost)) {
              return {
                ok: false,
                code: ERROR_CODES.INVALID_ACTION,
                message: 'Sefer başlatmak için yeterli kaynağın yok.',
              };
            }
            const durationMs =
              state.durationMode === 'dev2m'
                ? Math.round(spec.durationMs * 0.45)
                : spec.durationMs;
            const nextPlayers = state.players.map((p, i) =>
              i === playerIdx
                ? {
                    ...p,
                    resources: spendResources(p.resources, cost),
                    activeExpedition: {
                      tier: action.tier,
                      remainingMs: durationMs,
                      totalMs: durationMs,
                    },
                  }
                : p,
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
        const nextRemaining = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        const nextPlayers = state.players.map((p) => {
          const rates = computePlayerRatesPerSec(p, state.durationMode);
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
          let expCompleted = p.expeditionsCompleted;
          let expBonus = p.expeditionBonusPct;
          if (nextExp) {
            const rem = nextExp.remainingMs - clampedDtMs;
            if (rem <= 0) {
              const spec = PIRATE_EXPEDITION_SPECS[nextExp.tier];
              const scale = PIRATE_ISLANDS_DURATION_SPECS[state.durationMode].costScale;
              nextResources = addResources(nextResources, {
                gold: Math.round(spec.rewardMin.gold * scale),
                wood: Math.round(spec.rewardMin.wood * scale),
                iron: Math.round(spec.rewardMin.iron * scale),
              });
              expCompleted += 1;
              expBonus = Math.min(PIRATE_MAX_EXPEDITION_BONUS_PCT, expBonus + spec.bonusPct);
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
            expeditionsCompleted: expCompleted,
            expeditionBonusPct: expBonus,
          };
        });

        const updated: PirateIslandsGameState = {
          ...state,
          phaseRemainingMs: nextRemaining,
          lastTickMs: now,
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
        if (nextRemaining <= 0) {
          const standings = computeStandings(state.players);
          return {
            ...state,
            phase: 'FINISHED',
            phaseRemainingMs: 0,
            lastTickMs: now,
            winReason: 'hp_ratio',
            winnerId: standings[0]?.playerId ?? null,
            standings,
          };
        }
        return {
          ...state,
          phaseRemainingMs: nextRemaining,
          lastTickMs: now,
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
        players: state.players.map((p) =>
          p.id === playerId ? { ...p, isConnected: true } : p,
        ),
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
        ratesPerSec: computePlayerRatesPerSec(player, state.durationMode),
        buildings: { ...player.buildings },
        activeUpgrade: player.activeUpgrade ? { ...player.activeUpgrade } : null,
        workers: {
          total: player.workers.total,
          max: maxWorkers,
          wood: player.workers.wood,
          iron: player.workers.iron,
          gold: player.workers.gold,
        },
        activeExpedition: player.activeExpedition ? { ...player.activeExpedition } : null,
        expeditionsCompleted: player.expeditionsCompleted,
        expeditionBonusPct: player.expeditionBonusPct,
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
      const list =
        state.standings.length > 0 ? state.standings : computeStandings(state.players);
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
