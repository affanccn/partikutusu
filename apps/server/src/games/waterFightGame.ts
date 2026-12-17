import {
  ERROR_CODES,
  WATER_FIGHT_GAME_ID,
  WATER_FIGHT_GRID_SIZE,
  WATER_FIGHT_MAX_PLAYERS,
  WATER_FIGHT_MAX_TURNS,
  WATER_FIGHT_MIN_PLAYERS,
  WATER_FIGHT_MIN_PLAYERS_TO_CONTINUE,
  WATER_FIGHT_RESULT_DURATION_MS,
  buildStandingsFromScores,
  waterFightGameActionSchema,
  waterFightSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WaterFightDirection,
  type WaterFightGameAction,
  type WaterFightGamePhase,
  type WaterFightGamePrivateState,
  type WaterFightGamePublicState,
  type WaterFightMove,
  type WaterFightSettings,
  type WaterFightShotEvent,
  type WaterFightTurnSummary,
} from '@parti/shared';
import { getConnectedActivePlayers, resolveNow, type PartyPackDeps } from './partyPackHelpers';

export interface WaterFightPlan {
  move: WaterFightMove;
  shootDir: WaterFightDirection;
}

export interface WaterFightGameState {
  settings: WaterFightSettings;
  phase: WaterFightGamePhase;
  turnNumber: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  positionsByPlayerId: Record<string, { x: number; y: number }>;
  wetCountByPlayerId: Record<string, number>;
  eliminatedOrder: string[];
  plansByPlayerId: Record<string, WaterFightPlan>;
  turnSummary: WaterFightTurnSummary | null;
  statusMessage: string | null;
}

const SPAWN_CORNERS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0, y: 0 },
  { x: 4, y: 4 },
  { x: 4, y: 0 },
  { x: 0, y: 4 },
];

const DIR_DELTAS: Record<WaterFightDirection, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

export function computeSafeMargin(turnNumber: number): number {
  return Math.min(2, Math.floor((turnNumber - 1) / 3));
}

function clampCoord(val: number): number {
  return Math.max(0, Math.min(WATER_FIGHT_GRID_SIZE - 1, val));
}

export function createWaterFightGame(
  deps: PartyPackDeps = {},
): GameModule<
  WaterFightGameState,
  WaterFightGamePublicState,
  WaterFightGamePrivateState,
  WaterFightGameAction,
  WaterFightSettings
