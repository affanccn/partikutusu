import {
  DEFAULT_FLAG_CAPITAL_SETTINGS,
  ERROR_CODES,
  FLAG_CAPITAL_GAME_ID,
  FLAG_CAPITAL_MAX_PLAYERS,
  FLAG_CAPITAL_MIN_PLAYERS,
  buildStandingsFromScores,
  flagCapitalActionSchema,
  flagCapitalSettingsSchema,
  type FlagCapitalAction,
  type FlagCapitalPhase,
  type FlagCapitalPrivateState,
  type FlagCapitalPublicState,
  type FlagCapitalQuestion,
  type FlagCapitalRevealSummary,
  type FlagCapitalSettings,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
} from '@parti/shared';
import {
  FLAG_CAPITAL_COUNTRIES,
  calculateFlagCapitalScore,
  generateFlagCapitalQuestion,
} from '@parti/shared/flag-capital';

export interface FlagCapitalModuleDeps {
  rng?: () => number;
  now?: () => number;
}

interface FlagCapitalPlayerState {
  id: string;
  nickname: string;
  score: number;
  correctCount: number;
  streak: number;
  isConnected: boolean;
  isRemoved: boolean;
}

interface PlayerAnswerRecord {
  optionId: string;
  answeredAt: number;
}

export interface FlagCapitalGameState {
  phase: FlagCapitalPhase;
  settings: FlagCapitalSettings;
  roundIndex: number;
  totalRounds: number;
  usedCountryIds: string[];
  currentQuestion: FlagCapitalQuestion;
  questionStartedAt: number;
  phaseEndsAt: number | null;
  answersByPlayerId: Record<string, PlayerAnswerRecord>;
  reveal: FlagCapitalRevealSummary | null;
  players: FlagCapitalPlayerState[];
  hostPlayerId: string;
  winnerIds: string[];
  statusMessage: string | null;
}

const REVEAL_DURATION_MS = 4_000;

function computeWinnerIds(players: readonly FlagCapitalPlayerState[]): string[] {
  const active = players.filter((p) => !p.isRemoved);
  const pool = active.length > 0 ? active : players;
  if (pool.length === 0) return [];
  const top = Math.max(...pool.map((p) => p.score));
  return pool.filter((p) => p.score === top).map((p) => p.id);
}

function getActiveConnectedPlayers(state: FlagCapitalGameState): FlagCapitalPlayerState[] {
  return state.players.filter((p) => !p.isRemoved && p.isConnected);
}

export function createFlagCapitalGame(
  deps: FlagCapitalModuleDeps = {},
): GameModule<
  FlagCapitalGameState,
  FlagCapitalPublicState,
  FlagCapitalPrivateState,
  FlagCapitalAction,
  FlagCapitalSettings
