import {
  ERROR_CODES,
  WHO_SAID_GAME_ID,
  WHO_SAID_MAX_PLAYERS,
  WHO_SAID_MIN_PLAYERS,
  WHO_SAID_MIN_PLAYERS_TO_CONTINUE,
  WHO_SAID_QUESTIONS,
  WHO_SAID_REVEAL_DURATION_MS,
  whoSaidGameActionSchema,
  whoSaidSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WhoSaidCandidateAuthor,
  type WhoSaidGameAction,
  type WhoSaidGamePhase,
  type WhoSaidGamePrivateState,
  type WhoSaidGamePublicState,
  type WhoSaidQuestion,
  type WhoSaidRevealAnswer,
  type WhoSaidRoundReveal,
  type WhoSaidSettings,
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

export interface WhoSaidGameDeps extends PartyPackDeps {
  questions?: readonly WhoSaidQuestion[];
}

export interface WhoSaidStoredAnswer {
  id: string;
  authorId: string;
  text: string;
}

export interface WhoSaidGameState {
  settings: WhoSaidSettings;
  phase: WhoSaidGamePhase;
  roundIndex: number;
  questions: WhoSaidQuestion[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  submittedByPlayerId: Record<string, string>;
  shuffledAnswers: WhoSaidStoredAnswer[];
  matchesByPlayerId: Record<string, Record<string, string>>;
  reveal: WhoSaidRoundReveal | null;
  statusMessage: string | null;
}

export function createWhoSaidGame(
  deps: WhoSaidGameDeps = {},
): GameModule<
  WhoSaidGameState,
  WhoSaidGamePublicState,
  WhoSaidGamePrivateState,
  WhoSaidGameAction,
  WhoSaidSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.questions && deps.questions.length > 0 ? deps.questions : WHO_SAID_QUESTIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getCandidateAuthors = (state: WhoSaidGameState): WhoSaidCandidateAuthor[] => {
    const authorIds = new Set(state.shuffledAnswers.map((a) => a.authorId));
    return state.players
      .filter((p) => authorIds.has(p.id))
      .map((p) => ({ id: p.id, nickname: p.nickname }));
  };

  const transitionToMatchingOrEmptyReveal = (
    state: WhoSaidGameState,
    currentNow: number,
  ): WhoSaidGameState => {
    const rawAnswers: WhoSaidStoredAnswer[] = [];
    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const text = state.submittedByPlayerId[player.id];
      if (text !== undefined) {
        rawAnswers.push({
          id: makeOpaqueId('ans', nextInt),
          authorId: player.id,
          text,
        });
      }
    }

    if (rawAnswers.length < 2) {
      return {
        ...state,
        phase: 'REVEAL',
        clockMs: currentNow,
        phaseEndsAt: currentNow + WHO_SAID_REVEAL_DURATION_MS,
        shuffledAnswers: rawAnswers,
        matchesByPlayerId: {},
        reveal: {
          answers: rawAnswers.map((a) => ({
            id: a.id,
            text: a.text,
            authorId: a.authorId,
            authorNickname: getNickname(state.players, a.authorId),
            guessedBy: [],
          })),
          roundPointsByPlayerId: {},
        },
        statusMessage: 'Eşleştirme için en az 2 cevap gerekli; bu tur puan verilmedi.',
      };
    }

    return {
      ...state,
      phase: 'MATCHING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.matchingDurationSeconds * 1_000,
      shuffledAnswers: shuffleWith(rawAnswers, nextInt),
      matchesByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const finalizeMatchingRound = (state: WhoSaidGameState, currentNow: number): WhoSaidGameState => {
    const nextScores = { ...state.scores };
    const roundPointsByPlayerId: Record<string, number> = {};

    const revealAnswers: WhoSaidRevealAnswer[] = state.shuffledAnswers.map((ans) => {
      const guessedBy = Object.entries(state.matchesByPlayerId)
        .filter(([matcherId, map]) => matcherId !== ans.authorId && map[ans.id] !== undefined)
        .map(([matcherId, map]) => {
          const guessedAuthorId = map[ans.id]!;
          const isCorrect = guessedAuthorId === ans.authorId;
          if (isCorrect) {
            nextScores[matcherId] = (nextScores[matcherId] ?? 0) + 1;
            nextScores[ans.authorId] = (nextScores[ans.authorId] ?? 0) + 1;
            roundPointsByPlayerId[matcherId] = (roundPointsByPlayerId[matcherId] ?? 0) + 1;
            roundPointsByPlayerId[ans.authorId] = (roundPointsByPlayerId[ans.authorId] ?? 0) + 1;
          }
          return {
            matcherId,
            matcherNickname: getNickname(state.players, matcherId),
            guessedAuthorId,
            guessedAuthorNickname: getNickname(state.players, guessedAuthorId),
            isCorrect,
          };
        });

      return {
        id: ans.id,
        text: ans.text,
        authorId: ans.authorId,
        authorNickname: getNickname(state.players, ans.authorId),
        guessedBy,
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + WHO_SAID_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        answers: revealAnswers,
        roundPointsByPlayerId,
      },
      statusMessage: 'Cevap sahipleri açıldı!',
    };
  };

  const advanceRoundOrFinish = (state: WhoSaidGameState, currentNow: number): WhoSaidGameState => {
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
      phase: 'WRITING',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.writingDurationSeconds * 1_000,
      submittedByPlayerId: {},
      shuffledAnswers: [],
      matchesByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishWritingEarly = (
    state: WhoSaidGameState,
    currentNow: number,
  ): WhoSaidGameState => {
    if (state.phase !== 'WRITING') {
      return state;
    }
    const activeConnected = getConnectedActivePlayers(state);
    if (activeConnected.length === 0) {
      return state;
    }
    if (!activeConnected.every((p) => state.submittedByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return transitionToMatchingOrEmptyReveal(state, currentNow);
  };

  const maybeFinishMatchingEarly = (
    state: WhoSaidGameState,
    currentNow: number,
  ): WhoSaidGameState => {
    if (state.phase !== 'MATCHING') {
      return state;
    }
    const activeConnected = getConnectedActivePlayers(state);
    if (activeConnected.length === 0) {
      return state;
    }
    if (!activeConnected.every((p) => state.matchesByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeMatchingRound(state, currentNow);
  };

  return {
    id: WHO_SAID_GAME_ID,
    name: 'Kim Dedi?',
    description:
      'Sorulara cevap yaz, karışık açılan cevapları kimin yazdığını tahmin et! Doğru eşleştirme +1, yazar +1 puan.',
    minPlayers: WHO_SAID_MIN_PLAYERS,
    maxPlayers: WHO_SAID_MAX_PLAYERS,
    minPlayersToContinue: WHO_SAID_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: whoSaidGameActionSchema,
    settingsSchema: whoSaidSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<WhoSaidSettings>,
    ): WhoSaidGameState {
      const settings = whoSaidSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const questions = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'WRITING',
        roundIndex: 0,
        questions,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.writingDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        submittedByPlayerId: {},
        shuffledAnswers: [],
        matchesByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: WhoSaidGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<WhoSaidGameState> {
      const parsed = whoSaidGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SUBMIT_ANSWER') {
        if (state.phase !== 'WRITING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Cevap yalnızca yazma aşamasında gönderilebilir.',
          };
        }
        if (state.submittedByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turdaki cevabını zaten gönderdin.',
          };
        }

        const nextState: WhoSaidGameState = {
          ...state,
          clockMs: currentNow,
          submittedByPlayerId: {
            ...state.submittedByPlayerId,
            [playerId]: action.text,
          },
        };
        return { ok: true, state: maybeFinishWritingEarly(nextState, currentNow) };
      }

      if (action.type === 'SUBMIT_MATCHES') {
        if (state.phase !== 'MATCHING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda eşleştirme aşamasında değiliz.',
          };
        }

        const ownAnswer = state.shuffledAnswers.find((a) => a.authorId === playerId) ?? null;
        const expectedAnswers = state.shuffledAnswers.filter((a) => a.authorId !== playerId);
        const validAuthorIds = new Set(state.shuffledAnswers.map((a) => a.authorId));
        const matchKeys = Object.keys(action.matches);

        if (ownAnswer && action.matches[ownAnswer.id] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kendi cevabını eşleştiremezsin.',
          };
        }

        if (matchKeys.length !== expectedAnswers.length) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Diğer oyuncuların tüm cevaplarını eşleştirmelisin.',
          };
        }

        for (const ans of expectedAnswers) {
          const guessedAuthorId = action.matches[ans.id];
          if (!guessedAuthorId || !validAuthorIds.has(guessedAuthorId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz eşleştirme seçimi.',
            };
          }
          if (ownAnswer && guessedAuthorId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Başka birinin cevabına kendini seçemezsin.',
            };
          }
        }

        const nextState: WhoSaidGameState = {
          ...state,
          clockMs: currentNow,
          matchesByPlayerId: {
            ...state.matchesByPlayerId,
            [playerId]: { ...action.matches },
          },
        };
        return { ok: true, state: maybeFinishMatchingEarly(nextState, currentNow) };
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

    onTick(state: WhoSaidGameState, dtMs: number): WhoSaidGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'WRITING') {
        return transitionToMatchingOrEmptyReveal(state, nextNow);
      }
      if (state.phase === 'MATCHING') {
        return finalizeMatchingRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: WhoSaidGameState, playerId: string, permanent = false): WhoSaidGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: WhoSaidGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (updated.phase === 'WRITING') {
        return maybeFinishWritingEarly(updated, currentNow);
      }
      if (updated.phase === 'MATCHING') {
        return maybeFinishMatchingEarly(updated, currentNow);
      }
      return updated;
    },

    onPlayerReturn(state: WhoSaidGameState, playerId: string): WhoSaidGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: WhoSaidGameState): WhoSaidGamePublicState {
      const question = state.questions[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.questions.length,
        prompt: question.prompt,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount: activeConnected.filter((p) => state.submittedByPlayerId[p.id] !== undefined)
          .length,
        matchedCount: activeConnected.filter((p) => state.matchesByPlayerId[p.id] !== undefined)
          .length,
        totalActiveCount: activeConnected.length,
        answers:
          state.phase === 'MATCHING'
            ? state.shuffledAnswers.map((a) => ({ id: a.id, text: a.text }))
            : [],
        candidateAuthors: state.phase === 'MATCHING' ? getCandidateAuthors(state) : [],
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: WhoSaidGameState, playerId: string): WhoSaidGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const myAnswer = state.submittedByPlayerId[playerId] ?? null;
      const ownAnswer = state.shuffledAnswers.find((a) => a.authorId === playerId) ?? null;
      const myMatches = state.matchesByPlayerId[playerId] ?? null;

      return {
        myAnswer,
        hasSubmittedAnswer: myAnswer !== null,
        ownAnswerId: ownAnswer ? ownAnswer.id : null,
        myMatches,
        hasSubmittedMatches: myMatches !== null,
      };
    },

    isFinished(state: WhoSaidGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WhoSaidGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const whoSaidGame = createWhoSaidGame();
