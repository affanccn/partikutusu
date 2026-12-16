import crypto from 'node:crypto';
import {
  BLUFF_GAME_ID,
  BLUFF_INTRO_MS,
  BLUFF_MAX_OPTIONS,
  BLUFF_QUESTIONS,
  BLUFF_REVEAL_DURATION_MS,
  ERROR_CODES,
  bluffGameActionSchema,
  bluffGameSettingsSchema,
  normalizeBluffAnswer,
  type BluffGameAction,
  type BluffGamePhase,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type BluffGameSettings,
  type BluffPublicPlayer,
  type BluffQuestion,
  type BluffQuestionReveal,
  type BluffRevealOption,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  buildStandingsFromScores,
} from '@parti/shared';

export interface BluffGameDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  now?: () => number;
  questions?: readonly BluffQuestion[];
}

export interface BluffServerOption {
  id: string;
  text: string;
  isCorrect: boolean;
  ownerIds: string[];
}

export interface BluffGameState {
  settings: BluffGameSettings;
  phase: BluffGamePhase;
  questions: BluffQuestion[];
  currentQuestionIndex: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  scores: Record<string, number>;
  disconnectedPlayerIds: string[];
  removedPlayerIds: string[];
  liesByPlayerId: Record<string, string>;
  lieOrder: string[];
  options: BluffServerOption[];
  selectionsByPlayerId: Record<string, string>;
  reveal: BluffQuestionReveal | null;
  statusMessage: string | null;
}

const defaultNextInt = (minInclusive: number, maxInclusive: number): number =>
  crypto.randomInt(minInclusive, maxInclusive + 1);

function shuffle<T>(items: readonly T[], nextInt: (min: number, max: number) => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = nextInt(0, i);
    const temp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = temp;
  }
  return copy;
}

export function createBluffGame(
  deps: BluffGameDeps = {},
): GameModule<
  BluffGameState,
  BluffGamePublicState,
  BluffGamePrivateState,
  BluffGameAction,
  BluffGameSettings
