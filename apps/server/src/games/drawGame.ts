import crypto from 'node:crypto';
import {
  DEFAULT_DRAW_GAME_SETTINGS,
  DRAW_DISCONNECT_GRACE_MS,
  DRAW_GAME_ID,
  DRAW_MAX_GUESS_FEED,
  DRAW_MAX_POINTS_PER_TURN,
  DRAW_TURN_RESULT_MS,
  DRAW_WORDS,
  DRAW_WORD_PICK_MS,
  ERROR_CODES,
  drawGameActionSchema,
  drawStreamEventSchema,
  drawGameSettingsSchema,
  normalizeCompactTurkishText,
  type DrawCanvasSnapshot,
  type DrawCorrectGuesserInfo,
  type DrawGameAction,
  type DrawGamePhase,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type DrawGameSettings,
  type DrawGuessEntry,
  type DrawPublicPlayer,
  type DrawStreamEvent,
  type DrawStroke,
  type DrawTurnResult,
  type DrawWordEntry,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type GameStreamResult,
  buildStandingsFromScores,
} from '@parti/shared';

export interface DrawGameDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  now?: () => number;
  words?: readonly DrawWordEntry[];
}

export interface DrawGameState {
  settings: DrawGameSettings;
  phase: DrawGamePhase;
  turnId: number;
  currentRound: number;
  totalRounds: number;
  drawerIndexInRound: number;
  currentDrawerId: string | null;
  clockMs: number;
  phaseEndsAt: number | null;
  drawingStartedAt: number | null;
  hintThresholds: number[];
  nextHintIndex: number;
  drawerDisconnectDeadlineAt: number | null;
  players: GamePlayerInfo[];
  scores: Record<string, number>;
  disconnectedPlayerIds: string[];
  removedPlayerIds: string[];
  usedWords: string[];
  wordChoices: DrawWordEntry[];
  currentWord: DrawWordEntry | null;
  revealedLetterIndices: number[];
  correctGuessers: DrawCorrectGuesserInfo[];
  turnPointsByPlayerId: Record<string, number>;
  guesses: DrawGuessEntry[];
  guessSequence: number;
  closeGuessByPlayerId: Record<string, string | null>;
  strokes: DrawStroke[];
  activeStrokeId: string | null;
  totalPointCount: number;
  cumulativePointCount: number;
  turnResult: DrawTurnResult | null;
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

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 1) {
    return 2;
  }
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  const curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    for (let j = 0; j <= n; j += 1) {
      prev[j] = curr[j]!;
    }
  }
  return prev[n]!;
}

function buildWordMask(word: string, revealedIndices: readonly number[]): string {
  const revealedSet = new Set(revealedIndices);
  const chars = Array.from(word);
  const segments: string[] = [];
  let currentWordChars: string[] = [];

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]!;
    if (ch === ' ') {
      if (currentWordChars.length > 0) {
        segments.push(currentWordChars.join(' '));
        currentWordChars = [];
      }
    } else {
      currentWordChars.push(revealedSet.has(i) ? ch : '_');
    }
  }
  if (currentWordChars.length > 0) {
    segments.push(currentWordChars.join(' '));
  }
  return segments.join('   ');
}

function getOrderBonus(zeroBasedIndex: number): number {
  if (zeroBasedIndex === 0) return 50;
  if (zeroBasedIndex === 1) return 30;
  if (zeroBasedIndex === 2) return 15;
  return 0;
}

export function createDrawGame(
  deps: DrawGameDeps = {},
): GameModule<
  DrawGameState,
  DrawGamePublicState,
  DrawGamePrivateState,
  DrawGameAction,
  DrawGameSettings,
  DrawStreamEvent
