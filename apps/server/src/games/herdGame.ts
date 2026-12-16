import {
  ERROR_CODES,
  HERD_GAME_ID,
  HERD_MAX_PLAYERS,
  HERD_MIN_PLAYERS,
  HERD_MIN_PLAYERS_TO_CONTINUE,
  HERD_QUESTIONS,
  HERD_REVEAL_DURATION_MS,
  herdGameActionSchema,
  herdSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type HerdGameAction,
  type HerdGamePhase,
  type HerdGamePrivateState,
  type HerdGamePublicState,
  type HerdQuestion,
  type HerdRevealSelection,
  type HerdRoundReveal,
  type HerdSettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface HerdGameDeps extends PartyPackDeps {
  questions?: readonly HerdQuestion[];
}

export interface HerdGameState {
  settings: HerdSettings;
  phase: HerdGamePhase;
  roundIndex: number;
  questions: HerdQuestion[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  selectionsByPlayerId: Record<string, number>;
  reveal: HerdRoundReveal | null;
  statusMessage: string | null;
}

export function createHerdGame(
  deps: HerdGameDeps = {},
): GameModule<
  HerdGameState,
  HerdGamePublicState,
  HerdGamePrivateState,
  HerdGameAction,
  HerdSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.questions && deps.questions.length > 0 ? deps.questions : HERD_QUESTIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeChoosingRound = (state: HerdGameState, currentNow: number): HerdGameState => {
    const question = state.questions[state.roundIndex]!;
    const optionCounts = question.options.map(() => 0);

    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const chosen = state.selectionsByPlayerId[player.id];
      if (chosen !== undefined && chosen >= 0 && chosen < optionCounts.length) {
        optionCounts[chosen] = (optionCounts[chosen] ?? 0) + 1;
      }
    }

    const maxCount = Math.max(0, ...optionCounts);
    const majorityOptionIndices =
      maxCount >= 2
        ? optionCounts.reduce<number[]>((acc, count, idx) => {
            if (count === maxCount) {
              acc.push(idx);
            }
            return acc;
          }, [])
        : [];

    const nextScores = { ...state.scores };
    const selections: HerdRevealSelection[] = state.players
      .filter((p) => !state.removedPlayerIds.includes(p.id))
      .map((player) => {
        const chosen = state.selectionsByPlayerId[player.id] ?? null;
        if (chosen === null) {
          return {
            playerId: player.id,
            nickname: player.nickname,
            optionIndex: null,
            pointsAwarded: 0,
            isBlackSheep: false,
          };
        }
        const count = optionCounts[chosen] ?? 0;
        const inMajority = majorityOptionIndices.includes(chosen);
        const pointsAwarded = inMajority ? 1 : 0;
        const isBlackSheep = count === 1;
        if (pointsAwarded > 0) {
          nextScores[player.id] = (nextScores[player.id] ?? 0) + pointsAwarded;
        }
        return {
          playerId: player.id,
          nickname: player.nickname,
          optionIndex: chosen,
          pointsAwarded,
          isBlackSheep,
        };
      });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + HERD_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        optionCounts,
        majorityOptionIndices,
        selections,
      },
      statusMessage:
        majorityOptionIndices.length > 0
          ? 'Sürüye uyanlar +1 puan aldı!'
          : 'Kimse çoğunluğu yakalayamadı!',
    };
  };

  const advanceRoundOrFinish = (state: HerdGameState, currentNow: number): HerdGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.questions.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Oyun bitti! İşte final puan tablosu.',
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

  const maybeFinishChoosingEarly = (state: HerdGameState, currentNow: number): HerdGameState => {
    if (state.phase !== 'CHOOSING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    const allSelected = connectedActive.every(
      (p) => state.selectionsByPlayerId[p.id] !== undefined,
    );
    if (!allSelected) {
      return state;
    }
    return finalizeChoosingRound(state, currentNow);
  };

  return {
    id: HERD_GAME_ID,
    name: 'Sürü',
    description:
      'Şıklı sorulara çoğunlukla aynı cevabı ver, +1 puan kap! Tek başına kalan kara koyun puan alamaz.',
    minPlayers: HERD_MIN_PLAYERS,
    maxPlayers: HERD_MAX_PLAYERS,
    minPlayersToContinue: HERD_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: herdGameActionSchema,
    settingsSchema: herdSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<HerdSettings>,
    ): HerdGameState {
      const settings = herdSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const questions = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'CHOOSING',
        roundIndex: 0,
        questions,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.chooseDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        selectionsByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: HerdGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<HerdGameState> {
      const parsed = herdGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SELECT_OPTION') {
        if (state.phase !== 'CHOOSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda şık seçimi yapılmıyor.',
          };
        }
        const currentQuestion = state.questions[state.roundIndex]!;
        if (action.optionIndex < 0 || action.optionIndex >= currentQuestion.options.length) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Geçersiz şık seçimi.',
          };
        }

        const nextState: HerdGameState = {
          ...state,
          clockMs: currentNow,
          selectionsByPlayerId: {
            ...state.selectionsByPlayerId,
            [playerId]: action.optionIndex,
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

    onTick(state: HerdGameState, dtMs: number): HerdGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'CHOOSING') {
        return finalizeChoosingRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: HerdGameState, playerId: string, permanent = false): HerdGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: HerdGameState = {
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

    onPlayerReturn(state: HerdGameState, playerId: string): HerdGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: HerdGameState): HerdGamePublicState {
      const question = state.questions[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);
      const submittedCount = activeConnected.filter(
        (p) => state.selectionsByPlayerId[p.id] !== undefined,
      ).length;

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.questions.length,
        question: question.question,
        options: [...question.options],
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: HerdGameState, playerId: string): HerdGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const chosen = state.selectionsByPlayerId[playerId] ?? null;
      return {
        myOptionIndex: chosen,
        hasSubmitted: chosen !== null,
      };
    },

    isFinished(state: HerdGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: HerdGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const herdGame = createHerdGame();