> {
  const nextInt = deps.nextInt ?? defaultNextInt;
  const now = deps.now ?? (() => Date.now());
  const questionBank = deps.questions ?? BLUFF_QUESTIONS;

  const getActiveConnectedPlayers = (state: BluffGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) => !state.removedPlayerIds.includes(p.id) && !state.disconnectedPlayerIds.includes(p.id),
    );

  const createOpaqueOptionId = (usedIds: Set<string>): string => {
    let candidate = '';
    do {
      const a = nextInt(1000, 999_999);
      const b = nextInt(1000, 999_999);
      candidate = `opt_${a.toString(36)}_${b.toString(36)}`;
    } while (usedIds.has(candidate));
    usedIds.add(candidate);
    return candidate;
  };

  const buildSelectingOrReveal = (state: BluffGameState, currentNow: number): BluffGameState => {
    const currentQuestion = state.questions[state.currentQuestionIndex]!;
    const mergedByNorm = new Map<string, { text: string; ownerIds: string[] }>();

    for (const playerId of state.lieOrder) {
      const rawText = state.liesByPlayerId[playerId];
      if (!rawText) {
        continue;
      }
      const norm = normalizeBluffAnswer(rawText);
      if (!norm) {
        continue;
      }

      const existing = mergedByNorm.get(norm);
      if (existing) {
        if (!existing.ownerIds.includes(playerId)) {
          existing.ownerIds.push(playerId);
        }
      } else if (mergedByNorm.size < BLUFF_MAX_OPTIONS - 1) {
        mergedByNorm.set(norm, {
          text: rawText,
          ownerIds: [playerId],
        });
      }
    }

    const usedIds = new Set<string>();
    const correctOption: BluffServerOption = {
      id: createOpaqueOptionId(usedIds),
      text: currentQuestion.answer,
      isCorrect: true,
      ownerIds: [],
    };

    if (mergedByNorm.size === 0) {
      const zeroPoints: Record<string, number> = {};
      for (const p of state.players) {
        zeroPoints[p.id] = 0;
      }

      return {
        ...state,
        phase: 'REVEAL',
        clockMs: currentNow,
        phaseEndsAt: currentNow + BLUFF_REVEAL_DURATION_MS,
        options: [correctOption],
        selectionsByPlayerId: {},
        statusMessage: 'Hiç yalan yazılmadığı için seçim aşaması atlandı, puan verilmedi.',
        reveal: {
          correctAnswer: currentQuestion.answer,
          options: [
            {
              id: correctOption.id,
              text: correctOption.text,
              isCorrect: true,
              ownerIds: [],
              ownerNicknames: [],
              voterIds: [],
              voterNicknames: [],
            },
          ],
          roundPointsByPlayerId: zeroPoints,
        },
      };
    }

    const lieOptions: BluffServerOption[] = Array.from(mergedByNorm.values()).map((entry) => ({
      id: createOpaqueOptionId(usedIds),
      text: entry.text,
      isCorrect: false,
      ownerIds: entry.ownerIds,
    }));

    const allOptions = shuffle([correctOption, ...lieOptions], nextInt);

    return {
      ...state,
      phase: 'SELECTING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.selectingDurationSeconds * 1_000,
      options: allOptions,
      selectionsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const resolveSelecting = (state: BluffGameState, currentNow: number): BluffGameState => {
    const currentQuestion = state.questions[state.currentQuestionIndex]!;
    const nicknameById = new Map(state.players.map((p) => [p.id, p.nickname]));
    const optionById = new Map(state.options.map((o) => [o.id, o]));
    const votersByOptionId = new Map<string, string[]>();

    const roundPointsByPlayerId: Record<string, number> = {};
    for (const p of state.players) {
      roundPointsByPlayerId[p.id] = 0;
    }

    const nextScores = { ...state.scores };

    for (const [voterId, optionId] of Object.entries(state.selectionsByPlayerId)) {
      const opt = optionById.get(optionId);
      if (!opt) {
        continue;
      }

      const voters = votersByOptionId.get(optionId) ?? [];
      voters.push(voterId);
      votersByOptionId.set(optionId, voters);

      if (opt.isCorrect) {
        if (!state.removedPlayerIds.includes(voterId)) {
          roundPointsByPlayerId[voterId] = (roundPointsByPlayerId[voterId] ?? 0) + 2;
          nextScores[voterId] = (nextScores[voterId] ?? 0) + 2;
        }
      } else {
        for (const ownerId of opt.ownerIds) {
          if (ownerId !== voterId && !state.removedPlayerIds.includes(ownerId)) {
            roundPointsByPlayerId[ownerId] = (roundPointsByPlayerId[ownerId] ?? 0) + 1;
            nextScores[ownerId] = (nextScores[ownerId] ?? 0) + 1;
          }
        }
      }
    }

    const revealOptions: BluffRevealOption[] = state.options.map((opt) => {
      const voterIds = votersByOptionId.get(opt.id) ?? [];
      return {
        id: opt.id,
        text: opt.text,
        isCorrect: opt.isCorrect,
        ownerIds: [...opt.ownerIds],
        ownerNicknames: opt.ownerIds.map((id) => nicknameById.get(id) ?? 'Bilinmeyen'),
        voterIds,
        voterNicknames: voterIds.map((id) => nicknameById.get(id) ?? 'Bilinmeyen'),
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + BLUFF_REVEAL_DURATION_MS,
      scores: nextScores,
      statusMessage: null,
      reveal: {
        correctAnswer: currentQuestion.answer,
        options: revealOptions,
        roundPointsByPlayerId,
      },
    };
  };

  const advanceFromReveal = (state: BluffGameState, currentNow: number): BluffGameState => {
    const nextIndex = state.currentQuestionIndex + 1;
    if (nextIndex >= state.questions.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Oyun sona erdi!',
      };
    }

    return {
      ...state,
      phase: 'QUESTION_INTRO',
      currentQuestionIndex: nextIndex,
      clockMs: currentNow,
      phaseEndsAt: currentNow + BLUFF_INTRO_MS,
      liesByPlayerId: {},
      lieOrder: [],
      options: [],
      selectionsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  return {
    id: BLUFF_GAME_ID,
    name: 'Yalan Makinesi',
    description:
      'Az bilinen gerçeklere inandırıcı yalanlar uydur, diğerlerini kandır ve gerçek cevabı bul!',
    minPlayers: 3,
    maxPlayers: 12,
    actionSchema: bluffGameActionSchema,
    settingsSchema: bluffGameSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      settings?: Partial<BluffGameSettings>,
    ): BluffGameState {
      const resolvedSettings = bluffGameSettingsSchema.parse(settings ?? {});
      const pickedQuestions = shuffle(questionBank, nextInt).slice(
        0,
        Math.min(resolvedSettings.questionCount, questionBank.length),
      );
      const initialScores: Record<string, number> = {};
      for (const p of players) {
        initialScores[p.id] = 0;
      }

      const currentNow = now();
      return {
        settings: resolvedSettings,
        phase: 'QUESTION_INTRO',
        questions: pickedQuestions,
        currentQuestionIndex: 0,
        clockMs: currentNow,
        phaseEndsAt: currentNow + BLUFF_INTRO_MS,
        players,
        scores: initialScores,
        disconnectedPlayerIds: [],
        removedPlayerIds: [],
        liesByPlayerId: {},
        lieOrder: [],
        options: [],
        selectionsByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    onTick(state: BluffGameState, dtMs: number): BluffGameState {
      if (state.phaseEndsAt === null) {
        return state;
      }

      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }

      switch (state.phase) {
        case 'QUESTION_INTRO': {
          return {
            ...state,
            phase: 'WRITING',
            clockMs: effectiveNow,
            phaseEndsAt: effectiveNow + state.settings.writingDurationSeconds * 1_000,
            statusMessage: null,
          };
        }

        case 'WRITING': {
          return buildSelectingOrReveal(state, effectiveNow);
        }

        case 'SELECTING': {
          return resolveSelecting(state, effectiveNow);
        }

        case 'REVEAL': {
          return advanceFromReveal(state, effectiveNow);
        }

        case 'GAME_OVER':
          return state;
      }
    },

    handleAction(
      state: BluffGameState,
      playerId: string,
      action: BluffGameAction,
      context?: GameActionContext,
    ): GameActionResult<BluffGameState> {
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'NEXT_QUESTION') {
        if (state.phase !== 'REVEAL') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki soruya yalnızca açıklama ekranında geçilebilir.',
          };
        }

        const expectedHostId = context?.hostPlayerId ?? state.players[0]?.id;
        if (playerId !== expectedHostId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki soruya yalnızca oda kurucusu geçebilir.',
          };
        }

        return {
          ok: true,
          state: advanceFromReveal(state, currentNow),
        };
      }

      const isKnownActive =
        state.players.some((p) => p.id === playerId) &&
        !state.removedPlayerIds.includes(playerId) &&
        !state.disconnectedPlayerIds.includes(playerId);

      if (!isKnownActive) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu aşamada hamle yapamazsın.',
        };
      }

      switch (action.type) {
        case 'SUBMIT_LIE': {
          if (state.phase !== 'WRITING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalan yalnızca yazma aşamasında gönderilebilir.',
            };
          }

          if (Object.prototype.hasOwnProperty.call(state.liesByPlayerId, playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu soru için yalanını zaten gönderdin.',
            };
          }

          const currentQuestion = state.questions[state.currentQuestionIndex]!;
          if (normalizeBluffAnswer(action.text) === normalizeBluffAnswer(currentQuestion.answer)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu cevap zaten doğru olabilir, başka bir yalan dene.',
            };
          }

          const nextLies = {
            ...state.liesByPlayerId,
            [playerId]: action.text,
          };
          const nextOrder = [...state.lieOrder, playerId];

          const nextState: BluffGameState = {
            ...state,
            clockMs: currentNow,
            liesByPlayerId: nextLies,
            lieOrder: nextOrder,
          };

          const activePlayers = getActiveConnectedPlayers(nextState);
          const allSubmitted =
            activePlayers.length > 0 &&
            activePlayers.every((p) => Object.prototype.hasOwnProperty.call(nextLies, p.id));

          if (allSubmitted) {
            return {
              ok: true,
              state: buildSelectingOrReveal(nextState, currentNow),
            };
          }

          return {
            ok: true,
            state: nextState,
          };
        }

        case 'SELECT_ANSWER': {
          if (state.phase !== 'SELECTING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Seçim yalnızca seçim aşamasında yapılabilir.',
            };
          }

          const targetOption = state.options.find((o) => o.id === action.optionId);
          if (!targetOption) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz seçenek.',
            };
          }

          if (targetOption.ownerIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendi yazdığın yalanı seçemezsin.',
            };
          }

          const nextSelections = {
            ...state.selectionsByPlayerId,
            [playerId]: action.optionId,
          };

          const nextState: BluffGameState = {
            ...state,
            clockMs: currentNow,
            selectionsByPlayerId: nextSelections,
          };

          const activePlayers = getActiveConnectedPlayers(nextState);
          const allSelected =
            activePlayers.length > 0 &&
            activePlayers.every((p) => Object.prototype.hasOwnProperty.call(nextSelections, p.id));

          if (allSelected) {
            return {
              ok: true,
              state: resolveSelecting(nextState, currentNow),
            };
          }

          return {
            ok: true,
            state: nextState,
          };
        }
      }
    },

    onPlayerLeave(state: BluffGameState, playerId: string, permanent = false): BluffGameState {
      const currentNow = Math.max(state.clockMs, now());

      let nextState: BluffGameState;
      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }
        nextState = {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
        };
      } else {
        if (state.removedPlayerIds.includes(playerId)) {
          return state;
        }
        nextState = {
          ...state,
          clockMs: currentNow,
          removedPlayerIds: [...state.removedPlayerIds, playerId],
          disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
        };
      }

      const activePlayers = getActiveConnectedPlayers(nextState);
      if (activePlayers.length === 0) {
        return nextState;
      }

      if (
        nextState.phase === 'WRITING' &&
        activePlayers.every((p) =>
          Object.prototype.hasOwnProperty.call(nextState.liesByPlayerId, p.id),
        )
      ) {
        return buildSelectingOrReveal(nextState, currentNow);
      }

      if (
        nextState.phase === 'SELECTING' &&
        activePlayers.every((p) =>
          Object.prototype.hasOwnProperty.call(nextState.selectionsByPlayerId, p.id),
        )
      ) {
        return resolveSelecting(nextState, currentNow);
      }

      return nextState;
    },

    onPlayerReturn(state: BluffGameState, playerId: string): BluffGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        clockMs: Math.max(state.clockMs, now()),
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: BluffGameState): BluffGamePublicState {
      const currentQuestion = state.questions[state.currentQuestionIndex]!;
      const publicPlayers: BluffPublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isConnected:
          !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
        isRemoved: state.removedPlayerIds.includes(p.id),
        score: state.scores[p.id] ?? 0,
      }));

      const activePlayers = getActiveConnectedPlayers(state);
      const activeIds = new Set(activePlayers.map((p) => p.id));

      const submittedCount = Object.keys(state.liesByPlayerId).filter((id) =>
        activeIds.has(id),
      ).length;
      const selectedCount = Object.keys(state.selectionsByPlayerId).filter((id) =>
        activeIds.has(id),
      ).length;

      const showOptions =
        state.phase === 'SELECTING' || state.phase === 'REVEAL' || state.phase === 'GAME_OVER';
      const showReveal = state.phase === 'REVEAL' || state.phase === 'GAME_OVER';

      return {
        phase: state.phase,
        currentQuestionIndex: state.currentQuestionIndex,
        totalQuestions: state.questions.length,
        questionCategory: currentQuestion.category,
        questionText: currentQuestion.text,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        players: publicPlayers,
        submittedCount,
        selectedCount,
        totalActivePlayers: activePlayers.length,
        options: showOptions ? state.options.map((o) => ({ id: o.id, text: o.text })) : [],
        reveal: showReveal ? state.reveal : null,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: BluffGameState, playerId: string): BluffGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }

      const hasSubmittedLie = Object.prototype.hasOwnProperty.call(state.liesByPlayerId, playerId);
      const ownOption = state.options.find((o) => o.ownerIds.includes(playerId));

      return {
        myLie: state.liesByPlayerId[playerId] ?? null,
        hasSubmittedLie,
        ownOptionId: ownOption?.id ?? null,
        mySelectedOptionId: state.selectionsByPlayerId[playerId] ?? null,
      };
    },

    isFinished(state: BluffGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: BluffGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const bluffGame = createBluffGame();