> {
  const rng = deps.rng ?? Math.random;
  const nowFn = deps.now ?? Date.now;

  function buildQuestion(
    settings: FlagCapitalSettings,
    usedIds: readonly string[],
  ): FlagCapitalQuestion {
    return generateFlagCapitalQuestion(FLAG_CAPITAL_COUNTRIES, {
      questionType: settings.questionType,
      difficulty: settings.difficulty,
      region: settings.region,
      excludeCountryIds: new Set(usedIds),
      rng,
    });
  }

  function resolveRound(state: FlagCapitalGameState, now: number): FlagCapitalGameState {
    const durationMs = state.settings.turnDurationSeconds * 1_000;
    const deadline = state.phaseEndsAt ?? state.questionStartedAt + durationMs;
    const correctId = state.currentQuestion.correctOptionId;

    const answerRows: FlagCapitalRevealSummary['answers'] = [];
    const nextPlayers = state.players.map((player) => {
      if (player.isRemoved) {
        return player;
      }
      const rec = state.answersByPlayerId[player.id];
      const isCorrect = rec !== undefined && rec.optionId === correctId;
      const remainingMs = rec ? Math.max(0, deadline - rec.answeredAt) : 0;
      const pointsEarned = calculateFlagCapitalScore(isCorrect, remainingMs, durationMs);
      const responseMs = rec ? Math.max(0, rec.answeredAt - state.questionStartedAt) : null;

      answerRows.push({
        playerId: player.id,
        nickname: player.nickname,
        optionId: rec?.optionId ?? null,
        isCorrect,
        pointsEarned,
        responseMs,
      });

      return {
        ...player,
        score: player.score + pointsEarned,
        correctCount: isCorrect ? player.correctCount + 1 : player.correctCount,
        streak: isCorrect ? player.streak + 1 : 0,
      };
    });

    const reveal: FlagCapitalRevealSummary = {
      correctOptionId: correctId,
      correctLabel: state.currentQuestion.correctLabel,
      countryName: state.currentQuestion.countryName,
      capitalName: state.currentQuestion.capitalName,
      flagIsoCode:
        FLAG_CAPITAL_COUNTRIES.find((c) => c.id === state.currentQuestion.countryId)?.isoCode ??
        state.currentQuestion.flagIsoCode ??
        'tr',
      answers: answerRows,
    };

    const isLastRound = state.roundIndex + 1 >= state.totalRounds;
    return {
      ...state,
      phase: 'REVEAL',
      players: nextPlayers,
      reveal,
      phaseEndsAt: now + REVEAL_DURATION_MS,
      winnerIds: isLastRound ? computeWinnerIds(nextPlayers) : [],
      statusMessage: isLastRound
        ? 'Son soru tamamlandı! Final tablosu hazırlanıyor…'
        : `Doğru cevap: ${state.currentQuestion.correctLabel}`,
    };
  }

  function advanceAfterReveal(state: FlagCapitalGameState, now: number): FlagCapitalGameState {
    if (state.roundIndex + 1 >= state.totalRounds) {
      const winnerIds = computeWinnerIds(state.players);
      const winnerNames = state.players
        .filter((p) => winnerIds.includes(p.id))
        .map((p) => p.nickname)
        .join(', ');
      return {
        ...state,
        phase: 'GAME_OVER',
        phaseEndsAt: null,
        winnerIds,
        statusMessage: winnerNames ? `Kazanan: ${winnerNames}!` : 'Oyun tamamlandı!',
      };
    }

    const nextUsed = [...state.usedCountryIds, state.currentQuestion.countryId];
    const nextQuestion = buildQuestion(state.settings, nextUsed);
    return {
      ...state,
      phase: 'QUESTION',
      roundIndex: state.roundIndex + 1,
      usedCountryIds: nextUsed,
      currentQuestion: nextQuestion,
      questionStartedAt: now,
      phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
      answersByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  }

  return {
    id: FLAG_CAPITAL_GAME_ID,
    name: 'Bayrak ve Başkent',
    description: 'Dünya bayraklarını ve başkentlerini hızla tahmin et, en yüksek puanı topla!',
    minPlayers: FLAG_CAPITAL_MIN_PLAYERS,
    maxPlayers: FLAG_CAPITAL_MAX_PLAYERS,
    minPlayersToContinue: FLAG_CAPITAL_MIN_PLAYERS,
    matchFormat: 'all-players',
    actionSchema: flagCapitalActionSchema,
    settingsSchema: flagCapitalSettingsSchema,

    createInitialState(
      players: readonly GamePlayerInfo[],
      rawSettings?: FlagCapitalSettings,
    ): FlagCapitalGameState {
      const settings: FlagCapitalSettings = rawSettings
        ? flagCapitalSettingsSchema.parse(rawSettings)
        : DEFAULT_FLAG_CAPITAL_SETTINGS;
      const now = nowFn();
      const firstQuestion = buildQuestion(settings, []);

      return {
        phase: 'QUESTION',
        settings,
        roundIndex: 0,
        totalRounds: settings.roundCount,
        usedCountryIds: [],
        currentQuestion: firstQuestion,
        questionStartedAt: now,
        phaseEndsAt: now + settings.turnDurationSeconds * 1_000,
        answersByPlayerId: {},
        reveal: null,
        players: players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          score: 0,
          correctCount: 0,
          streak: 0,
          isConnected: true,
          isRemoved: false,
        })),
        hostPlayerId: players[0]?.id ?? '',
        winnerIds: [],
        statusMessage: null,
      };
    },

    handleAction(state, playerId, action, context) {
      const now = nowFn();
      const player = state.players.find((p) => p.id === playerId && !p.isRemoved);
      if (!player) {
        return {
          ok: false,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Bu oyunda aktif oyuncu bulunamadı.',
        };
      }

      if (action.type === 'SUBMIT_ANSWER') {
        if (state.phase !== 'QUESTION') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda cevap gönderme aşamasında değil.',
          };
        }
        if (state.answersByPlayerId[playerId]) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu soruya zaten cevap verdin.',
          };
        }
        const validOption = state.currentQuestion.options.some((o) => o.id === action.optionId);
        if (!validOption) {
          return {
            ok: false,
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Geçersiz şık seçimi.',
          };
        }

        const nextAnswers: Record<string, PlayerAnswerRecord> = {
          ...state.answersByPlayerId,
          [playerId]: { optionId: action.optionId, answeredAt: now },
        };
        const updated: FlagCapitalGameState = {
          ...state,
          answersByPlayerId: nextAnswers,
        };

        const activeConnected = getActiveConnectedPlayers(updated);
        const allAnswered =
          activeConnected.length > 0 &&
          activeConnected.every((p) => nextAnswers[p.id] !== undefined);

        return {
          ok: true,
          state: allAnswered ? resolveRound(updated, now) : updated,
        };
      }

      if (action.type === 'NEXT_ROUND') {
        if (state.phase !== 'REVEAL') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda sonraki tura geçilemez.',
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
        return {
          ok: true,
          state: advanceAfterReveal(state, now),
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz oyun hamlesi.',
      };
    },

    onTick(state) {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const now = nowFn();
      if (now < state.phaseEndsAt) {
        return state;
      }
      if (state.phase === 'QUESTION') {
        return resolveRound(state, now);
      }
      if (state.phase === 'REVEAL') {
        return advanceAfterReveal(state, now);
      }
      return state;
    },

    onPlayerLeave(state, playerId, permanent = false) {
      if (state.phase === 'GAME_OVER') {
        return state;
      }
      const now = nowFn();
      let changed = false;
      const nextPlayers = state.players.map((p) => {
        if (p.id !== playerId) return p;
        changed = true;
        return {
          ...p,
          isConnected: false,
          isRemoved: permanent ? true : p.isRemoved,
        };
      });
      if (!changed) return state;

      const updated: FlagCapitalGameState = { ...state, players: nextPlayers };
      if (updated.phase === 'QUESTION') {
        const activeConnected = getActiveConnectedPlayers(updated);
        if (
          activeConnected.length > 0 &&
          activeConnected.every((p) => updated.answersByPlayerId[p.id] !== undefined)
        ) {
          return resolveRound(updated, now);
        }
      }
      return updated;
    },

    onPlayerReturn(state, playerId) {
      let changed = false;
      const nextPlayers = state.players.map((p) => {
        if (p.id !== playerId || p.isRemoved) return p;
        if (p.isConnected) return p;
        changed = true;
        return { ...p, isConnected: true };
      });
      return changed ? { ...state, players: nextPlayers } : state;
    },

    getPublicState(state): FlagCapitalPublicState {
      const activeConnected = getActiveConnectedPlayers(state);
      const submittedCount = activeConnected.filter(
        (p) => state.answersByPlayerId[p.id] !== undefined,
      ).length;

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.totalRounds,
        questionType: state.currentQuestion.questionType,
        promptText: state.currentQuestion.promptText,
        flagIsoCode: state.currentQuestion.flagIsoCode,
        options: state.currentQuestion.options,
        submittedCount,
        totalActiveCount: activeConnected.length,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: nowFn(),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          streak: p.streak,
          isConnected: p.isConnected,
          isRemoved: p.isRemoved,
        })),
        reveal: state.phase === 'REVEAL' || state.phase === 'GAME_OVER' ? state.reveal : null,
        winnerIds: state.winnerIds,
        statusMessage: state.statusMessage,
        settings: state.settings,
      };
    },

    getPrivateState(state, playerId): FlagCapitalPrivateState {
      const rec = state.answersByPlayerId[playerId];
      return {
        hasSubmitted: rec !== undefined,
        myOptionId: rec?.optionId ?? null,
      };
    },

    isFinished(state): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state): GameFinalStanding[] {
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: p.score,
          tieBreaker: p.correctCount,
        })),
      );
    },
  };
}

export const flagCapitalGame = createFlagCapitalGame();
