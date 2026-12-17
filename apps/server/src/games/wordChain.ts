import crypto from 'node:crypto';
import {
  DEFAULT_WORD_CHAIN_SETTINGS,
  ERROR_CODES,
  WORD_CHAIN_CHALLENGE_DURATION_MS,
  WORD_CHAIN_GAME_ID,
  WORD_CHAIN_HISTORY_LIMIT,
  WORD_CHAIN_MAX_CHALLENGES,
  WORD_CHAIN_MAX_PLAYERS,
  WORD_CHAIN_MIN_ALIVE_FOR_CHALLENGE,
  WORD_CHAIN_MIN_DURATION_SECONDS,
  WORD_CHAIN_MIN_PLAYERS,
  WORD_CHAIN_MIN_PLAYERS_TO_CONTINUE,
  WORD_CHAIN_ROUND_RESULT_DURATION_MS,
  WORD_CHAIN_SPEEDUP_STEP_WORDS,
  WORD_CHAIN_STARTING_LETTERS,
  WORD_CHAIN_TIMEOUT_TOLERANCE_MS,
  getNextRequiredLetter,
  normalizeWordChainWord,
  wordChainActionSchema,
  wordChainSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WordChainAction,
  type WordChainChallengeVoteChoice,
  type WordChainEliminationReason,
  type WordChainEntry,
  type WordChainGameOver,
  type WordChainLastEvent,
  type WordChainPhase,
  type WordChainPrivateState,
  type WordChainPublicPlayer,
  type WordChainPublicState,
  type WordChainRoundRanking,
  type WordChainRoundResult,
  type WordChainSettings,
  buildStandingsFromScores,
} from '@parti/shared';

export interface WordChainDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  rng?: () => number;
  now?: () => number;
}

interface WordChainInternalChallenge {
  wordId: string;
  word: string;
  normalizedWord: string;
  wordPlayerId: string;
  wordPlayerNickname: string;
  challengerId: string;
  challengerNickname: string;
  eligibleVoterIds: string[];
  votesByVoterId: Record<string, WordChainChallengeVoteChoice>;
  pausedRemainingMs: number;
}

export interface WordChainState {
  settings: WordChainSettings;
  phase: WordChainPhase;
  round: number;
  clockMs: number;
  phaseEndsAt: number | null;
  currentTurnDurationMs: number;
  players: GamePlayerInfo[];
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  roundParticipantIds: string[];
  eliminatedInRound: Array<{
    playerId: string;
    order: number;
    reason: WordChainEliminationReason;
  }>;
  scores: Record<string, number>;
  roundScores: Record<string, number>;
  remainingChallengesByPlayerId: Record<string, number>;
  startingLetter: string;
  requiredLetter: string;
  currentTurnPlayerId: string | null;
  chain: WordChainEntry[];
  usedWords: string[];
  totalWordCount: number;
  canChallengeLastWord: boolean;
  activeChallenge: WordChainInternalChallenge | null;
  lastEvent: WordChainLastEvent | null;
  eventCounter: number;
  entryCounter: number;
  roundResult: WordChainRoundResult | null;
  gameOver: WordChainGameOver | null;
  statusMessage: string | null;
}

const defaultNextInt = (minInclusive: number, maxInclusive: number): number =>
  crypto.randomInt(minInclusive, maxInclusive + 1);

export function createWordChainGame(
  deps: WordChainDeps = {},
): GameModule<
  WordChainState,
  WordChainPublicState,
  WordChainPrivateState,
  WordChainAction,
  WordChainSettings
