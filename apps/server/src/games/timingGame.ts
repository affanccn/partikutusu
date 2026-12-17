import {
  ERROR_CODES,
  TIMING_COUNTDOWN_MS,
  TIMING_GAME_ID,
  TIMING_MAX_OVERRUN_MS,
  TIMING_MAX_PLAYERS,
  TIMING_MIN_PLAYERS,
  TIMING_MIN_PLAYERS_TO_CONTINUE,
  TIMING_REVEAL_DURATION_MS,
  TIMING_TOLERANCE_MS,
  timingGameActionSchema,
  timingSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type TimingGameAction,
  type TimingGamePhase,
  type TimingGamePrivateState,
  type TimingGamePublicState,
  type TimingRevealEntry,
  type TimingSettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface TimingGameState {
  settings: TimingSettings;
  phase: TimingGamePhase;
  roundIndex: number;
  targetMs: number;
  hideAfterMs: number;
  startedAt: number | null;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  elapsedByPlayerId: Record<string, number>;
  reveal: TimingRevealEntry[] | null;
  statusMessage: string | null;
}

const HIDE_RATIOS = [0.55, 0.45, 0.35, 0.25, 0.18, 0.12] as const;

export function createTimingGame(
  deps: PartyPackDeps = {},
): GameModule<
  TimingGameState,
  TimingGamePublicState,
  TimingGamePrivateState,
  TimingGameAction,
  TimingSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const pickTargetAndHide = (roundIndex: number): { targetMs: number; hideAfterMs: number } => {
    const targetMs = nextInt(11, 24) * 500;
    const ratio = HIDE_RATIOS[Math.min(roundIndex, HIDE_RATIOS.length - 1)] ?? 0.12;
    const hideAfterMs = Math.max(800, Math.round(targetMs * ratio));
    return { targetMs, hideAfterMs };
  };

  const finalizeRound = (state: TimingGameState, currentNow: number): TimingGameState => {
    const nextScores = { ...state.scores };
    const candidates = state.players
      .filter((p) => !state.removedPlayerIds.includes(p.id))
      .map((p) => {
        const elapsed = state.elapsedByPlayerId[p.id] ?? null;
        if (elapsed === null) {
          return {
            playerId: p.id,
            nickname: p.nickname,
            elapsedMs: null,
            diffMs: null,
            effectiveDiff: Number.POSITIVE_INFINITY,
          };
        }
        const diffMs = Math.abs(elapsed - state.targetMs);
        const effectiveDiff = diffMs <= TIMING_TOLERANCE_MS ? 0 : diffMs;
        return {
          playerId: p.id,
          nickname: p.nickname,
          elapsedMs: elapsed,
          diffMs,
          effectiveDiff,
        };
      });

    const ranked = [...candidates]
      .filter((c) => c.elapsedMs !== null)
      .sort((a, b) => a.effectiveDiff - b.effectiveDiff);

    const pointsByPlayerId = new Map<string, { rank: number | null; pts: number }>();
    let currentRank = 1;
    for (let i = 0; i < ranked.length; i += 1) {
      if (i > 0 && ranked[i]!.effectiveDiff > ranked[i - 1]!.effectiveDiff) {
        currentRank = i + 1;
      }
      const pts = currentRank === 1 ? 3 : currentRank === 2 ? 2 : currentRank === 3 ? 1 : 0;
      const pid = ranked[i]!.playerId;
      pointsByPlayerId.set(pid, { rank: currentRank, pts });
      if (pts > 0) {
        nextScores[pid] = (nextScores[pid] ?? 0) + pts;
      }
    }

    const reveal: TimingRevealEntry[] = candidates
      .sort((a, b) => (a.effectiveDiff === b.effectiveDiff ? 0 : a.effectiveDiff - b.effectiveDiff))
      .map((c) => {
        const info = pointsByPlayerId.get(c.playerId);
        return {
          playerId: c.playerId,
          nickname: c.nickname,
          elapsedMs: c.elapsedMs,
          diffMs: c.diffMs,
          rank: info?.rank ?? null,
          pointsAwarded: info?.pts ?? 0,
        };
      });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + TIMING_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal,
      statusMessage: `Hedef ${(state.targetMs / 1000).toFixed(1)} sn idi!`,
    };
  };

  const advanceRoundOrFinish = (state: TimingGameState, currentNow: number): TimingGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.settings.roundCount) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Dakik bitti! İşte final puan tablosu.',
      };
    }

    const { targetMs, hideAfterMs } = pickTargetAndHide(nextRound);
    return {
      ...state,
      phase: 'COUNTDOWN',
      roundIndex: nextRound,
      targetMs,
      hideAfterMs,
      startedAt: null,
      clockMs: currentNow,
      phaseEndsAt: currentNow + TIMING_COUNTDOWN_MS,
      elapsedByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishRunningEarly = (state: TimingGameState, currentNow: number): TimingGameState => {
    if (state.phase !== 'RUNNING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.elapsedByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeRound(state, currentNow);
  };

  return {
    id: TIMING_GAME_ID,
    name: 'Dakik',
    description:
      'Sayaç gizlendikten sonra hedef saniyeyi zihninden tut ve DUR’a bas! En yakın +3, +2, +1 puan.',
    minPlayers: TIMING_MIN_PLAYERS,
    maxPlayers: TIMING_MAX_PLAYERS,
    minPlayersToContinue: TIMING_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: timingGameActionSchema,
    settingsSchema: timingSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<TimingSettings>,
    ): TimingGameState {
      const settings = timingSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const { targetMs, hideAfterMs } = pickTargetAndHide(0);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'COUNTDOWN',
        roundIndex: 0,
        targetMs,
        hideAfterMs,
        startedAt: null,
        clockMs: currentNow,
        phaseEndsAt: currentNow + TIMING_COUNTDOWN_MS,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        elapsedByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: TimingGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<TimingGameState> {
      const parsed = timingGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'STOP') {
        if (state.phase !== 'RUNNING' || state.startedAt === null) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sayaç henüz başlamadı veya tur kapandı.',
          };
        }
        if (state.elapsedByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Zaten DUR butonuna bastın.',
          };
        }

        const elapsedMs = Math.max(0, currentNow - state.startedAt);
        const nextState: TimingGameState = {
          ...state,
          clockMs: currentNow,
          elapsedByPlayerId: {
            ...state.elapsedByPlayerId,
            [playerId]: elapsedMs,
          },
        };
        return { ok: true, state: maybeFinishRunningEarly(nextState, currentNow) };
      }

      if (state.phase !== 'REVEAL') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sonraki tura yalnızca sonuç ekranında geçilebilir.',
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

      return { ok: true, state: advanceRoundOrFinish(state, currentNow) };
    },

    onTick(state: TimingGameState, dtMs: number): TimingGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'COUNTDOWN') {
        return {
          ...state,
          phase: 'RUNNING',
          startedAt: nextNow,
          clockMs: nextNow,
          phaseEndsAt: nextNow + state.targetMs + TIMING_MAX_OVERRUN_MS,
        };
      }
      if (state.phase === 'RUNNING') {
        return finalizeRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: TimingGameState, playerId: string, permanent = false): TimingGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: TimingGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishRunningEarly(updated, currentNow);
    },

    onPlayerReturn(state: TimingGameState, playerId: string): TimingGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: TimingGameState): TimingGamePublicState {
      const activeConnected = getConnectedActivePlayers(state);
      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.settings.roundCount,
        targetMs: state.targetMs,
        hideAfterMs: state.hideAfterMs,
        startedAt: state.startedAt,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        stoppedCount: activeConnected.filter((p) => state.elapsedByPlayerId[p.id] !== undefined)
          .length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: TimingGameState, playerId: string): TimingGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const elapsed = state.elapsedByPlayerId[playerId] ?? null;
      return {
        hasStopped: elapsed !== null,
        myElapsedMs: elapsed,
      };
    },

    isFinished(state: TimingGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: TimingGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const timingGame = createTimingGame();
