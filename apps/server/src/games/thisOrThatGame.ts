import {
  ERROR_CODES,
  THIS_OR_THAT_DILEMMAS,
  THIS_OR_THAT_GAME_ID,
  THIS_OR_THAT_MAX_PLAYERS,
  THIS_OR_THAT_MIN_PLAYERS,
  THIS_OR_THAT_MIN_PLAYERS_TO_CONTINUE,
  THIS_OR_THAT_REVEAL_DURATION_MS,
  buildStandingsFromScores,
  thisOrThatGameActionSchema,
  thisOrThatSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type ThisOrThatDilemma,
  type ThisOrThatGameAction,
  type ThisOrThatGamePhase,
  type ThisOrThatGamePrivateState,
  type ThisOrThatGamePublicState,
  type ThisOrThatPairCompatibility,
  type ThisOrThatRoundReveal,
  type ThisOrThatSettings,
  type ThisOrThatSide,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface ThisOrThatGameDeps extends PartyPackDeps {
  dilemmas?: readonly ThisOrThatDilemma[];
}

export interface ThisOrThatGameState {
  settings: ThisOrThatSettings;
  phase: ThisOrThatGamePhase;
  roundIndex: number;
  dilemmas: ThisOrThatDilemma[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  selectionsByPlayerId: Record<string, ThisOrThatSide>;
  history: Array<Record<string, ThisOrThatSide>>;
  reveal: ThisOrThatRoundReveal | null;
  tasteTwins: ThisOrThatPairCompatibility[];
  allPairs: ThisOrThatPairCompatibility[];
  statusMessage: string | null;
}

export function computePairCompatibilities(
  players: readonly GamePlayerInfo[],
  history: readonly Record<string, ThisOrThatSide>[],
): { tasteTwins: ThisOrThatPairCompatibility[]; allPairs: ThisOrThatPairCompatibility[] } {
  const allPairs: ThisOrThatPairCompatibility[] = [];

  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i]!;
      const b = players[j]!;
      let matchCount = 0;
      let comparedRounds = 0;

      for (const roundMap of history) {
        const sideA = roundMap[a.id];
        const sideB = roundMap[b.id];
        if (sideA && sideB) {
          comparedRounds += 1;
          if (sideA === sideB) {
            matchCount += 1;
          }
        }
      }

      const percent = comparedRounds > 0 ? Math.round((matchCount / comparedRounds) * 100) : 0;
      allPairs.push({
        playerAId: a.id,
        playerANickname: a.nickname,
        playerBId: b.id,
        playerBNickname: b.nickname,
        matchCount,
        comparedRounds,
        percent,
      });
    }
  }

  allPairs.sort((p1, p2) => p2.matchCount - p1.matchCount || p2.percent - p1.percent);
  const topMatches = allPairs[0]?.matchCount ?? 0;
  const topPercent = allPairs[0]?.percent ?? 0;
  const tasteTwins =
    topMatches > 0
      ? allPairs.filter((pair) => pair.matchCount === topMatches && pair.percent === topPercent)
      : [];

  return { tasteTwins, allPairs };
}

