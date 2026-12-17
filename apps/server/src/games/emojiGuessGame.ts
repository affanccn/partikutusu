import {
  EMOJI_GUESS_GAME_ID,
  EMOJI_GUESS_HINT_DELAY_MS,
  EMOJI_GUESS_MAX_PLAYERS,
  EMOJI_GUESS_MIN_PLAYERS,
  EMOJI_GUESS_MIN_PLAYERS_TO_CONTINUE,
  EMOJI_GUESS_REVEAL_DURATION_MS,
  EMOJI_PUZZLES,
  ERROR_CODES,
  buildEmojiPattern,
  emojiGuessGameActionSchema,
  emojiGuessSettingsSchema,
  normalizeCompactTurkishText,
  type EmojiGuessGameAction,
  type EmojiGuessGamePhase,
  type EmojiGuessGamePrivateState,
  type EmojiGuessGamePublicState,
  type EmojiGuessRoundReveal,
  type EmojiGuessSettings,
  type EmojiGuessSolverInfo,
  type EmojiPuzzle,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';
import { computeRankPoints } from './spoonerismGame';

export interface EmojiGuessGameDeps extends PartyPackDeps {
  puzzles?: readonly EmojiPuzzle[];
}

export interface EmojiGuessGameState {
  settings: EmojiGuessSettings;
  phase: EmojiGuessGamePhase;
  roundIndex: number;
  puzzles: EmojiPuzzle[];
  roundStartedAt: number;
  clockMs: number;
  phaseEndsAt: number | null;
  hintRevealed: boolean;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  solversOrder: string[];
  roundPointsByPlayerId: Record<string, number>;
  wrongAttemptsByPlayerId: Record<string, number>;
  reveal: EmojiGuessRoundReveal | null;
  statusMessage: string | null;
}

export function isEmojiGuessMatch(guess: string, puzzle: EmojiPuzzle): boolean {
  const normGuess = normalizeCompactTurkishText(guess);
  if (!normGuess) {
    return false;
  }
  const candidates = [puzzle.answer, ...(puzzle.acceptedAnswers ?? [])];
  return candidates.some((c) => normalizeCompactTurkishText(c) === normGuess);
}

export function createEmojiGuessGame(
  deps: EmojiGuessGameDeps = {},
): GameModule<
  EmojiGuessGameState,
  EmojiGuessGamePublicState,
  EmojiGuessGamePrivateState,
  EmojiGuessGameAction,
  EmojiGuessSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.puzzles && deps.puzzles.length > 0 ? deps.puzzles : EMOJI_PUZZLES;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeGuessingRound = (
    state: EmojiGuessGameState,
    currentNow: number,
  ): EmojiGuessGameState => {
    const puzzle = state.puzzles[state.roundIndex]!;
    const solvers: EmojiGuessSolverInfo[] = state.solversOrder.map((pid, idx) => ({
      playerId: pid,
      nickname: getNickname(state.players, pid),
      rank: idx + 1,
      pointsAwarded: state.roundPointsByPlayerId[pid] ?? computeRankPoints(idx + 1),
    }));

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + EMOJI_GUESS_REVEAL_DURATION_MS,
      reveal: {
        answer: puzzle.answer,
        solvers,
      },
      statusMessage: `Cevap: ${puzzle.answer}`,
    };
  };

  const advanceRoundOrFinish = (
    state: EmojiGuessGameState,
    currentNow: number,
  ): EmojiGuessGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.puzzles.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Emojice bitti! İşte final puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'GUESSING',
      roundIndex: nextRound,
      roundStartedAt: currentNow,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.guessDurationSeconds * 1_000,
      hintRevealed: false,
      solversOrder: [],
      roundPointsByPlayerId: {},
      wrongAttemptsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishGuessingEarly = (
    state: EmojiGuessGameState,
    currentNow: number,
  ): EmojiGuessGameState => {
    if (state.phase !== 'GUESSING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.solversOrder.includes(p.id))) {
      return state;
    }
    return finalizeGuessingRound(state, currentNow);
  };

  return {
    id: EMOJI_GUESS_GAME_ID,
    name: 'Emojice',
    description:
      'Emojilerle anlatılan film, dizi, şarkı, yemek, şehir ve atasözlerini bil! 15. sn ilk harfler açılır. 5-4-3-2-1 puan.',
    minPlayers: EMOJI_GUESS_MIN_PLAYERS,
    maxPlayers: EMOJI_GUESS_MAX_PLAYERS,
    minPlayersToContinue: EMOJI_GUESS_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: emojiGuessGameActionSchema,
    settingsSchema: emojiGuessSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<EmojiGuessSettings>,
    ): EmojiGuessGameState {
      const settings = emojiGuessSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const categoryFiltered =
        settings.category === 'all'
          ? pool
          : pool.filter((puzzle) => puzzle.category === settings.category);
      const sourcePool = categoryFiltered.length > 0 ? categoryFiltered : pool;
      const puzzles = pickUniqueItems(sourcePool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'GUESSING',
        roundIndex: 0,
        puzzles,
        roundStartedAt: currentNow,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.guessDurationSeconds * 1_000,
        hintRevealed: false,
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
      state: EmojiGuessGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<EmojiGuessGameState> {
      const parsed = emojiGuessGameActionSchema.safeParse(rawAction);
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
        if (state.phase !== 'GUESSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Tahmin yalnızca tahmin aşamasında gönderilebilir.',
          };
        }
        if (state.solversOrder.includes(playerId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turu zaten doğru bildin.',
          };
        }

        const puzzle = state.puzzles[state.roundIndex]!;
        if (!isEmojiGuessMatch(action.text, puzzle)) {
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
        const nextState: EmojiGuessGameState = {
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
        return { ok: true, state: maybeFinishGuessingEarly(nextState, currentNow) };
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

    onTick(state: EmojiGuessGameState, dtMs: number): EmojiGuessGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());

      if (state.phase === 'GUESSING') {
        if (nextNow >= state.phaseEndsAt) {
          return finalizeGuessingRound(state, nextNow);
        }
        if (!state.hintRevealed && nextNow >= state.roundStartedAt + EMOJI_GUESS_HINT_DELAY_MS) {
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
      state: EmojiGuessGameState,
      playerId: string,
      permanent = false,
    ): EmojiGuessGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: EmojiGuessGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishGuessingEarly(updated, currentNow);
    },

    onPlayerReturn(state: EmojiGuessGameState, playerId: string): EmojiGuessGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: EmojiGuessGameState): EmojiGuessGamePublicState {
      const puzzle = state.puzzles[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.puzzles.length,
        category: puzzle.category,
        emojis: puzzle.emojis,
        pattern: buildEmojiPattern(puzzle.answer, state.hintRevealed),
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
      state: EmojiGuessGameState,
      playerId: string,
    ): EmojiGuessGamePrivateState | null {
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

    isFinished(state: EmojiGuessGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: EmojiGuessGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const emojiGuessGame = createEmojiGuessGame();