> {
  const nextInt = deps.nextInt ?? defaultNextInt;
  const now = deps.now ?? (() => Date.now());
  const wordBank = deps.words ?? DRAW_WORDS;

  const getActiveGuessers = (state: DrawGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) =>
        p.id !== state.currentDrawerId &&
        !state.removedPlayerIds.includes(p.id) &&
        !state.disconnectedPlayerIds.includes(p.id),
    );

  const pickThreeWordChoices = (usedWords: string[]): DrawWordEntry[] => {
    let available = wordBank.filter((w) => !usedWords.includes(w.word));
    if (available.length < 3) {
      available = [...wordBank];
    }
    return shuffle(available, nextInt).slice(0, Math.min(3, available.length));
  };

  const setupTurn = (
    players: GamePlayerInfo[],
    settings: DrawGameSettings,
    scores: Record<string, number>,
    turnId: number,
    round: number,
    drawerIndexInRound: number,
    usedWords: string[],
    disconnectedPlayerIds: string[],
    removedPlayerIds: string[],
    currentNow: number,
  ): DrawGameState => {
    const drawer = players[drawerIndexInRound]!;
    const choices = pickThreeWordChoices(usedWords);
    const isDrawerDisconnected = disconnectedPlayerIds.includes(drawer.id);

    return {
      settings,
      phase: 'WORD_PICK',
      turnId,
      currentRound: round,
      totalRounds: settings.roundCount,
      drawerIndexInRound,
      currentDrawerId: drawer.id,
      clockMs: currentNow,
      phaseEndsAt: currentNow + DRAW_WORD_PICK_MS,
      drawingStartedAt: null,
      hintThresholds: [],
      nextHintIndex: 0,
      drawerDisconnectDeadlineAt: isDrawerDisconnected
        ? currentNow + DRAW_DISCONNECT_GRACE_MS
        : null,
      players,
      scores,
      disconnectedPlayerIds,
      removedPlayerIds,
      usedWords,
      wordChoices: choices,
      currentWord: null,
      revealedLetterIndices: [],
      correctGuessers: [],
      turnPointsByPlayerId: {},
      guesses: [],
      guessSequence: 0,
      closeGuessByPlayerId: {},
      strokes: [],
      activeStrokeId: null,
      totalPointCount: 0,
      cumulativePointCount: 0,
      turnResult: null,
      statusMessage: null,
    };
  };

  const startDrawingPhase = (
    state: DrawGameState,
    chosen: DrawWordEntry,
    currentNow: number,
  ): DrawGameState => {
    const durationMs = state.settings.drawDurationSeconds * 1_000;
    const nextUsed = state.usedWords.includes(chosen.word)
      ? state.usedWords
      : [...state.usedWords, chosen.word];

    return {
      ...state,
      phase: 'DRAWING',
      clockMs: currentNow,
      drawingStartedAt: currentNow,
      phaseEndsAt: currentNow + durationMs,
      hintThresholds: [currentNow + durationMs / 3, currentNow + (2 * durationMs) / 3],
      nextHintIndex: 0,
      wordChoices: [],
      currentWord: chosen,
      usedWords: nextUsed,
      revealedLetterIndices: [],
      correctGuessers: [],
      turnPointsByPlayerId: {},
      guesses: [],
      closeGuessByPlayerId: {},
      strokes: [],
      activeStrokeId: null,
      totalPointCount: 0,
      cumulativePointCount: 0,
      statusMessage: null,
    };
  };

  const revealHintsUpTo = (state: DrawGameState, effectiveNow: number): DrawGameState => {
    if (state.phase !== 'DRAWING' || !state.currentWord) {
      return state;
    }

    let nextHintIdx = state.nextHintIndex;
    const newlyRevealed = [...state.revealedLetterIndices];
    const chars = Array.from(state.currentWord.word);

    while (
      nextHintIdx < state.hintThresholds.length &&
      effectiveNow >= state.hintThresholds[nextHintIdx]!
    ) {
      const candidates: number[] = [];
      for (let i = 0; i < chars.length; i += 1) {
        if (chars[i] !== ' ' && !newlyRevealed.includes(i)) {
          candidates.push(i);
        }
      }
      if (candidates.length > 1) {
        const picked = candidates[nextInt(0, candidates.length - 1)]!;
        newlyRevealed.push(picked);
      }
      nextHintIdx += 1;
    }

    if (nextHintIdx === state.nextHintIndex) {
      return state;
    }

    return {
      ...state,
      clockMs: effectiveNow,
      nextHintIndex: nextHintIdx,
      revealedLetterIndices: newlyRevealed,
    };
  };

  const finishTurn = (
    state: DrawGameState,
    currentNow: number,
    reason: string,
    awardDrawer: boolean,
  ): DrawGameState => {
    const wordText = state.currentWord?.word ?? state.wordChoices[0]?.word ?? '';
    const drawerId = state.currentDrawerId ?? '';
    const drawerNickname = state.players.find((p) => p.id === drawerId)?.nickname ?? 'Çizen';

    const nextScores = { ...state.scores };
    const finalTurnPoints = { ...state.turnPointsByPlayerId };

    if (awardDrawer && drawerId && !state.removedPlayerIds.includes(drawerId)) {
      const drawerPoints = state.correctGuessers.length * 40;
      if (drawerPoints > 0) {
        finalTurnPoints[drawerId] = (finalTurnPoints[drawerId] ?? 0) + drawerPoints;
        nextScores[drawerId] = (nextScores[drawerId] ?? 0) + drawerPoints;
      }
    }

    return {
      ...state,
      phase: 'TURN_RESULT',
      clockMs: currentNow,
      phaseEndsAt: currentNow + DRAW_TURN_RESULT_MS,
      drawerDisconnectDeadlineAt: null,
      activeStrokeId: null,
      scores: nextScores,
      turnPointsByPlayerId: finalTurnPoints,
      statusMessage: reason,
      turnResult: {
        word: wordText,
        drawerId,
        drawerNickname,
        reason,
        correctGuessers: [...state.correctGuessers],
        turnPointsByPlayerId: finalTurnPoints,
      },
    };
  };

  const advanceToNextTurn = (state: DrawGameState, currentNow: number): DrawGameState => {
    let round = state.currentRound;
    let idx = state.drawerIndexInRound + 1;

    while (round <= state.totalRounds) {
      while (idx < state.players.length) {
        const candidate = state.players[idx]!;
        if (!state.removedPlayerIds.includes(candidate.id)) {
          return setupTurn(
            state.players,
            state.settings,
            state.scores,
            state.turnId + 1,
            round,
            idx,
            state.usedWords,
            state.disconnectedPlayerIds,
            state.removedPlayerIds,
            currentNow,
          );
        }
        idx += 1;
      }
      round += 1;
      idx = 0;
    }

    return {
      ...state,
      phase: 'GAME_OVER',
      clockMs: currentNow,
      phaseEndsAt: null,
      drawerDisconnectDeadlineAt: null,
      statusMessage: 'Oyun sona erdi!',
    };
  };

  const appendGuessEntry = (guesses: DrawGuessEntry[], entry: DrawGuessEntry): DrawGuessEntry[] => {
    const next = [...guesses, entry];
    if (next.length > DRAW_MAX_GUESS_FEED) {
      return next.slice(next.length - DRAW_MAX_GUESS_FEED);
    }
    return next;
  };

  return {
    id: DRAW_GAME_ID,
    name: 'Çiz & Tahmin Et',
    description: 'Sırayla çiz, ipuçlarını takip et ve kelimeyi en hızlı şekilde tahmin et!',
    minPlayers: 2,
    maxPlayers: 12,
    actionSchema: drawGameActionSchema,
    settingsSchema: drawGameSettingsSchema,
    streamSchema: drawStreamEventSchema,

    validateSettings(_players: GamePlayerInfo[], _settings: DrawGameSettings): string | null {
      if (wordBank.length < 3) {
        return 'Kelime bankasında en az 3 kelime bulunmalıdır.';
      }
      return null;
    },

    createInitialState(players: GamePlayerInfo[], settings?: DrawGameSettings): DrawGameState {
      const resolvedSettings = settings ?? DEFAULT_DRAW_GAME_SETTINGS;
      const initialScores: Record<string, number> = {};
      for (const p of players) {
        initialScores[p.id] = 0;
      }

      return setupTurn(players, resolvedSettings, initialScores, 1, 1, 0, [], [], [], now());
    },

    onTick(state: DrawGameState, dtMs: number): DrawGameState {
      if (
        state.phase === 'GAME_OVER' ||
        (state.phaseEndsAt === null && state.drawerDisconnectDeadlineAt === null)
      ) {
        return state;
      }

      const effectiveNow = Math.max(now(), state.clockMs + dtMs);

      if (
        (state.phase === 'WORD_PICK' || state.phase === 'DRAWING') &&
        state.drawerDisconnectDeadlineAt !== null &&
        effectiveNow >= state.drawerDisconnectDeadlineAt
      ) {
        return finishTurn(
          state,
          effectiveNow,
          'Çizen oyuncu 15 saniye içinde dönmediği için tur sona erdi.',
          false,
        );
      }

      if (state.phase === 'WORD_PICK' && state.phaseEndsAt !== null) {
        if (effectiveNow < state.phaseEndsAt) {
          return state;
        }
        if (state.drawerDisconnectDeadlineAt !== null) {
          return finishTurn(
            state,
            effectiveNow,
            'Çizen oyuncu bağlantısı kesik olduğu için tur atlandı.',
            false,
          );
        }
        const autoChoice = state.wordChoices[0]!;
        return startDrawingPhase(state, autoChoice, effectiveNow);
      }

      if (state.phase === 'DRAWING' && state.phaseEndsAt !== null) {
        if (effectiveNow >= state.phaseEndsAt) {
          return finishTurn(state, effectiveNow, 'Süre doldu!', true);
        }
        return revealHintsUpTo(state, effectiveNow);
      }

      if (state.phase === 'TURN_RESULT' && state.phaseEndsAt !== null) {
        if (effectiveNow < state.phaseEndsAt) {
          return state;
        }
        return advanceToNextTurn(state, effectiveNow);
      }

      return state;
    },

    handleAction(
      state: DrawGameState,
      playerId: string,
      action: DrawGameAction,
    ): GameActionResult<DrawGameState> {
      const currentNow = Math.max(state.clockMs, now());

      const isActive =
        state.players.some((p) => p.id === playerId) &&
        !state.removedPlayerIds.includes(playerId) &&
        !state.disconnectedPlayerIds.includes(playerId);

      if (!isActive) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu aşamada hamle yapamazsın.',
        };
      }

      switch (action.type) {
        case 'PICK_WORD': {
          if (state.phase !== 'WORD_PICK') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kelime yalnızca seçim aşamasında seçilebilir.',
            };
          }

          if (state.currentDrawerId !== playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kelimeyi yalnızca bu turun çizeni seçebilir.',
            };
          }

          const matched = state.wordChoices.find((w) => w.word === action.word);
          if (!matched) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca sunulan 3 kelimeden birini seçebilirsin.',
            };
          }

          return {
            ok: true,
            state: startDrawingPhase(state, matched, currentNow),
          };
        }

        case 'SUBMIT_GUESS': {
          if (state.phase !== 'DRAWING' || !state.currentWord) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Tahmin yalnızca çizim aşamasında gönderilebilir.',
            };
          }

          if (state.currentDrawerId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Çizen oyuncu tahmin yazamaz.',
            };
          }

          if (state.correctGuessers.some((g) => g.playerId === playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kelimeyi zaten doğru bildin.',
            };
          }

          const nickname = state.players.find((p) => p.id === playerId)?.nickname ?? 'Oyuncu';
          const compactGuess = normalizeCompactTurkishText(action.text);
          const compactTarget = normalizeCompactTurkishText(state.currentWord.word);
          const nextSeq = state.guessSequence + 1;

          if (compactGuess === compactTarget) {
            const totalDurationMs = state.settings.drawDurationSeconds * 1_000;
            const remainingMs =
              state.phaseEndsAt !== null ? Math.max(0, state.phaseEndsAt - currentNow) : 0;
            const ratio = totalDurationMs > 0 ? Math.min(1, remainingMs / totalDurationMs) : 0;
            const orderIdx = state.correctGuessers.length;
            const points = Math.round(100 * ratio) + getOrderBonus(orderIdx);

            const guesserInfo: DrawCorrectGuesserInfo = {
              playerId,
              nickname,
              order: orderIdx + 1,
              points,
            };

            const nextCorrectGuessers = [...state.correctGuessers, guesserInfo];
            const nextScores = {
              ...state.scores,
              [playerId]: (state.scores[playerId] ?? 0) + points,
            };
            const nextTurnPoints = {
              ...state.turnPointsByPlayerId,
              [playerId]: (state.turnPointsByPlayerId[playerId] ?? 0) + points,
            };

            const nextGuesses = appendGuessEntry(state.guesses, {
              id: `g_${nextSeq}`,
              playerId,
              nickname,
              kind: 'correct',
              text: '',
            });

            const nextState: DrawGameState = {
              ...state,
              clockMs: currentNow,
              correctGuessers: nextCorrectGuessers,
              scores: nextScores,
              turnPointsByPlayerId: nextTurnPoints,
              guesses: nextGuesses,
              guessSequence: nextSeq,
              closeGuessByPlayerId: {
                ...state.closeGuessByPlayerId,
                [playerId]: null,
              },
            };

            const activeGuessers = getActiveGuessers(nextState);
            const allGuessed =
              activeGuessers.length > 0 &&
              activeGuessers.every((p) => nextCorrectGuessers.some((cg) => cg.playerId === p.id));

            if (allGuessed) {
              return {
                ok: true,
                state: finishTurn(nextState, currentNow, 'Herkes kelimeyi bildi!', true),
              };
            }

            return {
              ok: true,
              state: nextState,
            };
          }

          const isClose =
            compactTarget.length >= 3 && levenshtein(compactGuess, compactTarget) === 1;

          const nextGuesses = appendGuessEntry(state.guesses, {
            id: `g_${nextSeq}`,
            playerId,
            nickname,
            kind: 'guess',
            text: action.text,
          });

          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              guesses: nextGuesses,
              guessSequence: nextSeq,
              closeGuessByPlayerId: {
                ...state.closeGuessByPlayerId,
                [playerId]: isClose ? 'Yaklaştın!' : null,
              },
            },
          };
        }
      }
    },

    // Kontrollü yerinde mutasyon: 80-100ms aralıklı çizgi akışında tüm strokes dizisini her pakette
    // kopyalamamak için state.strokes ve activeStroke.points yerinde güncellenir; getStreamSnapshot
    // yalnızca reconnect anında derin kopya üretir.
    handleStream(
      state: DrawGameState,
      playerId: string,
      stream: DrawStreamEvent,
    ): GameStreamResult<DrawGameState> {
      if (
        state.phase !== 'DRAWING' ||
        state.currentDrawerId !== playerId ||
        stream.turnId !== state.turnId
      ) {
        return { ok: false };
      }

      switch (stream.type) {
        case 'STROKE_START': {
          if (
            state.totalPointCount + stream.points.length > DRAW_MAX_POINTS_PER_TURN ||
            state.cumulativePointCount + stream.points.length > DRAW_MAX_POINTS_PER_TURN * 3
          ) {
            return { ok: false };
          }
          const newStroke: DrawStroke = {
            id: stream.strokeId,
            tool: stream.tool,
            color: stream.color,
            size: stream.size,
            points: stream.points.map((pt) => ({ x: pt.x, y: pt.y })),
          };
          state.strokes.push(newStroke);
          state.activeStrokeId = stream.strokeId;
          state.totalPointCount += stream.points.length;
          state.cumulativePointCount += stream.points.length;
          return { ok: true, state, broadcast: stream };
        }

        case 'STROKE_APPEND': {
          if (state.activeStrokeId !== stream.strokeId) {
            return { ok: false };
          }
          const lastStroke = state.strokes[state.strokes.length - 1];
          if (!lastStroke || lastStroke.id !== stream.strokeId) {
            return { ok: false };
          }
          if (
            state.totalPointCount + stream.points.length > DRAW_MAX_POINTS_PER_TURN ||
            state.cumulativePointCount + stream.points.length > DRAW_MAX_POINTS_PER_TURN * 3
          ) {
            return { ok: false };
          }
          for (const pt of stream.points) {
            lastStroke.points.push({ x: pt.x, y: pt.y });
          }
          state.totalPointCount += stream.points.length;
          state.cumulativePointCount += stream.points.length;
          return { ok: true, state, broadcast: stream };
        }

        case 'STROKE_END': {
          if (state.activeStrokeId !== stream.strokeId) {
            return { ok: false };
          }
          state.activeStrokeId = null;
          return { ok: true, state, broadcast: stream };
        }

        case 'UNDO': {
          const popped = state.strokes.pop();
          if (popped) {
            state.totalPointCount = Math.max(0, state.totalPointCount - popped.points.length);
            if (popped.id === state.activeStrokeId) {
              state.activeStrokeId = null;
            }
          }
          return { ok: true, state, broadcast: stream };
        }

        case 'CLEAR': {
          state.strokes.length = 0;
          state.activeStrokeId = null;
          state.totalPointCount = 0;
          return { ok: true, state, broadcast: stream };
        }
      }
    },

    getStreamSnapshot(state: DrawGameState): DrawCanvasSnapshot | null {
      if (state.phase !== 'DRAWING') {
        return null;
      }
      return {
        turnId: state.turnId,
        strokes: state.strokes.map((s) => ({
          ...s,
          points: s.points.map((pt) => ({ x: pt.x, y: pt.y })),
        })),
      };
    },

    onPlayerLeave(state: DrawGameState, playerId: string, permanent = false): DrawGameState {
      const currentNow = Math.max(state.clockMs, now());

      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }

        let nextState: DrawGameState = {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
        };

        if (
          (nextState.phase === 'WORD_PICK' || nextState.phase === 'DRAWING') &&
          nextState.currentDrawerId === playerId &&
          nextState.drawerDisconnectDeadlineAt === null
        ) {
          nextState = {
            ...nextState,
            drawerDisconnectDeadlineAt: currentNow + DRAW_DISCONNECT_GRACE_MS,
          };
        }

        if (nextState.phase === 'DRAWING') {
          const activeGuessers = getActiveGuessers(nextState);
          if (
            activeGuessers.length > 0 &&
            activeGuessers.every((p) =>
              nextState.correctGuessers.some((cg) => cg.playerId === p.id),
            )
          ) {
            return finishTurn(nextState, currentNow, 'Herkes kelimeyi bildi!', true);
          }
        }

        return nextState;
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }

      const nextState: DrawGameState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: [...state.removedPlayerIds, playerId],
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };

      if (
        (nextState.phase === 'WORD_PICK' || nextState.phase === 'DRAWING') &&
        nextState.currentDrawerId === playerId
      ) {
        return finishTurn(
          nextState,
          currentNow,
          'Çizen oyuncu oyundan ayrıldığı için tur sona erdi.',
          false,
        );
      }

      if (nextState.phase === 'DRAWING') {
        const activeGuessers = getActiveGuessers(nextState);
        if (
          activeGuessers.length > 0 &&
          activeGuessers.every((p) => nextState.correctGuessers.some((cg) => cg.playerId === p.id))
        ) {
          return finishTurn(nextState, currentNow, 'Herkes kelimeyi bildi!', true);
        }
      }

      return nextState;
    },

    onPlayerReturn(state: DrawGameState, playerId: string): DrawGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }

      const currentNow = Math.max(state.clockMs, now());
      const isReturningDrawer = state.currentDrawerId === playerId;

      return {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
        drawerDisconnectDeadlineAt: isReturningDrawer ? null : state.drawerDisconnectDeadlineAt,
      };
    },

    getPublicState(state: DrawGameState): DrawGamePublicState {
      const publicPlayers: DrawPublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isConnected:
          !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
        isRemoved: state.removedPlayerIds.includes(p.id),
        hasGuessed: state.correctGuessers.some((cg) => cg.playerId === p.id),
        score: state.scores[p.id] ?? 0,
      }));

      const showWordMask = state.phase === 'DRAWING' && state.currentWord !== null;
      const showResult = state.phase === 'TURN_RESULT' || state.phase === 'GAME_OVER';

      return {
        phase: state.phase,
        turnId: state.turnId,
        currentRound: state.currentRound,
        totalRounds: state.totalRounds,
        currentDrawerId: state.currentDrawerId,
        wordCategory: showWordMask || showResult ? (state.currentWord?.category ?? null) : null,
        wordMask: showWordMask
          ? buildWordMask(state.currentWord!.word, state.revealedLetterIndices)
          : null,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        players: publicPlayers,
        guesses: state.guesses.slice(-DRAW_MAX_GUESS_FEED),
        turnResult: showResult ? state.turnResult : null,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: DrawGameState, playerId: string): DrawGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }

      const isDrawer = state.currentDrawerId === playerId;
      return {
        isDrawer,
        wordChoices:
          isDrawer && state.phase === 'WORD_PICK' ? state.wordChoices.map((w) => w.word) : [],
        chosenWord:
          isDrawer && (state.phase === 'DRAWING' || state.phase === 'TURN_RESULT')
            ? (state.currentWord?.word ?? null)
            : null,
        hasGuessed: state.correctGuessers.some((cg) => cg.playerId === playerId),
        closeGuessMessage: isDrawer ? null : (state.closeGuessByPlayerId[playerId] ?? null),
      };
    },

    isFinished(state: DrawGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: DrawGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const drawGame = createDrawGame();