export function createThisOrThatGame(
  deps: ThisOrThatGameDeps = {},
): GameModule<
  ThisOrThatGameState,
  ThisOrThatGamePublicState,
  ThisOrThatGamePrivateState,
  ThisOrThatGameAction,
  ThisOrThatSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.dilemmas && deps.dilemmas.length > 0 ? deps.dilemmas : THIS_OR_THAT_DILEMMAS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeRound = (state: ThisOrThatGameState, currentNow: number): ThisOrThatGameState => {
    const sideAPlayers: Array<{ id: string; nickname: string }> = [];
    const sideBPlayers: Array<{ id: string; nickname: string }> = [];

    for (const p of state.players) {
      if (state.removedPlayerIds.includes(p.id)) continue;
      const side = state.selectionsByPlayerId[p.id];
      if (side === 'A') {
        sideAPlayers.push({ id: p.id, nickname: p.nickname });
      } else if (side === 'B') {
        sideBPlayers.push({ id: p.id, nickname: p.nickname });
      }
    }

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + THIS_OR_THAT_REVEAL_DURATION_MS,
      history: [...state.history, { ...state.selectionsByPlayerId }],
      reveal: {
        sideAPlayers,
        sideBPlayers,
      },
      statusMessage: 'Taraflar açıldı!',
    };
  };

  const advanceRoundOrFinish = (
    state: ThisOrThatGameState,
    currentNow: number,
  ): ThisOrThatGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.dilemmas.length) {
      const { tasteTwins, allPairs } = computePairCompatibilities(state.players, state.history);
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        tasteTwins,
        allPairs,
        statusMessage:
          tasteTwins.length > 0
            ? `Zevk İkizi: ${tasteTwins.map((t) => `${t.playerANickname} & ${t.playerBNickname}`).join(', ')}!`
            : 'Oyun bitti!',
      };
    }

    return {
      ...state,
      phase: 'CHOOSING',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.chooseDurationSeconds * 1_000,
      selectionsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishChoosingEarly = (
    state: ThisOrThatGameState,
    currentNow: number,
  ): ThisOrThatGameState => {
    if (state.phase !== 'CHOOSING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.selectionsByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeRound(state, currentNow);
  };

  return {
    id: THIS_OR_THAT_GAME_ID,
    name: 'Bu mu O mu?',
    description:
      'İkilemlerde tarafını seç, kimin neyi seçtiğini gör! Oyun sonunda en uyumlu "zevk ikizi" açıklanır.',
    minPlayers: THIS_OR_THAT_MIN_PLAYERS,
    maxPlayers: THIS_OR_THAT_MAX_PLAYERS,
    minPlayersToContinue: THIS_OR_THAT_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: thisOrThatGameActionSchema,
    settingsSchema: thisOrThatSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<ThisOrThatSettings>,
    ): ThisOrThatGameState {
      const settings = thisOrThatSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const dilemmas = pickUniqueItems(pool, settings.roundCount, nextInt);

      return {
        settings,
        phase: 'CHOOSING',
        roundIndex: 0,
        dilemmas,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.chooseDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        selectionsByPlayerId: {},
        history: [],
        reveal: null,
        tasteTwins: [],
        allPairs: [],
        statusMessage: null,
      };
    },

    handleAction(
      state: ThisOrThatGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<ThisOrThatGameState> {
      const parsed = thisOrThatGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SELECT_SIDE') {
        if (state.phase !== 'CHOOSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Taraf seçimi yalnızca seçim aşamasında yapılabilir.',
          };
        }

        const nextState: ThisOrThatGameState = {
          ...state,
          clockMs: currentNow,
          selectionsByPlayerId: {
            ...state.selectionsByPlayerId,
            [playerId]: action.side,
          },
        };
        return { ok: true, state: maybeFinishChoosingEarly(nextState, currentNow) };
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

    onTick(state: ThisOrThatGameState, dtMs: number): ThisOrThatGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'CHOOSING') {
        return finalizeRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(
      state: ThisOrThatGameState,
      playerId: string,
      permanent = false,
    ): ThisOrThatGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: ThisOrThatGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishChoosingEarly(updated, currentNow);
    },

    onPlayerReturn(state: ThisOrThatGameState, playerId: string): ThisOrThatGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: ThisOrThatGameState): ThisOrThatGamePublicState {
      const dilemma = state.dilemmas[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.dilemmas.length,
        prompt: dilemma.prompt,
        optionA: dilemma.optionA,
        optionB: dilemma.optionB,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
        })),
        submittedCount: activeConnected.filter(
          (p) => state.selectionsByPlayerId[p.id] !== undefined,
        ).length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        tasteTwins: state.tasteTwins,
        allPairs: state.allPairs,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(
      state: ThisOrThatGameState,
      playerId: string,
    ): ThisOrThatGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const mySide = state.selectionsByPlayerId[playerId] ?? null;
      return {
        mySide,
        hasSubmitted: mySide !== null,
      };
    },

    isFinished(state: ThisOrThatGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: ThisOrThatGameState) {
      const bestPercent: Record<string, number> = {};
      for (const pair of state.allPairs) {
        bestPercent[pair.playerAId] = Math.max(bestPercent[pair.playerAId] ?? 0, pair.percent);
        bestPercent[pair.playerBId] = Math.max(bestPercent[pair.playerBId] ?? 0, pair.percent);
      }
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: bestPercent[p.id] ?? 0,
        })),
      );
    },
  };
}

export const thisOrThatGame = createThisOrThatGame();
