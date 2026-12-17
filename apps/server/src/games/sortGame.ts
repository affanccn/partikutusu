import {
  ERROR_CODES,
  SORT_GAME_ID,
  SORT_ITEM_COUNT,
  SORT_MAX_PLAYERS,
  SORT_MIN_PLAYERS,
  SORT_MIN_PLAYERS_TO_CONTINUE,
  SORT_REVEAL_DURATION_MS,
  SORT_SETS,
  sortGameActionSchema,
  sortSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type SortGameAction,
  type SortGamePhase,
  type SortGamePrivateState,
  type SortGamePublicState,
  type SortItem,
  type SortRevealPlayerResult,
  type SortRoundReveal,
  type SortSet,
  type SortSettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  makeOpaqueId,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  shuffleWith,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface SortGameDeps extends PartyPackDeps {
  sets?: readonly SortSet[];
}

export interface SortGameState {
  settings: SortSettings;
  phase: SortGamePhase;
  roundIndex: number;
  sets: SortSet[];
  shuffledItems: SortItem[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  ordersByPlayerId: Record<string, string[]>;
  reveal: SortRoundReveal | null;
  statusMessage: string | null;
}

export function scoreSortOrder(
  orderedIds: readonly string[],
  correctOrderIds: readonly string[],
): { exactMatches: number; adjacentPairs: number; perfectBonus: number; pointsAwarded: number } {
  const correctIndexById = new Map<string, number>();
  correctOrderIds.forEach((id, idx) => {
    correctIndexById.set(id, idx);
  });

  let exactMatches = 0;
  for (let i = 0; i < correctOrderIds.length; i += 1) {
    if (orderedIds[i] === correctOrderIds[i]) {
      exactMatches += 1;
    }
  }

  let adjacentPairs = 0;
  for (let i = 0; i < orderedIds.length - 1; i += 1) {
    const aIdx = correctIndexById.get(orderedIds[i]!);
    const bIdx = correctIndexById.get(orderedIds[i + 1]!);
    if (aIdx !== undefined && bIdx !== undefined && aIdx + 1 === bIdx) {
      adjacentPairs += 1;
    }
  }

  const perfectBonus = exactMatches === correctOrderIds.length ? 3 : 0;
  return {
    exactMatches,
    adjacentPairs,
    perfectBonus,
    pointsAwarded: exactMatches + adjacentPairs + perfectBonus,
  };
}

export function createSortGame(
  deps: SortGameDeps = {},
): GameModule<
  SortGameState,
  SortGamePublicState,
  SortGamePrivateState,
  SortGameAction,
  SortSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.sets && deps.sets.length > 0 ? deps.sets : SORT_SETS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const createRoundShuffledItems = (set: SortSet): SortItem[] =>
    shuffleWith(
      set.items.map((item) => ({
        ...item,
        id: makeOpaqueId('si', nextInt),
      })),
      nextInt,
    );

  const finalizeSortRound = (state: SortGameState, currentNow: number): SortGameState => {
    const correctItems = [...state.shuffledItems].sort((a, b) => a.sortValue - b.sortValue);
    const correctIds = correctItems.map((i) => i.id);
    const nextScores = { ...state.scores };

    const playerResults: SortRevealPlayerResult[] = state.players
      .filter((p) => !state.removedPlayerIds.includes(p.id))
      .map((player) => {
        const submitted = state.ordersByPlayerId[player.id] ?? null;
        if (!submitted) {
          return {
            playerId: player.id,
            nickname: player.nickname,
            orderedIds: null,
            exactMatches: 0,
            adjacentPairs: 0,
            perfectBonus: 0,
            pointsAwarded: 0,
          };
        }
        const result = scoreSortOrder(submitted, correctIds);
        nextScores[player.id] = (nextScores[player.id] ?? 0) + result.pointsAwarded;
        return {
          playerId: player.id,
          nickname: player.nickname,
          orderedIds: [...submitted],
          ...result,
        };
      });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + SORT_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        correctItems: correctItems.map((item) => ({
          id: item.id,
          label: item.label,
          displayValue: item.displayValue,
        })),
        playerResults,
      },
      statusMessage: 'Doğru sıralama ve değerler açıldı!',
    };
  };

  const advanceRoundOrFinish = (state: SortGameState, currentNow: number): SortGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.sets.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Sırala bitti! İşte final puan tablosu.',
      };
    }

    const nextSet = state.sets[nextRound]!;
    return {
      ...state,
      phase: 'SORTING',
      roundIndex: nextRound,
      shuffledItems: createRoundShuffledItems(nextSet),
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.sortDurationSeconds * 1_000,
      ordersByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishSortingEarly = (state: SortGameState, currentNow: number): SortGameState => {
    if (state.phase !== 'SORTING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.ordersByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeSortRound(state, currentNow);
  };

  return {
    id: SORT_GAME_ID,
    name: 'Sırala',
    description:
      '5 öğeyi ölçüte göre doğru sıraya diz ve kilitle! Doğru yer +1, doğru yan yana ikili +1, kusursuz sıra +3.',
    minPlayers: SORT_MIN_PLAYERS,
    maxPlayers: SORT_MAX_PLAYERS,
    minPlayersToContinue: SORT_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: sortGameActionSchema,
    settingsSchema: sortSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<SortSettings>,
    ): SortGameState {
      const settings = sortSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const sets = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'SORTING',
        roundIndex: 0,
        sets,
        shuffledItems: createRoundShuffledItems(sets[0]!),
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.sortDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        ordersByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: SortGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<SortGameState> {
      const parsed = sortGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'LOCK_ORDER') {
        if (state.phase !== 'SORTING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sıralama yalnızca sıralama aşamasında kilitlenebilir.',
          };
        }

        const validIds = new Set(state.shuffledItems.map((item) => item.id));
        const uniqueSubmitted = new Set(action.orderedIds);
        if (
          uniqueSubmitted.size !== SORT_ITEM_COUNT ||
          !action.orderedIds.every((id) => validIds.has(id))
        ) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Geçersiz öğe sıralaması.',
          };
        }

        const nextState: SortGameState = {
          ...state,
          clockMs: currentNow,
          ordersByPlayerId: {
            ...state.ordersByPlayerId,
            [playerId]: [...action.orderedIds],
          },
        };
        return { ok: true, state: maybeFinishSortingEarly(nextState, currentNow) };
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

    onTick(state: SortGameState, dtMs: number): SortGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'SORTING') {
        return finalizeSortRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: SortGameState, playerId: string, permanent = false): SortGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: SortGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishSortingEarly(updated, currentNow);
    },

    onPlayerReturn(state: SortGameState, playerId: string): SortGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: SortGameState): SortGamePublicState {
      const currentSet = state.sets[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.sets.length,
        criteria: currentSet.criteria,
        items: state.shuffledItems.map((i) => ({ id: i.id, label: i.label })),
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        lockedCount: activeConnected.filter((p) => state.ordersByPlayerId[p.id] !== undefined)
          .length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: SortGameState, playerId: string): SortGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const order = state.ordersByPlayerId[playerId] ?? null;
      return {
        myOrder: order ? [...order] : null,
        hasLocked: order !== null,
      };
    },

    isFinished(state: SortGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: SortGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const sortGame = createSortGame();
