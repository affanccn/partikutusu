import {
  ERROR_CODES,
  SPOONERISM_GAME_ID,
  SPOONERISM_ITEMS,
  SPOONERISM_MAX_PLAYERS,
  SPOONERISM_MIN_PLAYERS,
  SPOONERISM_MIN_PLAYERS_TO_CONTINUE,
  SPOONERISM_REVEAL_DURATION_MS,
  buildEmojiPattern,
  normalizeCompactTurkishText,
  spoonerismGameActionSchema,
  spoonerismSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type SpoonerismGameAction,
  type SpoonerismGamePhase,
  type SpoonerismGamePrivateState,
  type SpoonerismGamePublicState,
  type SpoonerismItem,
  type SpoonerismRoundReveal,
  type SpoonerismSettings,
  type SpoonerismSolverInfo,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface SpoonerismGameDeps extends PartyPackDeps {
  items?: readonly SpoonerismItem[];
}

export interface SpoonerismGameState {
  settings: SpoonerismSettings;
  phase: SpoonerismGamePhase;
  roundIndex: number;
  items: SpoonerismItem[];
  roundStartedAt: number;
  hintRevealed: boolean;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  solversOrder: string[];
  roundPointsByPlayerId: Record<string, number>;
  wrongAttemptsByPlayerId: Record<string, number>;
  reveal: SpoonerismRoundReveal | null;
  statusMessage: string | null;
}

export function computeRankPoints(rank: number): number {
  if (rank === 1) return 5;
  if (rank === 2) return 4;
  if (rank === 3) return 3;
  if (rank === 4) return 2;
  return 1;
}

export function createSpoonerismGame(
  deps: SpoonerismGameDeps = {},
): GameModule<
  SpoonerismGameState,
  SpoonerismGamePublicState,
  SpoonerismGamePrivateState,
  SpoonerismGameAction,
  SpoonerismSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.items && deps.items.length > 0 ? deps.items : SPOONERISM_ITEMS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeSolvingRound = (
    state: SpoonerismGameState,
    currentNow: number,
  ): SpoonerismGameState => {
    const item = state.items[state.roundIndex]!;
    const solvers: SpoonerismSolverInfo[] = state.solversOrder.map((pid, idx) => ({
      playerId: pid,
      nickname: getNickname(state.players, pid),
      rank: idx + 1,
      pointsAwarded: state.roundPointsByPlayerId[pid] ?? computeRankPoints(idx + 1),
    }));

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + SPOONERISM_REVEAL_DURATION_MS,
      reveal: {
        answer: item.answer,
        solvers,
      },
      statusMessage: `Doğru ifade: ${item.answer}`,
    };
  };

  const advanceRoundOrFinish = (
    state: SpoonerismGameState,
    currentNow: number,
  ): SpoonerismGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.items.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Doğrusu Neydi bitti! İşte final puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'SOLVING',
      roundIndex: nextRound,
      roundStartedAt: currentNow,
      hintRevealed: false,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.solveDurationSeconds * 1_000,
      solversOrder: [],
      roundPointsByPlayerId: {},
      wrongAttemptsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishSolvingEarly = (
    state: SpoonerismGameState,
    currentNow: number,
  ): SpoonerismGameState => {
    if (state.phase !== 'SOLVING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.solversOrder.includes(p.id))) {
      return state;
    }
    return finalizeSolvingRound(state, currentNow);
  };

  return {
    id: SPOONERISM_GAME_ID,
    name: 'Doğrusu Neydi',
    description:
      'Harfleri ve heceleri karışmış ifadenin doğrusunu en hızlı sen yaz! Sırayla 5-4-3-2-1 puan.',
    minPlayers: SPOONERISM_MIN_PLAYERS,
    maxPlayers: SPOONERISM_MAX_PLAYERS,
    minPlayersToContinue: SPOONERISM_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: spoonerismGameActionSchema,
    settingsSchema: spoonerismSettingsSchema,

    validateSettings(players: GamePlayerInfo[], settings: SpoonerismSettings): string | null {
      const parsed = spoonerismSettingsSchema.safeParse(settings);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? 'Doğrusu Neydi ayarları geçersiz.';
      }
      if (players.length < SPOONERISM_MIN_PLAYERS) {
        return `Bu oyun için en az ${SPOONERISM_MIN_PLAYERS} oyuncu gerekir.`;
      }
      return null;
    },

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<SpoonerismSettings>,
    ): SpoonerismGameState {
      const settings = spoonerismSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const filtered = pool.filter((item) => item.difficulty === settings.difficulty);
      const sourcePool = filtered.length >= settings.roundCount ? filtered : pool;
      const items = pickUniqueItems(sourcePool, settings.roundCount, nextInt);

      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'SOLVING',
        roundIndex: 0,
        items,
        roundStartedAt: currentNow,
        hintRevealed: false,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.solveDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        solversOrder: [],
        roundPointsByPlayerId: {},
        wrongAttemptsByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: SpoonerismGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<SpoonerismGameState> {
      const parsed = spoonerismGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SUBMIT_GUESS') {
        if (state.phase !== 'SOLVING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Tahmin yalnızca çözüm aşamasında gönderilebilir.',
          };
        }
        if (state.solversOrder.includes(playerId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turu zaten doğru bildin.',
          };
        }

        const item = state.items[state.roundIndex]!;
        const isCorrect =
          normalizeCompactTurkishText(action.text) === normalizeCompactTurkishText(item.answer);

        if (!isCorrect) {
          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              wrongAttemptsByPlayerId: {
                ...state.wrongAttemptsByPlayerId,
                [playerId]: (state.wrongAttemptsByPlayerId[playerId] ?? 0) + 1,
              },
            },
          };
        }

        const nextRank = state.solversOrder.length + 1;
        const pts = computeRankPoints(nextRank);
        const nextState: SpoonerismGameState = {
          ...state,
          clockMs: currentNow,
          scores: {
            ...state.scores,
            [playerId]: (state.scores[playerId] ?? 0) + pts,
          },
          solversOrder: [...state.solversOrder, playerId],
          roundPointsByPlayerId: {
            ...state.roundPointsByPlayerId,
            [playerId]: pts,
          },
        };
        return { ok: true, state: maybeFinishSolvingEarly(nextState, currentNow) };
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

    onTick(state: SpoonerismGameState, dtMs: number): SpoonerismGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());

      if (state.phase === 'SOLVING') {
        if (nextNow >= state.phaseEndsAt) {
          return finalizeSolvingRound(state, nextNow);
        }
        const halfMs = (state.settings.solveDurationSeconds * 1_000) / 2;
        if (!state.hintRevealed && nextNow >= state.roundStartedAt + halfMs) {
          return {
            ...state,
            clockMs: nextNow,
            hintRevealed: true,
          };
        }
        return state;
      }

      if (nextNow < state.phaseEndsAt) {
        return state;
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(
      state: SpoonerismGameState,
      playerId: string,
      permanent = false,
    ): SpoonerismGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: SpoonerismGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishSolvingEarly(updated, currentNow);
    },

    onPlayerReturn(state: SpoonerismGameState, playerId: string): SpoonerismGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: SpoonerismGameState): SpoonerismGamePublicState {
      const item = state.items[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.items.length,
        difficulty: state.settings.difficulty,
        scrambled: item.scrambled,
        hintPattern: state.hintRevealed ? buildEmojiPattern(item.answer, true) : null,
        hintRevealed: state.hintRevealed,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        solvedPlayerIds: [...state.solversOrder],
        solvedCount: activeConnected.filter((p) => state.solversOrder.includes(p.id)).length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(
      state: SpoonerismGameState,
      playerId: string,
    ): SpoonerismGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const rankIdx = state.solversOrder.indexOf(playerId);
      const hasSolved = rankIdx !== -1;

      return {
        hasSolved,
        myRank: hasSolved ? rankIdx + 1 : null,
        myPointsThisRound: state.roundPointsByPlayerId[playerId] ?? 0,
        wrongAttempts: state.wrongAttemptsByPlayerId[playerId] ?? 0,
      };
    },

    isFinished(state: SpoonerismGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: SpoonerismGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const spoonerismGame = createSpoonerismGame();
