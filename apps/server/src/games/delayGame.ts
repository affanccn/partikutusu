import {
  DELAY_GAME_ID,
  DELAY_MAX_PLAYERS,
  DELAY_MIN_PLAYERS,
  DELAY_MIN_PLAYERS_TO_CONTINUE,
  DELAY_QUESTIONS,
  ERROR_CODES,
  buildStandingsFromScores,
  delayGameActionSchema,
  delaySettingsSchema,
  normalizeCompactTurkishText,
  normalizeTurkishText,
  type DelayGameAction,
  type DelayGamePhase,
  type DelayGamePrivateState,
  type DelayGamePublicState,
  type DelayQuestion,
  type DelaySettings,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
} from '@parti/shared';
import { resolveNextInt, resolveNow, shuffleWith, type PartyPackDeps } from './partyPackHelpers';

export interface DelayGameDeps extends PartyPackDeps {
  questions?: readonly DelayQuestion[];
}

export interface DelayPlayerProgress {
  questionIndex: number;
  correctCount: number;
  wrongCount: number;
  lastFeedback: 'correct' | 'wrong' | null;
}

export interface DelayGameState {
  settings: DelaySettings;
  phase: DelayGamePhase;
  questions: DelayQuestion[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  progressByPlayerId: Record<string, DelayPlayerProgress>;
  statusMessage: string | null;
}

export function isDelayAnswerMatch(guess: string, acceptedAnswers: readonly string[]): boolean {
  const normGuess = normalizeTurkishText(guess);
  const compactGuess = normalizeCompactTurkishText(guess);
  if (!normGuess && !compactGuess) {
    return false;
  }
  return acceptedAnswers.some(
    (ans) =>
      normalizeTurkishText(ans) === normGuess || normalizeCompactTurkishText(ans) === compactGuess,
  );
}

export function createDelayGame(
  deps: DelayGameDeps = {},
): GameModule<
  DelayGameState,
  DelayGamePublicState,
  DelayGamePrivateState,
  DelayGameAction,
  DelaySettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.questions && deps.questions.length > 0 ? deps.questions : DELAY_QUESTIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  return {
    id: DELAY_GAME_ID,
    name: 'Rötar',
    description:
      'Süre boyunca ekrandaki sorunun değil BİR ÖNCEKİ sorunun cevabını yaz! İlk soru boş geçilir.',
    minPlayers: DELAY_MIN_PLAYERS,
    maxPlayers: DELAY_MAX_PLAYERS,
    minPlayersToContinue: DELAY_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: delayGameActionSchema,
    settingsSchema: delaySettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<DelaySettings>,
    ): DelayGameState {
      const settings = delaySettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const questions = shuffleWith(pool, nextInt);
      const progressByPlayerId: Record<string, DelayPlayerProgress> = {};
      for (const p of players) {
        progressByPlayerId[p.id] = {
          questionIndex: 0,
          correctCount: 0,
          wrongCount: 0,
          lastFeedback: null,
        };
      }

      return {
        settings,
        phase: 'PLAYING',
        questions,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.durationSeconds * 1_000,
        players: [...players],
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        progressByPlayerId,
        statusMessage: null,
      };
    },

    handleAction(
      state: DelayGameState,
      playerId: string,
      rawAction: unknown,
    ): GameActionResult<DelayGameState> {
      const parsed = delayGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Süre dolduğu için artık cevap gönderilemez.',
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyundan çıkarıldığınız için hamle yapamazsınız.',
        };
      }

      const progress = state.progressByPlayerId[playerId];
      if (!progress) {
        return {
          ok: false,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Oyuncu bulunamadı.',
        };
      }

      const currentNow = Math.max(state.clockMs, now());
      if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Süre doldu!',
        };
      }

      const action = parsed.data;
      if (action.type === 'ADVANCE_FIRST') {
        if (progress.questionIndex !== 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Yalnızca ilk soru boş geçilebilir.',
          };
        }

        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            progressByPlayerId: {
              ...state.progressByPlayerId,
              [playerId]: {
                ...progress,
                questionIndex: 1,
                lastFeedback: null,
              },
            },
          },
        };
      }

      if (progress.questionIndex === 0) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'İlk soruya cevap yazılmaz; önce ilk soruyu geçmelisin.',
        };
      }

      const prevQuestion = state.questions[progress.questionIndex - 1];
      if (!prevQuestion) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Tüm soruları zaten tamamladın!',
        };
      }

      const isCorrect = isDelayAnswerMatch(action.text, prevQuestion.acceptedAnswers);
      const nextIdx = progress.questionIndex + 1;

      return {
        ok: true,
        state: {
          ...state,
          clockMs: currentNow,
          progressByPlayerId: {
            ...state.progressByPlayerId,
            [playerId]: {
              questionIndex: nextIdx,
              correctCount: progress.correctCount + (isCorrect ? 1 : 0),
              wrongCount: progress.wrongCount + (isCorrect ? 0 : 1),
              lastFeedback: isCorrect ? 'correct' : 'wrong',
            },
          },
        },
      };
    },

    onTick(state: DelayGameState, dtMs: number): DelayGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: nextNow,
        phaseEndsAt: null,
        statusMessage: 'Süre doldu! İşte Rötar puan tablosu.',
      };
    },

    onPlayerLeave(state: DelayGameState, playerId: string, permanent = false): DelayGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      return {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
    },

    onPlayerReturn(state: DelayGameState, playerId: string): DelayGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: DelayGameState): DelayGamePublicState {
      return {
        phase: state.phase,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => {
          const prog = state.progressByPlayerId[p.id];
          const answeredCount = prog ? prog.correctCount + prog.wrongCount : 0;
          return {
            id: p.id,
            nickname: p.nickname,
            isConnected: !state.disconnectedPlayerIds.includes(p.id),
            isRemoved: state.removedPlayerIds.includes(p.id),
            score: prog?.correctCount ?? 0,
            answeredCount,
          };
        }),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: DelayGameState, playerId: string): DelayGamePrivateState | null {
      const prog = state.progressByPlayerId[playerId];
      if (!prog) {
        return null;
      }
      const prevExists =
        prog.questionIndex === 0 || Boolean(state.questions[prog.questionIndex - 1]);
      const currentQuestion = prevExists ? (state.questions[prog.questionIndex] ?? null) : null;
      const finishedAll = prog.questionIndex > state.questions.length;

      return {
        currentQuestionIndex: prog.questionIndex,
        currentQuestionText: currentQuestion ? currentQuestion.question : null,
        isFirstQuestion: prog.questionIndex === 0,
        correctCount: prog.correctCount,
        wrongCount: prog.wrongCount,
        lastFeedback: prog.lastFeedback,
        finishedAll,
      };
    },

    isFinished(state: DelayGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: DelayGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => {
          const prog = state.progressByPlayerId[p.id];
          return {
            playerId: p.id,
            score: prog?.correctCount ?? 0,
            tieBreaker: -(prog?.wrongCount ?? 0),
          };
        }),
      );
    },
  };
}

export const delayGame = createDelayGame();
