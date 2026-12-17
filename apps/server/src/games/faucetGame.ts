import {
  ERROR_CODES,
  FAUCET_GAME_ID,
  FAUCET_MAX_PLAYERS,
  FAUCET_MIN_PLAYERS,
  FAUCET_MIN_PLAYERS_TO_CONTINUE,
  FAUCET_OVERFLOW_TOLERANCE_PERCENT,
  FAUCET_REVEAL_DURATION_MS,
  faucetGameActionSchema,
  faucetSettingsSchema,
  type FaucetGameAction,
  type FaucetGamePhase,
  type FaucetGamePrivateState,
  type FaucetGamePublicState,
  type FaucetRevealEntry,
  type FaucetSettings,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface FaucetGameState {
  settings: FaucetSettings;
  phase: FaucetGamePhase;
  roundIndex: number;
  fillDurationMs: number;
  curtainPercent: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  pourStartedAtByPlayerId: Record<string, number>;
  resultByPlayerId: Record<string, { fillPercent: number; overflowed: boolean }>;
  reveal: FaucetRevealEntry[] | null;
  statusMessage: string | null;
}

export function createFaucetGame(
  deps: PartyPackDeps = {},
): GameModule<
  FaucetGameState,
  FaucetGamePublicState,
  FaucetGamePrivateState,
  FaucetGameAction,
  FaucetSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const pickRoundCup = (): { fillDurationMs: number; curtainPercent: number } => ({
    fillDurationMs: nextInt(5, 10) * 1_000,
    curtainPercent: nextInt(28, 62),
  });

  const evaluateFill = (heldMs: number, fillDurationMs: number) => {
    const rawPercent = (Math.max(0, heldMs) / fillDurationMs) * 100;
    if (rawPercent > 100 + FAUCET_OVERFLOW_TOLERANCE_PERCENT) {
      return {
        fillPercent: Number(rawPercent.toFixed(1)),
        overflowed: true,
      };
    }
    return {
      fillPercent: Number(Math.min(100, rawPercent).toFixed(1)),
      overflowed: false,
    };
  };

  const finalizeRound = (state: FaucetGameState, currentNow: number): FaucetGameState => {
    const nextScores = { ...state.scores };
    const entries = state.players
      .filter((p) => !state.removedPlayerIds.includes(p.id))
      .map((p) => {
        let res = state.resultByPlayerId[p.id] ?? null;
        if (!res && state.pourStartedAtByPlayerId[p.id] !== undefined) {
          res = evaluateFill(
            currentNow - state.pourStartedAtByPlayerId[p.id]!,
            state.fillDurationMs,
          );
        }
        if (!res) {
          return {
            playerId: p.id,
            nickname: p.nickname,
            fillPercent: null,
            overflowed: false,
            diffToFull: null,
          };
        }
        return {
          playerId: p.id,
          nickname: p.nickname,
          fillPercent: res.fillPercent,
          overflowed: res.overflowed,
          diffToFull: res.overflowed ? null : Number((100 - res.fillPercent).toFixed(1)),
        };
      });

    const eligible = entries
      .filter((e) => e.fillPercent !== null && !e.overflowed && e.diffToFull !== null)
      .sort((a, b) => a.diffToFull! - b.diffToFull!);

    const rankMap = new Map<string, { rank: number; pts: number }>();
    let rank = 1;
    for (let i = 0; i < eligible.length; i += 1) {
      if (i > 0 && eligible[i]!.diffToFull! > eligible[i - 1]!.diffToFull!) {
        rank = i + 1;
      }
      const pts = rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1 : 0;
      const pid = eligible[i]!.playerId;
      rankMap.set(pid, { rank, pts });
      if (pts > 0) {
        nextScores[pid] = (nextScores[pid] ?? 0) + pts;
      }
    }

    const reveal: FaucetRevealEntry[] = entries
      .map((e) => {
        const info = rankMap.get(e.playerId);
        return {
          playerId: e.playerId,
          nickname: e.nickname,
          fillPercent: e.fillPercent,
          overflowed: e.overflowed,
          diffToFull: e.diffToFull,
          rank: info?.rank ?? null,
          pointsAwarded: info?.pts ?? 0,
        };
      })
      .sort((a, b) => {
        if (a.rank === null && b.rank === null) return 0;
        if (a.rank === null) return 1;
        if (b.rank === null) return -1;
        return a.rank - b.rank;
      });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + FAUCET_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal,
      statusMessage: 'Perde açıldı! İşte kapların doluluk oranları.',
    };
  };

  const advanceRoundOrFinish = (state: FaucetGameState, currentNow: number): FaucetGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.settings.roundCount) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Musluk bitti! İşte final puan tablosu.',
      };
    }

    const { fillDurationMs, curtainPercent } = pickRoundCup();
    return {
      ...state,
      phase: 'FILLING',
      roundIndex: nextRound,
      fillDurationMs,
      curtainPercent,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.fillWindowSeconds * 1_000,
      pourStartedAtByPlayerId: {},
      resultByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishFillingEarly = (state: FaucetGameState, currentNow: number): FaucetGameState => {
    if (state.phase !== 'FILLING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.resultByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeRound(state, currentNow);
  };

  return {
    id: FAUCET_GAME_ID,
    name: 'Musluk',
    description:
      'Basılı tutarak kabı doldur! Perde indikten sonra taşırmadan çizgiye en yakın bırak +3, +2, +1 kap.',
    minPlayers: FAUCET_MIN_PLAYERS,
    maxPlayers: FAUCET_MAX_PLAYERS,
    minPlayersToContinue: FAUCET_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: faucetGameActionSchema,
    settingsSchema: faucetSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<FaucetSettings>,
    ): FaucetGameState {
      const settings = faucetSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const { fillDurationMs, curtainPercent } = pickRoundCup();
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'FILLING',
        roundIndex: 0,
        fillDurationMs,
        curtainPercent,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.fillWindowSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        pourStartedAtByPlayerId: {},
        resultByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: FaucetGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<FaucetGameState> {
      const parsed = faucetGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'START_POUR') {
        if (state.phase !== 'FILLING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda doldurma aşamasında değiliz.',
          };
        }
        if (state.resultByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turdaki dolumu zaten tamamladın.',
          };
        }
        if (state.pourStartedAtByPlayerId[playerId] !== undefined) {
          return { ok: true, state };
        }

        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            pourStartedAtByPlayerId: {
              ...state.pourStartedAtByPlayerId,
              [playerId]: currentNow,
            },
          },
        };
      }

      if (action.type === 'STOP_POUR') {
        if (state.phase !== 'FILLING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda doldurma aşamasında değiliz.',
          };
        }
        if (state.resultByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turdaki dolumu zaten tamamladın.',
          };
        }
        const startedAt = state.pourStartedAtByPlayerId[playerId];
        if (startedAt === undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Önce musluğu açmalısın.',
          };
        }

        const evalRes = evaluateFill(currentNow - startedAt, state.fillDurationMs);
        const nextState: FaucetGameState = {
          ...state,
          clockMs: currentNow,
          resultByPlayerId: {
            ...state.resultByPlayerId,
            [playerId]: evalRes,
          },
        };
        return { ok: true, state: maybeFinishFillingEarly(nextState, currentNow) };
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

    onTick(state: FaucetGameState, dtMs: number): FaucetGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'FILLING') {
        return finalizeRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: FaucetGameState, playerId: string, permanent = false): FaucetGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: FaucetGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishFillingEarly(updated, currentNow);
    },

    onPlayerReturn(state: FaucetGameState, playerId: string): FaucetGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: FaucetGameState): FaucetGamePublicState {
      const activeConnected = getConnectedActivePlayers(state);
      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.settings.roundCount,
        fillDurationMs: state.fillDurationMs,
        curtainPercent: state.curtainPercent,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        finishedCount: activeConnected.filter((p) => state.resultByPlayerId[p.id] !== undefined)
          .length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: FaucetGameState, playerId: string): FaucetGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const pourStartedAt = state.pourStartedAtByPlayerId[playerId] ?? null;
      const hasFinished = state.resultByPlayerId[playerId] !== undefined;
      return {
        isPouring: state.phase === 'FILLING' && pourStartedAt !== null && !hasFinished,
        pourStartedAt,
        hasFinished,
      };
    },

    isFinished(state: FaucetGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: FaucetGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const faucetGame = createFaucetGame();