> {
  const nextInt =
    deps.nextInt ??
    (deps.rng
      ? (minInclusive: number, maxInclusive: number) => {
          const raw = deps.rng!();
          const clamped = Math.min(0.999999999, Math.max(0, raw));
          return minInclusive + Math.floor(clamped * (maxInclusive - minInclusive + 1));
        }
      : defaultNextInt);

  const now = deps.now ?? (() => Date.now());

  const getNickname = (state: { players: GamePlayerInfo[] }, playerId: string): string =>
    state.players.find((p) => p.id === playerId)?.nickname ?? 'Oyuncu';

  const getPermanentPlayers = (state: {
    players: GamePlayerInfo[];
    removedPlayerIds: string[];
  }): GamePlayerInfo[] => state.players.filter((p) => !state.removedPlayerIds.includes(p.id));

  const getAliveIds = (state: {
    roundParticipantIds: string[];
    removedPlayerIds: string[];
    eliminatedInRound: Array<{ playerId: string }>;
  }): string[] => {
    const eliminatedSet = new Set(state.eliminatedInRound.map((e) => e.playerId));
    const removedSet = new Set(state.removedPlayerIds);
    return state.roundParticipantIds.filter((id) => !eliminatedSet.has(id) && !removedSet.has(id));
  };

  const isAliveInRound = (state: WordChainState, playerId: string): boolean =>
    state.roundParticipantIds.includes(playerId) &&
    !state.removedPlayerIds.includes(playerId) &&
    !state.eliminatedInRound.some((e) => e.playerId === playerId);

  const getTurnDurationMs = (settings: WordChainSettings, totalWordCount: number): number => {
    if (!settings.speedUp) {
      return settings.initialDurationSeconds * 1000;
    }
    const reduction = Math.floor(totalWordCount / WORD_CHAIN_SPEEDUP_STEP_WORDS);
    const seconds = Math.max(
      WORD_CHAIN_MIN_DURATION_SECONDS,
      settings.initialDurationSeconds - reduction,
    );
    return seconds * 1000;
  };

  const findNextAliveAfter = (
    state: WordChainState,
    currentPlayerId: string | null,
  ): string | null => {
    const aliveIds = getAliveIds(state);
    if (aliveIds.length === 0) {
      return null;
    }
    if (!currentPlayerId) {
      return aliveIds[0] ?? null;
    }
    const order = state.roundParticipantIds;
    const currentIdx = order.indexOf(currentPlayerId);
    if (currentIdx === -1) {
      return aliveIds[0] ?? null;
    }
    const aliveSet = new Set(aliveIds);
    for (let offset = 1; offset <= order.length; offset += 1) {
      const candidate = order[(currentIdx + offset) % order.length]!;
      if (aliveSet.has(candidate)) {
        return candidate;
      }
    }
    return aliveIds[0] ?? null;
  };

  const buildGameOver = (
    players: GamePlayerInfo[],
    scores: Record<string, number>,
  ): WordChainGameOver => {
    const standings = [...players]
      .map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        totalScore: scores[p.id] ?? 0,
      }))
      .sort((a, b) => b.totalScore - a.totalScore || a.nickname.localeCompare(b.nickname, 'tr-TR'));

    const topScore = standings[0]?.totalScore ?? 0;
    const winnerIds = standings.filter((s) => s.totalScore === topScore).map((s) => s.playerId);
    return {
      winnerIds,
      standings,
    };
  };

  const setupRound = (params: {
    players: GamePlayerInfo[];
    settings: WordChainSettings;
    round: number;
    scores: Record<string, number>;
    remainingChallengesByPlayerId: Record<string, number>;
    removedPlayerIds: string[];
    disconnectedPlayerIds: string[];
    currentNow: number;
    eventCounter: number;
    entryCounter: number;
  }): WordChainState => {
    const permanentPlayers = params.players.filter((p) => !params.removedPlayerIds.includes(p.id));
    const roundParticipantIds = permanentPlayers.map((p) => p.id);
    const startIdx = (params.round - 1) % Math.max(1, roundParticipantIds.length);
    const startingPlayerId = roundParticipantIds[startIdx] ?? null;
    const letterIdx = nextInt(0, WORD_CHAIN_STARTING_LETTERS.length - 1);
    const startingLetter = WORD_CHAIN_STARTING_LETTERS[letterIdx] ?? 'a';
    const turnDurationMs = getTurnDurationMs(params.settings, 0);

    const roundScores: Record<string, number> = {};
    for (const p of params.players) {
      roundScores[p.id] = 0;
    }

    return {
      settings: params.settings,
      phase: 'PLAYING',
      round: params.round,
      clockMs: params.currentNow,
      phaseEndsAt: params.currentNow + turnDurationMs,
      currentTurnDurationMs: turnDurationMs,
      players: params.players,
      removedPlayerIds: params.removedPlayerIds,
      disconnectedPlayerIds: params.disconnectedPlayerIds,
      roundParticipantIds,
      eliminatedInRound: [],
      scores: params.scores,
      roundScores,
      remainingChallengesByPlayerId: params.remainingChallengesByPlayerId,
      startingLetter,
      requiredLetter: startingLetter,
      currentTurnPlayerId: startingPlayerId,
      chain: [],
      usedWords: [],
      totalWordCount: 0,
      canChallengeLastWord: false,
      activeChallenge: null,
      lastEvent: null,
      eventCounter: params.eventCounter,
      entryCounter: params.entryCounter,
      roundResult: null,
      gameOver: null,
      statusMessage: null,
    };
  };

  const finishRound = (state: WordChainState, currentNow: number): WordChainState => {
    const aliveIds = getAliveIds(state);
    const winnerId = aliveIds[0] ?? null;
    const winnerNickname = winnerId ? getNickname(state, winnerId) : null;
    const n = state.roundParticipantIds.length;
    const nextScores = { ...state.scores };
    const nextRoundScores = { ...state.roundScores };

    const rankings: WordChainRoundRanking[] = [];

    if (winnerId) {
      const winnerPoints = Math.max(0, n - 1);
      nextRoundScores[winnerId] = winnerPoints;
      nextScores[winnerId] = (nextScores[winnerId] ?? 0) + winnerPoints;
      rankings.push({
        playerId: winnerId,
        nickname: getNickname(state, winnerId),
        rank: 1,
        pointsAwarded: winnerPoints,
        totalScore: nextScores[winnerId] ?? 0,
        eliminationReason: null,
      });
    }

    const eliminatedReversed = [...state.eliminatedInRound].sort((a, b) => b.order - a.order);
    let rankCursor = winnerId ? 2 : 1;
    for (const entry of eliminatedReversed) {
      const points = Math.max(0, entry.order - 1);
      nextRoundScores[entry.playerId] = points;
      nextScores[entry.playerId] = (nextScores[entry.playerId] ?? 0) + points;
      rankings.push({
        playerId: entry.playerId,
        nickname: getNickname(state, entry.playerId),
        rank: rankCursor,
        pointsAwarded: points,
        totalScore: nextScores[entry.playerId] ?? 0,
        eliminationReason: entry.reason,
      });
      rankCursor += 1;
    }

    const roundResult: WordChainRoundResult = {
      round: state.round,
      winnerId,
      winnerNickname,
      rankings,
    };

    const permanentCount = getPermanentPlayers(state).length;
    // Odada kalıcı oyuncu 2'nin altına düştüyse doğrudan oyun sonuna geç (lobiye atılmaz)
    if (permanentCount < WORD_CHAIN_MIN_PLAYERS) {
      const gameOver = buildGameOver(state.players, nextScores);
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        currentTurnPlayerId: null,
        activeChallenge: null,
        canChallengeLastWord: false,
        scores: nextScores,
        roundScores: nextRoundScores,
        roundResult,
        gameOver,
        statusMessage: winnerNickname
          ? `Yeterli oyuncu kalmadığı için oyun bitti. Kazanan: ${winnerNickname}!`
          : 'Oyun sona erdi!',
      };
    }

    return {
      ...state,
      phase: 'ROUND_RESULT',
      clockMs: currentNow,
      phaseEndsAt: currentNow + WORD_CHAIN_ROUND_RESULT_DURATION_MS,
      currentTurnPlayerId: null,
      activeChallenge: null,
      canChallengeLastWord: false,
      scores: nextScores,
      roundScores: nextRoundScores,
      roundResult,
      statusMessage: winnerNickname
        ? `${state.round}. tur bitti! Kazanan: ${winnerNickname}`
        : `${state.round}. tur bitti!`,
    };
  };

  const advanceFromRoundResult = (state: WordChainState, currentNow: number): WordChainState => {
    const permanentPlayers = getPermanentPlayers(state);
    if (
      state.round >= state.settings.roundCount ||
      permanentPlayers.length < WORD_CHAIN_MIN_PLAYERS
    ) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        gameOver: buildGameOver(state.players, state.scores),
        statusMessage: 'Oyun sona erdi!',
      };
    }

    return setupRound({
      players: state.players,
      settings: state.settings,
      round: state.round + 1,
      scores: state.scores,
      remainingChallengesByPlayerId: state.remainingChallengesByPlayerId,
      removedPlayerIds: state.removedPlayerIds,
      disconnectedPlayerIds: state.disconnectedPlayerIds,
      currentNow,
      eventCounter: state.eventCounter,
      entryCounter: state.entryCounter,
    });
  };

  const eliminatePlayerInPlaying = (
    state: WordChainState,
    playerId: string,
    reason: WordChainEliminationReason,
    eventMessage: string,
    currentNow: number,
  ): WordChainState => {
    const alreadyEliminated = state.eliminatedInRound.some((e) => e.playerId === playerId);
    if (
      alreadyEliminated ||
      !state.roundParticipantIds.includes(playerId) ||
      (reason !== 'left_room' && state.removedPlayerIds.includes(playerId))
    ) {
      return state;
    }

    const nextEliminated = [
      ...state.eliminatedInRound,
      {
        playerId,
        order: state.eliminatedInRound.length + 1,
        reason,
      },
    ];
    const nextEventCounter = state.eventCounter + 1;
    const nextLastEvent: WordChainLastEvent = {
      id: nextEventCounter,
      kind: reason === 'challenge_rejected' ? 'challenge_rejected' : 'eliminated',
      message: eventMessage,
      playerId,
    };

    const tempState: WordChainState = {
      ...state,
      eliminatedInRound: nextEliminated,
      eventCounter: nextEventCounter,
      lastEvent: nextLastEvent,
    };

    const aliveIds = getAliveIds(tempState);
    if (aliveIds.length <= 1) {
      return finishRound(tempState, currentNow);
    }

    const nextTurnPlayerId =
      state.currentTurnPlayerId === playerId || !aliveIds.includes(state.currentTurnPlayerId ?? '')
        ? findNextAliveAfter(tempState, state.currentTurnPlayerId)
        : state.currentTurnPlayerId;

    const turnChanged = nextTurnPlayerId !== state.currentTurnPlayerId;
    const turnDurationMs = getTurnDurationMs(state.settings, state.totalWordCount);

    return {
      ...tempState,
      phase: 'PLAYING',
      clockMs: currentNow,
      currentTurnPlayerId: nextTurnPlayerId,
      currentTurnDurationMs: turnChanged ? turnDurationMs : state.currentTurnDurationMs,
      phaseEndsAt: turnChanged ? currentNow + turnDurationMs : state.phaseEndsAt,
      canChallengeLastWord: reason === 'duplicate_word' ? false : state.canChallengeLastWord,
      statusMessage: eventMessage,
    };
  };

  const resolveChallenge = (state: WordChainState, currentNow: number): WordChainState => {
    const challenge = state.activeChallenge;
    if (!challenge || state.phase !== 'CHALLENGE_VOTE') {
      return state;
    }

    const eligibleCount = challenge.eligibleVoterIds.length;
    const invalidVotes = challenge.eligibleVoterIds.filter(
      (id) => challenge.votesByVoterId[id] === 'invalid',
    ).length;

    const isRejected = invalidVotes > eligibleCount / 2;

    if (isRejected) {
      const nextChain = state.chain.filter((e) => e.id !== challenge.wordId);
      const nextUsedWords = state.usedWords.filter((w) => w !== challenge.normalizedWord);
      const nextTotalWords = Math.max(0, state.totalWordCount - 1);
      const prevEntry = nextChain[nextChain.length - 1] ?? null;
      const nextRequiredLetter = prevEntry
        ? getNextRequiredLetter(prevEntry.normalizedWord)
        : state.startingLetter;

      const nextEliminated = [
        ...state.eliminatedInRound,
        {
          playerId: challenge.wordPlayerId,
          order: state.eliminatedInRound.length + 1,
          reason: 'challenge_rejected' as const,
        },
      ];

      const nextEventCounter = state.eventCounter + 1;
      const msg = `"${challenge.word}" kelimesi itiraz sonucu geçersiz sayıldı! ${challenge.wordPlayerNickname} elendi.`;
      const tempState: WordChainState = {
        ...state,
        clockMs: currentNow,
        chain: nextChain,
        usedWords: nextUsedWords,
        totalWordCount: nextTotalWords,
        requiredLetter: nextRequiredLetter,
        canChallengeLastWord: false,
        activeChallenge: null,
        eliminatedInRound: nextEliminated,
        eventCounter: nextEventCounter,
        lastEvent: {
          id: nextEventCounter,
          kind: 'challenge_rejected',
          message: msg,
          playerId: challenge.wordPlayerId,
        },
      };

      const aliveIds = getAliveIds(tempState);
      if (aliveIds.length <= 1) {
        return finishRound(tempState, currentNow);
      }

      const nextTurnPlayerId =
        tempState.currentTurnPlayerId && aliveIds.includes(tempState.currentTurnPlayerId)
          ? tempState.currentTurnPlayerId
          : findNextAliveAfter(tempState, challenge.wordPlayerId);

      const turnDurationMs = getTurnDurationMs(state.settings, nextTotalWords);
      return {
        ...tempState,
        phase: 'PLAYING',
        currentTurnPlayerId: nextTurnPlayerId,
        currentTurnDurationMs: turnDurationMs,
        phaseEndsAt: currentNow + turnDurationMs,
        statusMessage: msg,
      };
    }

    const aliveIds = getAliveIds(state);
    if (aliveIds.length <= 1) {
      return finishRound(state, currentNow);
    }

    const nextEventCounter = state.eventCounter + 1;
    const msg = `"${challenge.word}" kelimesi geçerli kabul edildi. Oyun devam ediyor.`;
    const turnDurationMs = getTurnDurationMs(state.settings, state.totalWordCount);
    const turnStillAlive =
      state.currentTurnPlayerId !== null && aliveIds.includes(state.currentTurnPlayerId);
    const nextTurnPlayerId = turnStillAlive
      ? state.currentTurnPlayerId
      : findNextAliveAfter(state, state.currentTurnPlayerId);
    const nextPhaseEndsAt = turnStillAlive
      ? currentNow + challenge.pausedRemainingMs
      : currentNow + turnDurationMs;
    return {
      ...state,
      phase: 'PLAYING',
      clockMs: currentNow,
      phaseEndsAt: nextPhaseEndsAt,
      currentTurnPlayerId: nextTurnPlayerId,
      currentTurnDurationMs: turnDurationMs,
      canChallengeLastWord: false,
      activeChallenge: null,
      eventCounter: nextEventCounter,
      lastEvent: {
        id: nextEventCounter,
        kind: 'challenge_passed',
        message: msg,
      },
      statusMessage: msg,
    };
  };

  const getChallengeEligibility = (
    state: WordChainState,
    playerId: string,
  ): { canChallenge: boolean; reason: string | null } => {
    const lastEntry = state.chain[state.chain.length - 1] ?? null;
    if (state.phase !== 'PLAYING' || !lastEntry || !state.canChallengeLastWord) {
      return { canChallenge: false, reason: null };
    }

    if (!isAliveInRound(state, playerId)) {
      return { canChallenge: false, reason: 'Elenen oyuncular itiraz edemez.' };
    }

    if (lastEntry.playerId === playerId) {
      return { canChallenge: false, reason: 'Kendi kelimenize itiraz edemezsiniz.' };
    }

    const aliveIds = getAliveIds(state);
    if (aliveIds.length < WORD_CHAIN_MIN_ALIVE_FOR_CHALLENGE) {
      return { canChallenge: false, reason: '2 oyuncu kaldığında itiraz edilemez' };
    }

    const remaining = state.remainingChallengesByPlayerId[playerId] ?? 0;
    if (remaining <= 0) {
      return { canChallenge: false, reason: 'İtiraz hakkınız kalmadı.' };
    }

    return { canChallenge: true, reason: null };
  };

  return {
    id: WORD_CHAIN_GAME_ID,
    name: 'Kelime Zinciri',
    description:
      'Sırayla son harften yeni Türkçe kelime türetin; tekrar eden veya süresi dolan elenir, şüpheli kelimeye itiraz edin!',
    minPlayers: WORD_CHAIN_MIN_PLAYERS,
    maxPlayers: WORD_CHAIN_MAX_PLAYERS,
    minPlayersToContinue: WORD_CHAIN_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: wordChainActionSchema,
    settingsSchema: wordChainSettingsSchema,

    validateSettings(players: GamePlayerInfo[], settings: WordChainSettings): string | null {
      const parsed = wordChainSettingsSchema.safeParse(settings);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? 'Kelime Zinciri ayarları geçersiz.';
      }
      if (players.length < WORD_CHAIN_MIN_PLAYERS) {
        return `Kelime Zinciri için en az ${WORD_CHAIN_MIN_PLAYERS} oyuncu gerekir.`;
      }
      return null;
    },

    createInitialState(players: GamePlayerInfo[], rawSettings?: WordChainSettings): WordChainState {
      const settings = rawSettings ?? DEFAULT_WORD_CHAIN_SETTINGS;
      const currentNow = now();
      const scores: Record<string, number> = {};
      const remainingChallengesByPlayerId: Record<string, number> = {};

      for (const p of players) {
        scores[p.id] = 0;
        remainingChallengesByPlayerId[p.id] = WORD_CHAIN_MAX_CHALLENGES;
      }

      return setupRound({
        players: [...players],
        settings,
        round: 1,
        scores,
        remainingChallengesByPlayerId,
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        currentNow,
        eventCounter: 0,
        entryCounter: 0,
      });
    },

    handleAction(
      state: WordChainState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<WordChainState> {
      const parsed = wordChainActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      const action = parsed.data;
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'NEXT_ROUND') {
        if (state.phase !== 'ROUND_RESULT') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki tura yalnızca tur sonu ekranında geçilebilir.',
          };
        }

        const fallbackHostId = getPermanentPlayers(state)[0]?.id ?? state.players[0]?.id;
        const expectedHostId = context?.hostPlayerId ?? fallbackHostId;
        if (playerId !== expectedHostId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki turu yalnızca oda kurucusu başlatabilir.',
          };
        }

        return {
          ok: true,
          state: advanceFromRoundResult(state, currentNow),
        };
      }

      if (
        state.removedPlayerIds.includes(playerId) ||
        state.disconnectedPlayerIds.includes(playerId)
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Şu an bu hamleyi yapamazsınız.',
        };
      }

      switch (action.type) {
        case 'SUBMIT_WORD': {
          if (state.phase !== 'PLAYING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an kelime gönderme aşamasında değiliz.',
            };
          }

          if (!isAliveInRound(state, playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Elendiğiniz için kelime yazamazsınız.',
            };
          }

          if (state.currentTurnPlayerId !== playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an kelime yazma sırası sizde değil.',
            };
          }

          if (
            state.phaseEndsAt !== null &&
            currentNow > state.phaseEndsAt + WORD_CHAIN_TIMEOUT_TOLERANCE_MS
          ) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Süreniz dolduğu için bu kelime kabul edilmedi.',
            };
          }

          const normalized = normalizeWordChainWord(action.word);
          if (!normalized.ok) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: normalized.reason,
            };
          }

          const firstChar = normalized.normalizedWord[0];
          if (firstChar !== state.requiredLetter) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: `Kelime "${state.requiredLetter.toLocaleUpperCase('tr-TR')}" harfi ile başlamalıdır.`,
            };
          }

          if (state.usedWords.includes(normalized.normalizedWord)) {
            const nick = getNickname(state, playerId);
            return {
              ok: true,
              state: eliminatePlayerInPlaying(
                state,
                playerId,
                'duplicate_word',
                `${nick} daha önce kullanılan "${normalized.displayWord}" kelimesini yazdığı için elendi!`,
                currentNow,
              ),
            };
          }

          const nextEntryCounter = state.entryCounter + 1;
          const entry: WordChainEntry = {
            id: `w${nextEntryCounter}`,
            word: normalized.displayWord,
            normalizedWord: normalized.normalizedWord,
            playerId,
            nickname: getNickname(state, playerId),
          };

          const nextChain = [...state.chain, entry];
          const nextUsedWords = [...state.usedWords, normalized.normalizedWord];
          const nextTotalWordCount = state.totalWordCount + 1;
          const nextRequiredLetter = getNextRequiredLetter(normalized.normalizedWord);
          const nextTurnPlayerId = findNextAliveAfter(state, playerId);
          const nextDurationMs = getTurnDurationMs(state.settings, nextTotalWordCount);

          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              chain: nextChain,
              usedWords: nextUsedWords,
              totalWordCount: nextTotalWordCount,
              requiredLetter: nextRequiredLetter,
              currentTurnPlayerId: nextTurnPlayerId,
              currentTurnDurationMs: nextDurationMs,
              phaseEndsAt: currentNow + nextDurationMs,
              canChallengeLastWord: true,
              entryCounter: nextEntryCounter,
              statusMessage: null,
            },
          };
        }

        case 'CHALLENGE_WORD': {
          if (state.phase !== 'PLAYING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca oyun sırasında kelimeye itiraz edilebilir.',
            };
          }

          const lastEntry = state.chain[state.chain.length - 1] ?? null;
          if (!lastEntry || !state.canChallengeLastWord) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an itiraz edilebilecek kilitlenmemiş bir kelime yok.',
            };
          }

          const eligibility = getChallengeEligibility(state, playerId);
          if (!eligibility.canChallenge) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: eligibility.reason ?? 'Şu an itiraz edilemez.',
            };
          }

          const aliveIds = getAliveIds(state);
          const eligibleVoterIds = aliveIds.filter((id) => id !== lastEntry.playerId);
          const challengerNick = getNickname(state, playerId);
          const pausedRemainingMs = Math.max(1000, (state.phaseEndsAt ?? currentNow) - currentNow);

          return {
            ok: true,
            state: {
              ...state,
              phase: 'CHALLENGE_VOTE',
              clockMs: currentNow,
              phaseEndsAt: currentNow + WORD_CHAIN_CHALLENGE_DURATION_MS,
              remainingChallengesByPlayerId: {
                ...state.remainingChallengesByPlayerId,
                [playerId]: Math.max(0, (state.remainingChallengesByPlayerId[playerId] ?? 0) - 1),
              },
              activeChallenge: {
                wordId: lastEntry.id,
                word: lastEntry.word,
                normalizedWord: lastEntry.normalizedWord,
                wordPlayerId: lastEntry.playerId,
                wordPlayerNickname: lastEntry.nickname,
                challengerId: playerId,
                challengerNickname: challengerNick,
                eligibleVoterIds,
                votesByVoterId: {
                  [playerId]: 'invalid',
                },
                pausedRemainingMs,
              },
              statusMessage: `${challengerNick}, "${lastEntry.word}" kelimesine itiraz etti!`,
            },
          };
        }

        case 'VOTE_CHALLENGE': {
          if (state.phase !== 'CHALLENGE_VOTE' || !state.activeChallenge) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an aktif bir itiraz oylaması yok.',
            };
          }

          if (!state.activeChallenge.eligibleVoterIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu itiraz oylamasında oy kullanamazsınız.',
            };
          }

          if (playerId === state.activeChallenge.challengerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message:
                'İtiraz eden oyuncunun oyu otomatik olarak geçersiz sayılır ve değiştirilemez.',
            };
          }

          const nextVotes: Record<string, WordChainChallengeVoteChoice> = {
            ...state.activeChallenge.votesByVoterId,
            [playerId]: action.vote,
          };

          const updatedState: WordChainState = {
            ...state,
            clockMs: currentNow,
            activeChallenge: {
              ...state.activeChallenge,
              votesByVoterId: nextVotes,
            },
          };

          const connectedVoters = state.activeChallenge.eligibleVoterIds.filter(
            (id) => !state.disconnectedPlayerIds.includes(id),
          );
          const allConnectedVoted = connectedVoters.every((id) => Boolean(nextVotes[id]));

          if (allConnectedVoted) {
            return {
              ok: true,
              state: resolveChallenge(updatedState, currentNow),
            };
          }

          return {
            ok: true,
            state: updatedState,
          };
        }
      }
    },

    onTick(state: WordChainState, dtMs: number): WordChainState {
      const currentNow = Math.max(state.clockMs + Math.max(0, dtMs), now());

      if (state.phase === 'GAME_OVER') {
        return state;
      }

      if (state.phase === 'PLAYING') {
        if (
          state.phaseEndsAt !== null &&
          state.currentTurnPlayerId &&
          currentNow >= state.phaseEndsAt + WORD_CHAIN_TIMEOUT_TOLERANCE_MS
        ) {
          const timedOutId = state.currentTurnPlayerId;
          const nick = getNickname(state, timedOutId);
          return eliminatePlayerInPlaying(
            state,
            timedOutId,
            'timeout',
            `${nick} süresi dolduğu için elendi!`,
            currentNow,
          );
        }
        return state;
      }

      if (state.phase === 'CHALLENGE_VOTE') {
        if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
          return resolveChallenge(state, currentNow);
        }
        return state;
      }

      if (state.phase === 'ROUND_RESULT') {
        if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
          return advanceFromRoundResult(state, currentNow);
        }
        return state;
      }

      return state;
    },

    onPlayerLeave(state: WordChainState, playerId: string, permanent = false): WordChainState {
      const currentNow = Math.max(state.clockMs, now());

      if (!permanent) {
        if (state.disconnectedPlayerIds.includes(playerId)) {
          return state;
        }
        return {
          ...state,
          disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }

      const nextRemoved = [...state.removedPlayerIds, playerId];
      const nextDisconnected = state.disconnectedPlayerIds.filter((id) => id !== playerId);

      const baseState: WordChainState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: nextRemoved,
        disconnectedPlayerIds: nextDisconnected,
      };

      if (state.phase === 'GAME_OVER') {
        return baseState;
      }

      if (state.phase === 'ROUND_RESULT') {
        if (getPermanentPlayers(baseState).length < WORD_CHAIN_MIN_PLAYERS) {
          return {
            ...baseState,
            phase: 'GAME_OVER',
            phaseEndsAt: null,
            gameOver: buildGameOver(baseState.players, baseState.scores),
            statusMessage: 'Yeterli oyuncu kalmadığı için oyun sona erdi.',
          };
        }
        return baseState;
      }

      if (!isAliveInRound(state, playerId)) {
        if (getPermanentPlayers(baseState).length < WORD_CHAIN_MIN_PLAYERS) {
          return finishRound(baseState, currentNow);
        }
        return baseState;
      }

      const nick = getNickname(state, playerId);

      if (state.phase === 'CHALLENGE_VOTE' && state.activeChallenge) {
        const challenge = state.activeChallenge;

        if (challenge.wordPlayerId === playerId) {
          const nextChain = state.chain.filter((e) => e.id !== challenge.wordId);
          const nextUsedWords = state.usedWords.filter((w) => w !== challenge.normalizedWord);
          const nextTotalWords = Math.max(0, state.totalWordCount - 1);
          const prevEntry = nextChain[nextChain.length - 1] ?? null;
          const nextRequiredLetter = prevEntry
            ? getNextRequiredLetter(prevEntry.normalizedWord)
            : state.startingLetter;

          const nextEliminated = [
            ...state.eliminatedInRound,
            { playerId, order: state.eliminatedInRound.length + 1, reason: 'left_room' as const },
          ];
          const nextEventCounter = state.eventCounter + 1;
          const msg = `${nick} odadan ayrıldığı için elendi ve son kelime kaldırıldı.`;

          const temp: WordChainState = {
            ...baseState,
            chain: nextChain,
            usedWords: nextUsedWords,
            totalWordCount: nextTotalWords,
            requiredLetter: nextRequiredLetter,
            canChallengeLastWord: false,
            activeChallenge: null,
            eliminatedInRound: nextEliminated,
            eventCounter: nextEventCounter,
            lastEvent: {
              id: nextEventCounter,
              kind: 'eliminated',
              message: msg,
              playerId,
            },
          };

          const aliveAfter = getAliveIds(temp);
          if (aliveAfter.length <= 1) {
            return finishRound(temp, currentNow);
          }

          const nextTurn =
            temp.currentTurnPlayerId && aliveAfter.includes(temp.currentTurnPlayerId)
              ? temp.currentTurnPlayerId
              : findNextAliveAfter(temp, playerId);
          const turnDurationMs = getTurnDurationMs(temp.settings, nextTotalWords);
          return {
            ...temp,
            phase: 'PLAYING',
            currentTurnPlayerId: nextTurn,
            currentTurnDurationMs: turnDurationMs,
            phaseEndsAt: currentNow + turnDurationMs,
            statusMessage: msg,
          };
        }

        const nextEliminated = [
          ...state.eliminatedInRound,
          { playerId, order: state.eliminatedInRound.length + 1, reason: 'left_room' as const },
        ];
        const nextEligible = challenge.eligibleVoterIds.filter((id) => id !== playerId);
        const nextVotes = { ...challenge.votesByVoterId };
        delete nextVotes[playerId];

        const nextEventCounter = state.eventCounter + 1;
        const msg = `${nick} odadan ayrıldığı için elendi.`;

        const temp: WordChainState = {
          ...baseState,
          eliminatedInRound: nextEliminated,
          eventCounter: nextEventCounter,
          lastEvent: {
            id: nextEventCounter,
            kind: 'eliminated',
            message: msg,
            playerId,
          },
        };

        const aliveAfter = getAliveIds(temp);
        if (aliveAfter.length <= 1) {
          return finishRound(temp, currentNow);
        }

        // Hayatta kalan sayısı 3'ün altına (2'ye) düştüyse itiraz iptal edilir ve hak iade edilir
        if (aliveAfter.length < WORD_CHAIN_MIN_ALIVE_FOR_CHALLENGE) {
          const refundedChallenges = {
            ...temp.remainingChallengesByPlayerId,
          };
          if (challenge.challengerId !== playerId) {
            refundedChallenges[challenge.challengerId] = Math.min(
              WORD_CHAIN_MAX_CHALLENGES,
              (refundedChallenges[challenge.challengerId] ?? 0) + 1,
            );
          }

          const turnStillAlive =
            temp.currentTurnPlayerId !== null && aliveAfter.includes(temp.currentTurnPlayerId);
          const nextTurn = turnStillAlive
            ? temp.currentTurnPlayerId
            : findNextAliveAfter(temp, temp.currentTurnPlayerId);
          const turnDurationMs = getTurnDurationMs(temp.settings, temp.totalWordCount);

          return {
            ...temp,
            phase: 'PLAYING',
            phaseEndsAt: turnStillAlive
              ? currentNow + challenge.pausedRemainingMs
              : currentNow + turnDurationMs,
            currentTurnPlayerId: nextTurn,
            currentTurnDurationMs: turnDurationMs,
            activeChallenge: null,
            canChallengeLastWord: false,
            remainingChallengesByPlayerId: refundedChallenges,
            statusMessage: `${msg} 2 oyuncu kaldığı için itiraz iptal edildi.`,
          };
        }

        const withUpdatedChallenge: WordChainState = {
          ...temp,
          activeChallenge: {
            ...challenge,
            eligibleVoterIds: nextEligible,
            votesByVoterId: nextVotes,
          },
        };

        // İtiraz eden kişi ayrıldıysa kalan oylar yoksa iptal et, aksi halde bağlı olanlar tamamladıysa sonuçlandır
        if (challenge.challengerId === playerId) {
          const turnStillAlive =
            withUpdatedChallenge.currentTurnPlayerId !== null &&
            aliveAfter.includes(withUpdatedChallenge.currentTurnPlayerId);
          const nextTurn = turnStillAlive
            ? withUpdatedChallenge.currentTurnPlayerId
            : findNextAliveAfter(withUpdatedChallenge, withUpdatedChallenge.currentTurnPlayerId);
          const turnDurationMs = getTurnDurationMs(
            withUpdatedChallenge.settings,
            withUpdatedChallenge.totalWordCount,
          );
          return {
            ...withUpdatedChallenge,
            phase: 'PLAYING',
            phaseEndsAt: turnStillAlive
              ? currentNow + challenge.pausedRemainingMs
              : currentNow + turnDurationMs,
            currentTurnPlayerId: nextTurn,
            currentTurnDurationMs: turnDurationMs,
            activeChallenge: null,
            canChallengeLastWord: false,
            statusMessage: `${msg} İtiraz iptal edildi.`,
          };
        }

        const connectedVoters = nextEligible.filter((id) => !nextDisconnected.includes(id));
        if (connectedVoters.length > 0 && connectedVoters.every((id) => Boolean(nextVotes[id]))) {
          return resolveChallenge(withUpdatedChallenge, currentNow);
        }

        return withUpdatedChallenge;
      }

      return eliminatePlayerInPlaying(
        baseState,
        playerId,
        'left_room',
        `${nick} odadan ayrıldığı için elendi!`,
        currentNow,
      );
    },

    onPlayerReturn(state: WordChainState, playerId: string): WordChainState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: WordChainState): WordChainPublicState {
      const serverNow = Math.max(state.clockMs, now());
      const eliminatedMap = new Map(state.eliminatedInRound.map((e) => [e.playerId, e]));
      const removedSet = new Set(state.removedPlayerIds);
      const disconnectedSet = new Set(state.disconnectedPlayerIds);

      const players: WordChainPublicPlayer[] = state.players.map((p) => {
        const elim = eliminatedMap.get(p.id);
        const isRemoved = removedSet.has(p.id);
        const isInRound = state.roundParticipantIds.includes(p.id);
        return {
          id: p.id,
          nickname: p.nickname,
          isAlive: isInRound && !isRemoved && !elim,
          isConnected: !isRemoved && !disconnectedSet.has(p.id),
          isRemoved,
          totalScore: state.scores[p.id] ?? 0,
          roundScore: state.roundScores[p.id] ?? 0,
          eliminationOrder: elim?.order ?? null,
          eliminationReason: elim?.reason ?? null,
        };
      });

      const activeChallenge = state.activeChallenge
        ? {
            word: state.activeChallenge.word,
            wordPlayerId: state.activeChallenge.wordPlayerId,
            wordPlayerNickname: state.activeChallenge.wordPlayerNickname,
            challengerId: state.activeChallenge.challengerId,
            challengerNickname: state.activeChallenge.challengerNickname,
            votedCount: Object.keys(state.activeChallenge.votesByVoterId).length,
            eligibleCount: state.activeChallenge.eligibleVoterIds.length,
          }
        : null;

      return {
        phase: state.phase,
        round: state.round,
        roundCount: state.settings.roundCount,
        serverNow,
        phaseEndsAt: state.phaseEndsAt,
        currentTurnDurationMs: state.currentTurnDurationMs,
        startingLetter: state.startingLetter,
        requiredLetter: state.requiredLetter,
        currentTurnPlayerId: state.currentTurnPlayerId,
        players,
        chain: state.chain.slice(-WORD_CHAIN_HISTORY_LIMIT),
        totalWordCount: state.totalWordCount,
        canChallengeLastWord: state.canChallengeLastWord,
        activeChallenge,
        lastEvent: state.lastEvent,
        roundResult: state.roundResult,
        gameOver: state.gameOver,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: WordChainState, playerId: string): WordChainPrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }

      const challenge = state.activeChallenge;
      const isEligibleVoter = Boolean(
        challenge &&
        challenge.eligibleVoterIds.includes(playerId) &&
        playerId !== challenge.challengerId,
      );
      const myChallengeVote = challenge?.votesByVoterId[playerId] ?? null;
      const eligibility = getChallengeEligibility(state, playerId);

      return {
        remainingChallenges: state.remainingChallengesByPlayerId[playerId] ?? 0,
        myChallengeVote,
        isAlive: isAliveInRound(state, playerId),
        isEligibleVoter,
        canChallengeNow: eligibility.canChallenge,
        cannotChallengeReason: eligibility.reason,
      };
    },

    isFinished(state: WordChainState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WordChainState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const wordChainGame = createWordChainGame();