> {
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getAliveIds = (state: {
    settings: WaterFightSettings;
    players: readonly GamePlayerInfo[];
    removedPlayerIds: readonly string[];
    wetCountByPlayerId: Record<string, number>;
  }): string[] =>
    state.players
      .filter(
        (p) =>
          !state.removedPlayerIds.includes(p.id) &&
          (state.wetCountByPlayerId[p.id] ?? 0) < state.settings.maxWet,
      )
      .map((p) => p.id);

  const computeScore = (state: WaterFightGameState, playerId: string): number => {
    const alive = getAliveIds(state);
    if (alive.includes(playerId)) {
      const wet = state.wetCountByPlayerId[playerId] ?? 0;
      return state.players.length * 3 - wet;
    }
    const idx = state.eliminatedOrder.indexOf(playerId);
    return idx >= 0 ? idx * 2 : 0;
  };

  const resolveTurn = (state: WaterFightGameState, currentNow: number): WaterFightGameState => {
    const aliveIds = getAliveIds(state);
    const safeMargin = computeSafeMargin(state.turnNumber);
    const nextPositions = { ...state.positionsByPlayerId };
    const nextWet = { ...state.wetCountByPlayerId };

    // 1) Eşzamanlı hareket
    for (const pid of aliveIds) {
      const pos = nextPositions[pid]!;
      const plan = state.plansByPlayerId[pid];
      if (!plan || plan.move === 'STAY') continue;
      const delta = DIR_DELTAS[plan.move];
      nextPositions[pid] = {
        x: clampCoord(pos.x + delta.dx),
        y: clampCoord(pos.y + delta.dy),
      };
    }

    // 2) Kapanan dış halka kontrolü (dışarıda kalan ıslanır)
    const zoneSoakedIds: string[] = [];
    for (const pid of aliveIds) {
      const pos = nextPositions[pid]!;
      const outOfZone =
        pos.x < safeMargin ||
        pos.x > WATER_FIGHT_GRID_SIZE - 1 - safeMargin ||
        pos.y < safeMargin ||
        pos.y > WATER_FIGHT_GRID_SIZE - 1 - safeMargin;
      if (outOfZone) {
        nextWet[pid] = (nextWet[pid] ?? 0) + 1;
        zoneSoakedIds.push(pid);
      }
    }

    // 3) Su tabancaları (yönünde ilk karşılaşılan oyuncu(lar) ıslanır; aynı kare dahil)
    const shots: WaterFightShotEvent[] = [];
    for (const shooterId of aliveIds) {
      const plan = state.plansByPlayerId[shooterId];
      if (!plan) continue;
      const start = nextPositions[shooterId]!;
      const delta = DIR_DELTAS[plan.shootDir];
      const hitIds: string[] = [];

      const sameTileTargets = aliveIds.filter((otherId) => {
        if (otherId === shooterId) return false;
        const p = nextPositions[otherId]!;
        return p.x === start.x && p.y === start.y;
      });
      if (sameTileTargets.length > 0) {
        for (const tid of sameTileTargets) {
          nextWet[tid] = (nextWet[tid] ?? 0) + 1;
          hitIds.push(tid);
        }
      } else {
        let cx = start.x + delta.dx;
        let cy = start.y + delta.dy;
        while (cx >= 0 && cx < WATER_FIGHT_GRID_SIZE && cy >= 0 && cy < WATER_FIGHT_GRID_SIZE) {
          const targetsHere = aliveIds.filter((otherId) => {
            if (otherId === shooterId) return false;
            const p = nextPositions[otherId]!;
            return p.x === cx && p.y === cy;
          });
          if (targetsHere.length > 0) {
            for (const tid of targetsHere) {
              nextWet[tid] = (nextWet[tid] ?? 0) + 1;
              hitIds.push(tid);
            }
            break;
          }
          cx += delta.dx;
          cy += delta.dy;
        }
      }

      shots.push({
        shooterId,
        shooterNickname: getNickname(state.players, shooterId),
        dir: plan.shootDir,
        hitPlayerIds: hitIds,
        hitNicknames: hitIds.map((id) => getNickname(state.players, id)),
      });
    }

    // 4) Max ıslaklığa ulaşanlar elenir
    const newlyEliminatedIds: string[] = [];
    const nextEliminatedOrder = [...state.eliminatedOrder];
    for (const pid of aliveIds) {
      if ((nextWet[pid] ?? 0) >= state.settings.maxWet && !nextEliminatedOrder.includes(pid)) {
        newlyEliminatedIds.push(pid);
        nextEliminatedOrder.push(pid);
      }
    }

    const remainingAlive = state.players
      .filter(
        (p) =>
          !state.removedPlayerIds.includes(p.id) && (nextWet[p.id] ?? 0) < state.settings.maxWet,
      )
      .map((p) => p.id);

    const isGameOver = remainingAlive.length <= 1 || state.turnNumber >= WATER_FIGHT_MAX_TURNS;
    const summary: WaterFightTurnSummary = {
      turnNumber: state.turnNumber,
      safeMargin,
      shots,
      zoneSoakedIds,
      zoneSoakedNicknames: zoneSoakedIds.map((id) => getNickname(state.players, id)),
      newlyEliminatedIds,
      newlyEliminatedNicknames: newlyEliminatedIds.map((id) => getNickname(state.players, id)),
    };

    const winnerNick =
      remainingAlive.length === 1 ? getNickname(state.players, remainingAlive[0]!) : null;

    return {
      ...state,
      phase: isGameOver ? 'GAME_OVER' : 'TURN_RESULT',
      clockMs: currentNow,
      phaseEndsAt: isGameOver ? null : currentNow + WATER_FIGHT_RESULT_DURATION_MS,
      positionsByPlayerId: nextPositions,
      wetCountByPlayerId: nextWet,
      eliminatedOrder: nextEliminatedOrder,
      turnSummary: summary,
      statusMessage: isGameOver
        ? winnerNick
          ? `Su Savaşı bitti! Son kuru kalan: ${winnerNick}!`
          : 'Su Savaşı bitti!'
        : newlyEliminatedIds.length > 0
          ? `Elenenler: ${summary.newlyEliminatedNicknames.join(', ')}`
          : 'Hamleler çözüldü!',
    };
  };

  const advanceNextTurn = (
    state: WaterFightGameState,
    currentNow: number,
  ): WaterFightGameState => ({
    ...state,
    phase: 'PLANNING',
    turnNumber: state.turnNumber + 1,
    clockMs: currentNow,
    phaseEndsAt: currentNow + state.settings.planDurationSeconds * 1_000,
    plansByPlayerId: {},
    turnSummary: null,
    statusMessage: null,
  });

  const maybeResolveEarly = (
    state: WaterFightGameState,
    currentNow: number,
  ): WaterFightGameState => {
    if (state.phase !== 'PLANNING') {
      return state;
    }
    const aliveIds = new Set(getAliveIds(state));
    const connectedAlive = getConnectedActivePlayers(state).filter((p) => aliveIds.has(p.id));
    if (connectedAlive.length === 0) {
      return state;
    }
    if (!connectedAlive.every((p) => state.plansByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return resolveTurn(state, currentNow);
  };

  return {
    id: WATER_FIGHT_GAME_ID,
    name: 'Su Savaşı',
    description:
      '5x5 bahçede hamleni ve su yönünü gizlice seç! Dış halkalar her 3 turda kapanır; 3 kez ıslanan elenir.',
    minPlayers: WATER_FIGHT_MIN_PLAYERS,
    maxPlayers: WATER_FIGHT_MAX_PLAYERS,
    minPlayersToContinue: WATER_FIGHT_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: waterFightGameActionSchema,
    settingsSchema: waterFightSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<WaterFightSettings>,
    ): WaterFightGameState {
      const settings = waterFightSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const positionsByPlayerId: Record<string, { x: number; y: number }> = {};
      const wetCountByPlayerId: Record<string, number> = {};
      players.forEach((p, idx) => {
        positionsByPlayerId[p.id] = { ...SPAWN_CORNERS[idx % SPAWN_CORNERS.length]! };
        wetCountByPlayerId[p.id] = 0;
      });

      return {
        settings,
        phase: 'PLANNING',
        turnNumber: 1,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.planDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        positionsByPlayerId,
        wetCountByPlayerId,
        eliminatedOrder: [],
        plansByPlayerId: {},
        turnSummary: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: WaterFightGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<WaterFightGameState> {
      const parsed = waterFightGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyundan çıkarıldığınız için hamle yapamazsınız.',
        };
      }

      const action = parsed.data;
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'SUBMIT_MOVE') {
        if (state.phase !== 'PLANNING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Hamle yalnızca planlama aşamasında seçilebilir.',
          };
        }
        if ((state.wetCountByPlayerId[playerId] ?? 0) >= state.settings.maxWet) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Elendiğin için hamle yapamazsın.',
          };
        }

        const nextState: WaterFightGameState = {
          ...state,
          clockMs: currentNow,
          plansByPlayerId: {
            ...state.plansByPlayerId,
            [playerId]: { move: action.move, shootDir: action.shootDir },
          },
        };
        return { ok: true, state: maybeResolveEarly(nextState, currentNow) };
      }

      if (state.phase !== 'TURN_RESULT') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sonraki tura yalnızca tur sonucu ekranında geçilebilir.',
        };
      }

      const expectedHostId = context?.hostPlayerId ?? state.hostPlayerId;
      if (playerId !== expectedHostId) {
        return {
          ok: false,
          code: ERROR_CODES.NOT_HOST,
          message: 'Sonraki tura yalnızca oda kurucusu geçebilir.',
        };
      }

      return { ok: true, state: advanceNextTurn(state, currentNow) };
    },

    onTick(state: WaterFightGameState, dtMs: number): WaterFightGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'PLANNING') {
        return resolveTurn(state, nextNow);
      }
      return advanceNextTurn(state, nextNow);
    },

    onPlayerLeave(
      state: WaterFightGameState,
      playerId: string,
      permanent = false,
    ): WaterFightGameState {
      if (state.phase === 'GAME_OVER') {
        return state;
      }
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;
      const nextEliminated =
        permanent && !state.eliminatedOrder.includes(playerId)
          ? [...state.eliminatedOrder, playerId]
          : state.eliminatedOrder;
      const leaverName = getNickname(state.players, playerId);

      const updated: WaterFightGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        eliminatedOrder: nextEliminated,
        statusMessage: permanent ? `${leaverName} oyundan ayrıldı.` : state.statusMessage,
      };
      if (permanent) {
        const alive = getAliveIds(updated);
        if (alive.length <= 1) {
          const winnerId = alive[0] ?? null;
          return {
            ...updated,
            phase: 'GAME_OVER',
            phaseEndsAt: null,
            statusMessage: winnerId
              ? `${leaverName} oyundan ayrıldı. Kazanan: ${getNickname(state.players, winnerId)}!`
              : `${leaverName} oyundan ayrıldı.`,
          };
        }
      }
      return maybeResolveEarly(updated, currentNow);
    },

    onPlayerReturn(state: WaterFightGameState, playerId: string): WaterFightGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: WaterFightGameState): WaterFightGamePublicState {
      const aliveIds = getAliveIds(state);
      const safeMargin = computeSafeMargin(state.turnNumber);
      const mod3 = ((state.turnNumber - 1) % 3) + 1;
      const nextShrinkInTurns = safeMargin >= 2 ? 0 : 4 - mod3;

      return {
        phase: state.phase,
        turnNumber: state.turnNumber,
        maxWet: state.settings.maxWet,
        safeMargin,
        nextShrinkInTurns,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => {
          const pos = state.positionsByPlayerId[p.id] ?? { x: 0, y: 0 };
          const wet = state.wetCountByPlayerId[p.id] ?? 0;
          const isRemoved = state.removedPlayerIds.includes(p.id);
          return {
            id: p.id,
            nickname: p.nickname,
            isConnected: !state.disconnectedPlayerIds.includes(p.id),
            isRemoved,
            x: pos.x,
            y: pos.y,
            wetCount: wet,
            isAlive: !isRemoved && wet < state.settings.maxWet,
            score: computeScore(state, p.id),
          };
        }),
        submittedCount: aliveIds.filter((id) => state.plansByPlayerId[id] !== undefined).length,
        aliveCount: aliveIds.length,
        turnSummary: state.turnSummary,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(
      state: WaterFightGameState,
      playerId: string,
    ): WaterFightGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const plan = state.plansByPlayerId[playerId] ?? null;
      return {
        myMove: plan ? plan.move : null,
        myShootDir: plan ? plan.shootDir : null,
        hasSubmitted: plan !== null,
      };
    },

    isFinished(state: WaterFightGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WaterFightGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => {
          const wet = state.wetCountByPlayerId[p.id] ?? 0;
          const isAlive = wet < state.settings.maxWet && !state.removedPlayerIds.includes(p.id);
          const elimIdx = state.eliminatedOrder.indexOf(p.id);
          const score = isAlive ? 10_000 - wet : elimIdx >= 0 ? elimIdx + 1 : 0;
          return { playerId: p.id, score };
        }),
      );
    },
  };
}

export const waterFightGame = createWaterFightGame();
