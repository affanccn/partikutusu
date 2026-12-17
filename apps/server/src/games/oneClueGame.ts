import {
  ERROR_CODES,
  ONE_CLUE_GAME_ID,
  ONE_CLUE_MAX_PLAYERS,
  ONE_CLUE_MIN_PLAYERS,
  ONE_CLUE_MIN_PLAYERS_TO_CONTINUE,
  ONE_CLUE_REVEAL_DURATION_MS,
  ONE_CLUE_WORDS,
  normalizeCompactTurkishText,
  oneClueGameActionSchema,
  oneClueSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type OneClueGameAction,
  type OneClueGamePhase,
  type OneClueGamePrivateState,
  type OneClueGamePublicState,
  type OneClueRevealClueItem,
  type OneClueRoundReveal,
  type OneClueSettings,
  type OneClueSurvivingClue,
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

export interface OneClueGameDeps extends PartyPackDeps {
  words?: readonly string[];
}

export interface OneClueProcessedClue {
  id: string;
  playerId: string;
  clue: string;
  eliminated: boolean;
}

export interface OneClueGameState {
  settings: OneClueSettings;
  phase: OneClueGamePhase;
  roundIndex: number;
  guesserOrder: string[];
  words: string[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  cluesByPlayerId: Record<string, string>;
  processedClues: OneClueProcessedClue[];
  survivingClues: OneClueSurvivingClue[];
  eliminatedClueCount: number;
  reveal: OneClueRoundReveal | null;
  statusMessage: string | null;
}

export function createOneClueGame(
  deps: OneClueGameDeps = {},
): GameModule<
  OneClueGameState,
  OneClueGamePublicState,
  OneClueGamePrivateState,
  OneClueGameAction,
  OneClueSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const wordPool = deps.words && deps.words.length > 0 ? deps.words : ONE_CLUE_WORDS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getGuesserId = (state: OneClueGameState): string =>
    state.guesserOrder[state.roundIndex] ?? state.guesserOrder[0] ?? '';

  const startGuessingPhase = (state: OneClueGameState, currentNow: number): OneClueGameState => {
    const guesserId = getGuesserId(state);
    const clueGivers = state.players.filter(
      (p) => p.id !== guesserId && !state.removedPlayerIds.includes(p.id),
    );

    const normCounts = new Map<string, number>();
    for (const p of clueGivers) {
      const rawClue = state.cluesByPlayerId[p.id];
      if (!rawClue) continue;
      const norm = normalizeCompactTurkishText(rawClue);
      normCounts.set(norm, (normCounts.get(norm) ?? 0) + 1);
    }

    const processedClues: OneClueProcessedClue[] = [];
    for (const p of clueGivers) {
      const rawClue = state.cluesByPlayerId[p.id];
      if (!rawClue) continue;
      const norm = normalizeCompactTurkishText(rawClue);
      const eliminated = (normCounts.get(norm) ?? 0) >= 2;
      processedClues.push({
        id: makeOpaqueId('clue', nextInt),
        playerId: p.id,
        clue: rawClue,
        eliminated,
      });
    }

    const surviving = shuffleWith(
      processedClues.filter((c) => !c.eliminated),
      nextInt,
    ).map((c) => ({ id: c.id, clue: c.clue }));
    const eliminatedClueCount = processedClues.filter((c) => c.eliminated).length;

    return {
      ...state,
      phase: 'GUESSING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.guessDurationSeconds * 1_000,
      processedClues,
      survivingClues: surviving,
      eliminatedClueCount,
      statusMessage:
        processedClues.length === 0
          ? 'Hiç ipucu yazılmadı! Tahminci şansını deniyor.'
          : eliminatedClueCount > 0
            ? `${eliminatedClueCount} aynı ipucu silindi! Tahminci tahminini yazıyor.`
            : 'Tüm ipuçları hayatta kaldı! Tahminci düşünüyor.',
    };
  };

  const finalizeRoundReveal = (
    state: OneClueGameState,
    currentNow: number,
    guessText: string | null,
    isCorrect: boolean,
  ): OneClueGameState => {
    const guesserId = getGuesserId(state);
    const secretWord = state.words[state.roundIndex]!;
    const nextScores = { ...state.scores };
    const roundPointsByPlayerId: Record<string, number> = {};

    if (isCorrect) {
      nextScores[guesserId] = (nextScores[guesserId] ?? 0) + 1;
      roundPointsByPlayerId[guesserId] = 1;
      for (const c of state.processedClues) {
        if (!c.eliminated && !state.removedPlayerIds.includes(c.playerId)) {
          nextScores[c.playerId] = (nextScores[c.playerId] ?? 0) + 1;
          roundPointsByPlayerId[c.playerId] = 1;
        }
      }
    }

    const fallbackClues: OneClueProcessedClue[] =
      state.processedClues.length > 0
        ? state.processedClues
        : state.players
            .filter(
              (p) =>
                p.id !== guesserId &&
                !state.removedPlayerIds.includes(p.id) &&
                Boolean(state.cluesByPlayerId[p.id]),
            )
            .map((p) => ({
              id: makeOpaqueId('clue', nextInt),
              playerId: p.id,
              clue: state.cluesByPlayerId[p.id]!,
              eliminated: false,
            }));

    const clueByPlayer = new Map(fallbackClues.map((c) => [c.playerId, c]));
    const allClues: OneClueRevealClueItem[] = state.players
      .filter((p) => p.id !== guesserId && !state.removedPlayerIds.includes(p.id))
      .map((p) => {
        const entry = clueByPlayer.get(p.id);
        return {
          playerId: p.id,
          nickname: p.nickname,
          clue: entry ? entry.clue : null,
          eliminated: entry ? entry.eliminated : false,
        };
      });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + ONE_CLUE_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        secretWord,
        guess: guessText,
        isCorrect,
        allClues,
        roundPointsByPlayerId,
      },
      statusMessage: isCorrect
        ? `Doğru tahmin! "${secretWord}" bilindi.`
        : `Kelime "${secretWord}" idi!`,
    };
  };

  const advanceRoundOrFinish = (state: OneClueGameState, currentNow: number): OneClueGameState => {
    let nextRound = state.roundIndex + 1;
    while (
      nextRound < state.guesserOrder.length &&
      state.removedPlayerIds.includes(state.guesserOrder[nextRound]!)
    ) {
      nextRound += 1;
    }

    if (nextRound >= state.guesserOrder.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Herkes tahminci oldu! İşte Tek İpucu skor tablosu.',
      };
    }

    return {
      ...state,
      phase: 'WRITING_CLUES',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.clueDurationSeconds * 1_000,
      cluesByPlayerId: {},
      processedClues: [],
      survivingClues: [],
      eliminatedClueCount: 0,
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishWritingEarly = (
    state: OneClueGameState,
    currentNow: number,
  ): OneClueGameState => {
    if (state.phase !== 'WRITING_CLUES') {
      return state;
    }
    const guesserId = getGuesserId(state);
    const activeClueGivers = getConnectedActivePlayers(state).filter((p) => p.id !== guesserId);
    if (activeClueGivers.length === 0) {
      return state;
    }
    if (!activeClueGivers.every((p) => state.cluesByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return startGuessingPhase(state, currentNow);
  };

  return {
    id: ONE_CLUE_GAME_ID,
    name: 'Tek İpucu',
    description:
      'Tahminciye tek kelimelik ipucu yaz; aynı ipuçları silinir! Kalan ipuçlarıyla kelimeyi bilirse herkes +1.',
    minPlayers: ONE_CLUE_MIN_PLAYERS,
    maxPlayers: ONE_CLUE_MAX_PLAYERS,
    minPlayersToContinue: ONE_CLUE_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: oneClueGameActionSchema,
    settingsSchema: oneClueSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<OneClueSettings>,
    ): OneClueGameState {
      const settings = oneClueSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const baseOrder = shuffleWith(
        players.map((p) => p.id),
        nextInt,
      );
      const guesserOrder: string[] = [];
      for (let i = 0; i < settings.roundsPerPlayer; i += 1) {
        guesserOrder.push(...baseOrder);
      }
      const words = pickUniqueItems(wordPool, guesserOrder.length, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'WRITING_CLUES',
        roundIndex: 0,
        guesserOrder,
        words,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.clueDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        cluesByPlayerId: {},
        processedClues: [],
        survivingClues: [],
        eliminatedClueCount: 0,
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: OneClueGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<OneClueGameState> {
      const parsed = oneClueGameActionSchema.safeParse(rawAction);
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
      const guesserId = getGuesserId(state);

      if (action.type === 'SUBMIT_CLUE') {
        if (state.phase !== 'WRITING_CLUES') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İpucu yalnızca ipucu yazma aşamasında gönderilebilir.',
          };
        }
        if (playerId === guesserId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Tahminci ipucu yazamaz.',
          };
        }
        const secretWord = state.words[state.roundIndex]!;
        if (normalizeCompactTurkishText(action.clue) === normalizeCompactTurkishText(secretWord)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İpucu gizli kelimenin kendisi olamaz.',
          };
        }

        const nextState: OneClueGameState = {
          ...state,
          clockMs: currentNow,
          cluesByPlayerId: {
            ...state.cluesByPlayerId,
            [playerId]: action.clue,
          },
        };
        return { ok: true, state: maybeFinishWritingEarly(nextState, currentNow) };
      }

      if (action.type === 'SUBMIT_GUESS' || action.type === 'PASS_GUESS') {
        if (state.phase !== 'GUESSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Tahmin yalnızca tahmin aşamasında yapılabilir.',
          };
        }
        if (playerId !== guesserId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Yalnızca bu turun tahmincisi tahmin gönderebilir.',
          };
        }

        if (action.type === 'PASS_GUESS') {
          return { ok: true, state: finalizeRoundReveal(state, currentNow, null, false) };
        }

        const secretWord = state.words[state.roundIndex]!;
        const isCorrect =
          normalizeCompactTurkishText(action.text) === normalizeCompactTurkishText(secretWord);
        return { ok: true, state: finalizeRoundReveal(state, currentNow, action.text, isCorrect) };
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

    onTick(state: OneClueGameState, dtMs: number): OneClueGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'WRITING_CLUES') {
        return startGuessingPhase(state, nextNow);
      }
      if (state.phase === 'GUESSING') {
        return finalizeRoundReveal(state, nextNow, null, false);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: OneClueGameState, playerId: string, permanent = false): OneClueGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: OneClueGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      const guesserId = getGuesserId(updated);
      if (
        permanent &&
        playerId === guesserId &&
        (updated.phase === 'WRITING_CLUES' || updated.phase === 'GUESSING')
      ) {
        return finalizeRoundReveal(updated, currentNow, null, false);
      }
      return maybeFinishWritingEarly(updated, currentNow);
    },

    onPlayerReturn(state: OneClueGameState, playerId: string): OneClueGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: OneClueGameState): OneClueGamePublicState {
      const guesserId = getGuesserId(state);
      const activeClueGivers = getConnectedActivePlayers(state).filter((p) => p.id !== guesserId);
      const submittedClueCount = activeClueGivers.filter(
        (p) => state.cluesByPlayerId[p.id] !== undefined,
      ).length;

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.guesserOrder.length,
        guesserId,
        guesserNickname: getNickname(state.players, guesserId),
        submittedClueCount,
        totalClueGivers: activeClueGivers.length,
        survivingClues: state.phase === 'GUESSING' ? state.survivingClues : [],
        eliminatedClueCount: state.eliminatedClueCount,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: OneClueGameState, playerId: string): OneClueGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const isGuesser = playerId === getGuesserId(state);
      const myClue = state.cluesByPlayerId[playerId] ?? null;

      return {
        isGuesser,
        secretWord: isGuesser ? null : (state.words[state.roundIndex] ?? null),
        myClue,
        hasSubmittedClue: myClue !== null,
      };
    },

    isFinished(state: OneClueGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: OneClueGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const oneClueGame = createOneClueGame();
