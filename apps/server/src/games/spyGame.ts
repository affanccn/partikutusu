import crypto from 'node:crypto';
import {
  ERROR_CODES,
  SPY_GAME_ID,
  SPY_GUESS_DURATION_MS,
  SPY_LOCATIONS,
  SPY_ROLE_REVEAL_MS,
  SPY_VOTE_LOCK_MS,
  spyGameActionSchema,
  spyGameSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type SpyGameAction,
  type SpyGamePhase,
  type SpyGamePrivateState,
  type SpyGamePublicPlayer,
  type SpyGamePublicState,
  type SpyGameSettings,
  type SpyRoundResult,
  type SpyVoteEntry,
  buildStandingsFromScores,
} from '@parti/shared';

export interface SpyGameDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  now?: () => number;
}

export interface SpyGameState {
  settings: SpyGameSettings;
  phase: SpyGamePhase;
  currentRound: number;
  totalRounds: number;
  clockMs: number;
  phaseEndsAt: number | null;
  voteLockEndsAt: number | null;
  savedQuestionRemainingMs: number;
  players: GamePlayerInfo[];
  scores: Record<string, number>;
  disconnectedPlayerIds: string[];
  removedPlayerIds: string[];
  caughtSpyIds: string[];
  spyIds: string[];
  location: string;
  currentQuestionerId: string | null;
  currentAnswererId: string | null;
  disallowedTargetIdForQuestioner: string | null;
  voteCallUsedByPlayerId: string[];
  votesByVoterId: Record<string, string>;
  guessingSpyId: string | null;
  roundResult: SpyRoundResult | null;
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

export function createSpyGame(
  deps: SpyGameDeps = {},
): GameModule<
  SpyGameState,
  SpyGamePublicState,
  SpyGamePrivateState,
  SpyGameAction,
  SpyGameSettings
> {
  const nextInt = deps.nextInt ?? defaultNextInt;
  const now = deps.now ?? (() => Date.now());

  const getActivePlayers = (state: SpyGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) =>
        !state.removedPlayerIds.includes(p.id) &&
        !state.disconnectedPlayerIds.includes(p.id) &&
        !state.caughtSpyIds.includes(p.id),
    );

  const isPlayerInRound = (state: SpyGameState, playerId: string): boolean =>
    state.players.some((p) => p.id === playerId) &&
    !state.removedPlayerIds.includes(playerId) &&
    !state.caughtSpyIds.includes(playerId);

  const findNextQuestionerId = (
    state: SpyGameState,
    afterPlayerId: string | null,
  ): string | null => {
    const active = getActivePlayers(state);
    if (active.length === 0) {
      return null;
    }
    if (!afterPlayerId) {
      return active[0]!.id;
    }
    const allIds = state.players.map((p) => p.id);
    const startIdx = allIds.indexOf(afterPlayerId);
    if (startIdx === -1) {
      return active[0]!.id;
    }
    for (let offset = 1; offset <= allIds.length; offset += 1) {
      const candidateId = allIds[(startIdx + offset) % allIds.length]!;
      if (active.some((p) => p.id === candidateId)) {
        return candidateId;
      }
    }
    return active[0]!.id;
  };

  const setupRound = (
    players: GamePlayerInfo[],
    settings: SpyGameSettings,
    scores: Record<string, number>,
    roundNumber: number,
    removedPlayerIds: string[],
    disconnectedPlayerIds: string[],
    currentNow: number,
  ): SpyGameState => {
    const eligiblePool = players.filter((p) => !removedPlayerIds.includes(p.id));
    const connectedEligible = eligiblePool.filter((p) => !disconnectedPlayerIds.includes(p.id));
    const spyPool = connectedEligible.length >= 3 ? connectedEligible : eligiblePool;

    const effectiveSpyCount = Math.min(
      settings.spyCount === 2 && spyPool.length >= 9 ? 2 : 1,
      Math.max(1, spyPool.length - 1),
    );

    const shuffledForSpies = shuffle(spyPool, nextInt);
    const spyIds = shuffledForSpies.slice(0, effectiveSpyCount).map((p) => p.id);

    const locationIndex = nextInt(0, SPY_LOCATIONS.length - 1);
    const location = SPY_LOCATIONS[locationIndex]!;

    const starterPool = connectedEligible.length > 0 ? connectedEligible : eligiblePool;
    const starterIndex = nextInt(0, Math.max(0, starterPool.length - 1));
    const currentQuestionerId = starterPool[starterIndex]?.id ?? null;

    return {
      settings,
      phase: 'ROLE_REVEAL',
      currentRound: roundNumber,
      totalRounds: settings.roundCount,
      clockMs: currentNow,
      phaseEndsAt: currentNow + SPY_ROLE_REVEAL_MS,
      voteLockEndsAt: null,
      savedQuestionRemainingMs: settings.questionDurationMinutes * 60_000,
      players,
      scores,
      disconnectedPlayerIds,
      removedPlayerIds,
      caughtSpyIds: [],
      spyIds,
      location,
      currentQuestionerId,
      currentAnswererId: null,
      disallowedTargetIdForQuestioner: null,
      voteCallUsedByPlayerId: [],
      votesByVoterId: {},
      guessingSpyId: null,
      roundResult: null,
      statusMessage: null,
    };
  };

  const buildVoteEntries = (state: SpyGameState): SpyVoteEntry[] => {
    const nicknameById = new Map(state.players.map((p) => [p.id, p.nickname]));
    return Object.entries(state.votesByVoterId).map(([voterId, targetId]) => ({
      voterId,
      voterNickname: nicknameById.get(voterId) ?? 'Bilinmeyen',
      targetId,
      targetNickname: nicknameById.get(targetId) ?? 'Bilinmeyen',
    }));
  };

  const finishRound = (
    state: SpyGameState,
    winner: 'spies' | 'citizens',
    spyPoints: number,
    reason: string,
    currentNow: number,
  ): SpyGameState => {
    const nextScores = { ...state.scores };
    const roundPointsByPlayerId: Record<string, number> = {};

    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        roundPointsByPlayerId[player.id] = 0;
        continue;
      }

      const isSpy = state.spyIds.includes(player.id);
      const earned = winner === 'spies' ? (isSpy ? spyPoints : 0) : !isSpy ? 1 : 0;
      roundPointsByPlayerId[player.id] = earned;
      nextScores[player.id] = (nextScores[player.id] ?? 0) + earned;
    }

    return {
      ...state,
      phase: 'ROUND_RESULT',
      clockMs: currentNow,
      phaseEndsAt: null,
      voteLockEndsAt: null,
      guessingSpyId: null,
      scores: nextScores,
      statusMessage: reason,
      roundResult: {
        winner,
        reason,
        location: state.location,
        spyIds: [...state.spyIds],
        votes: buildVoteEntries(state),
        roundPointsByPlayerId,
      },
    };
  };

  const handleWrongSpyGuess = (
    state: SpyGameState,
    reasonPrefix: string,
    currentNow: number,
  ): SpyGameState => {
    const caughtId = state.guessingSpyId;
    const nextCaughtSpyIds =
      caughtId && !state.caughtSpyIds.includes(caughtId)
        ? [...state.caughtSpyIds, caughtId]
        : state.caughtSpyIds;

    const remainingSpies = state.spyIds.filter(
      (id) => !nextCaughtSpyIds.includes(id) && !state.removedPlayerIds.includes(id),
    );

    if (remainingSpies.length === 0) {
      return finishRound(
        {
          ...state,
          caughtSpyIds: nextCaughtSpyIds,
        },
        'citizens',
        0,
        `${reasonPrefix} Ajanlar yakalandı, ajan olmayanlar kazandı!`,
        currentNow,
      );
    }

    const caughtNickname = state.players.find((p) => p.id === caughtId)?.nickname ?? 'Bir ajan';
    const nextStateBase: SpyGameState = {
      ...state,
      phase: 'QUESTIONING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + Math.max(60_000, state.savedQuestionRemainingMs),
      voteLockEndsAt: null,
      caughtSpyIds: nextCaughtSpyIds,
      guessingSpyId: null,
      votesByVoterId: {},
      disallowedTargetIdForQuestioner: null,
      statusMessage: `${reasonPrefix} ${caughtNickname} elendi, ancak oyunda başka bir ajan daha var!`,
    };

    const nextQuestionerId =
      nextStateBase.currentQuestionerId &&
      getActivePlayers(nextStateBase).some((p) => p.id === nextStateBase.currentQuestionerId)
        ? nextStateBase.currentQuestionerId
        : findNextQuestionerId(nextStateBase, nextStateBase.currentQuestionerId);

    return {
      ...nextStateBase,
      currentQuestionerId: nextQuestionerId,
    };
  };

  const resolveVoting = (state: SpyGameState, currentNow: number): SpyGameState => {
    const activeIds = new Set(getActivePlayers(state).map((p) => p.id));
    const tally = new Map<string, number>();

    for (const [voterId, targetId] of Object.entries(state.votesByVoterId)) {
      if (!activeIds.has(voterId)) {
        continue;
      }
      if (state.removedPlayerIds.includes(targetId) || state.caughtSpyIds.includes(targetId)) {
        continue;
      }
      tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
    }

    if (tally.size === 0) {
      return finishRound(
        state,
        'spies',
        2,
        'Oylamada hiç oy kullanılmadığı için ajanlar kazandı!',
        currentNow,
      );
    }

    let highestCount = 0;
    let topTargets: string[] = [];
    for (const [targetId, count] of tally.entries()) {
      if (count > highestCount) {
        highestCount = count;
        topTargets = [targetId];
      } else if (count === highestCount) {
        topTargets.push(targetId);
      }
    }

    if (topTargets.length !== 1) {
      return finishRound(
        state,
        'spies',
        2,
        'Oylamada beraberlik çıktığı için ajanlar kazandı!',
        currentNow,
      );
    }

    const suspectedId = topTargets[0]!;
    const suspectedNickname =
      state.players.find((p) => p.id === suspectedId)?.nickname ?? 'Seçilen oyuncu';

    if (!state.spyIds.includes(suspectedId)) {
      return finishRound(
        state,
        'spies',
        2,
        `${suspectedNickname} ajan değildi! Yanlış suçlama nedeniyle ajanlar kazandı.`,
        currentNow,
      );
    }

    return {
      ...state,
      phase: 'GUESS',
      clockMs: currentNow,
      phaseEndsAt: currentNow + SPY_GUESS_DURATION_MS,
      voteLockEndsAt: null,
      guessingSpyId: suspectedId,
      statusMessage: `${suspectedNickname} ajan çıktı! Mekanı tahmin etmesi için 20 saniyesi var.`,
    };
  };

  return {
    id: SPY_GAME_ID,
    name: 'Ajan Kim?',
    description:
      'İçinizdeki ajanı soru sorarak bulun; ajan ise fark edilmeden mekanı tahmin etmeye çalışsın.',
    minPlayers: 3,
    maxPlayers: 12,
    actionSchema: spyGameActionSchema,
    settingsSchema: spyGameSettingsSchema,

    validateSettings(players: GamePlayerInfo[], settings: SpyGameSettings): string | null {
      if (settings.spyCount === 2 && players.length < 9) {
        return '2 ajan seçeneği için odada en az 9 bağlı oyuncu bulunmalıdır.';
      }
      return null;
    },

    createInitialState(
      players: GamePlayerInfo[],
      settings?: Partial<SpyGameSettings>,
    ): SpyGameState {
      const resolvedSettings = spyGameSettingsSchema.parse(settings ?? {});
      const initialScores: Record<string, number> = {};
      for (const player of players) {
        initialScores[player.id] = 0;
      }

      return setupRound(players, resolvedSettings, initialScores, 1, [], [], now());
    },

    onTick(state: SpyGameState, dtMs: number): SpyGameState {
      if (state.phaseEndsAt === null) {
        return state;
      }

      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }

      switch (state.phase) {
        case 'ROLE_REVEAL': {
          const questionDurationMs = state.settings.questionDurationMinutes * 60_000;
          return {
            ...state,
            phase: 'QUESTIONING',
            clockMs: effectiveNow,
            phaseEndsAt: effectiveNow + questionDurationMs,
            voteLockEndsAt: effectiveNow + SPY_VOTE_LOCK_MS,
            savedQuestionRemainingMs: questionDurationMs,
            statusMessage: null,
          };
        }

        case 'QUESTIONING': {
          return {
            ...state,
            phase: 'VOTING',
            clockMs: effectiveNow,
            phaseEndsAt: effectiveNow + state.settings.voteDurationSeconds * 1_000,
            voteLockEndsAt: null,
            savedQuestionRemainingMs: 0,
            votesByVoterId: {},
            statusMessage: 'Soru süresi doldu, oylama başladı!',
          };
        }

        case 'VOTING': {
          return resolveVoting(state, effectiveNow);
        }

        case 'GUESS': {
          return handleWrongSpyGuess(state, 'Tahmin süresi doldu!', effectiveNow);
        }

        case 'ROUND_RESULT':
        case 'GAME_OVER':
          return state;
      }
    },

    handleAction(
      state: SpyGameState,
      playerId: string,
      action: SpyGameAction,
      context?: GameActionContext,
    ): GameActionResult<SpyGameState> {
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'NEXT_ROUND') {
        if (state.phase !== 'ROUND_RESULT') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki tura yalnızca tur sonucu ekranında geçilebilir.',
          };
        }

        const expectedHostId = context?.hostPlayerId ?? state.players[0]?.id;
        if (playerId !== expectedHostId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki turu yalnızca oda kurucusu başlatabilir.',
          };
        }

        if (state.currentRound >= state.totalRounds) {
          return {
            ok: true,
            state: {
              ...state,
              phase: 'GAME_OVER',
              clockMs: currentNow,
              phaseEndsAt: null,
              statusMessage: 'Oyun sona erdi!',
            },
          };
        }

        return {
          ok: true,
          state: setupRound(
            state.players,
            state.settings,
            state.scores,
            state.currentRound + 1,
            state.removedPlayerIds,
            state.disconnectedPlayerIds,
            currentNow,
          ),
        };
      }

      if (!isPlayerInRound(state, playerId) || state.disconnectedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu aşamada hamle yapamazsın.',
        };
      }

      switch (action.type) {
        case 'ASK_QUESTION': {
          if (state.phase !== 'QUESTIONING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca soru aşamasında soru sorulabilir.',
            };
          }

          if (state.currentQuestionerId !== playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an soru sorma sırası sende değil.',
            };
          }

          if (action.targetPlayerId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendine soru soramazsın.',
            };
          }

          const activePlayers = getActivePlayers(state);
          const target = activePlayers.find((p) => p.id === action.targetPlayerId);
          if (!target) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Seçilen oyuncu şu an aktif değil.',
            };
          }

          const otherActiveCount = activePlayers.filter((p) => p.id !== playerId).length;
          if (
            otherActiveCount > 1 &&
            state.disallowedTargetIdForQuestioner === action.targetPlayerId
          ) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Aynı oyuncuya arka arkaya soru soramazsın.',
            };
          }

          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              currentQuestionerId: target.id,
              currentAnswererId: target.id,
              disallowedTargetIdForQuestioner: playerId,
              statusMessage: null,
            },
          };
        }

        case 'START_VOTE': {
          if (state.phase !== 'QUESTIONING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Oylama yalnızca soru aşamasında başlatılabilir.',
            };
          }

          if (state.voteLockEndsAt !== null && currentNow < state.voteLockEndsAt) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Soru turunun ilk 30 saniyesinde oylama başlatılamaz.',
            };
          }

          if (state.voteCallUsedByPlayerId.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu turdaki oylama başlatma hakkını zaten kullandın.',
            };
          }

          const remainingQuestionMs =
            state.phaseEndsAt !== null ? Math.max(0, state.phaseEndsAt - currentNow) : 0;
          const callerName = state.players.find((p) => p.id === playerId)?.nickname ?? 'Bir oyuncu';

          return {
            ok: true,
            state: {
              ...state,
              phase: 'VOTING',
              clockMs: currentNow,
              phaseEndsAt: currentNow + state.settings.voteDurationSeconds * 1_000,
              voteLockEndsAt: null,
              savedQuestionRemainingMs: remainingQuestionMs,
              voteCallUsedByPlayerId: [...state.voteCallUsedByPlayerId, playerId],
              votesByVoterId: {},
              statusMessage: `${callerName} oylamayı başlattı!`,
            },
          };
        }

        case 'SPY_GUESS_LOCATION': {
          if (state.phase !== 'QUESTIONING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Mekan tahmini yalnızca soru aşamasında yapılabilir.',
            };
          }

          if (!state.spyIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca ajanlar mekan tahmini yapabilir.',
            };
          }

          if (!SPY_LOCATIONS.includes(action.location as (typeof SPY_LOCATIONS)[number])) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz mekan seçimi.',
            };
          }

          const spyName = state.players.find((p) => p.id === playerId)?.nickname ?? 'Ajan';
          if (action.location === state.location) {
            return {
              ok: true,
              state: finishRound(
                state,
                'spies',
                3,
                `${spyName} mekanı (${state.location}) doğru tahmin etti!`,
                currentNow,
              ),
            };
          }

          return {
            ok: true,
            state: finishRound(
              state,
              'citizens',
              0,
              `${spyName} "${action.location}" diyerek yanlış tahmin yaptı! Ajan olmayanlar kazandı.`,
              currentNow,
            ),
          };
        }

        case 'CAST_VOTE': {
          if (state.phase !== 'VOTING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an oylama aşamasında değiliz.',
            };
          }

          if (action.targetPlayerId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendine oy veremezsin.',
            };
          }

          if (!isPlayerInRound(state, action.targetPlayerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu oyuncuya oy verilemez.',
            };
          }

          const nextVotes = {
            ...state.votesByVoterId,
            [playerId]: action.targetPlayerId,
          };

          const updatedState: SpyGameState = {
            ...state,
            clockMs: currentNow,
            votesByVoterId: nextVotes,
          };

          const activePlayers = getActivePlayers(updatedState);
          const allVoted = activePlayers.every((p) => Boolean(nextVotes[p.id]));
          if (allVoted) {
            return {
              ok: true,
              state: resolveVoting(updatedState, currentNow),
            };
          }

          return {
            ok: true,
            state: updatedState,
          };
        }

        case 'SUBMIT_GUESS': {
          if (state.phase !== 'GUESS' || state.guessingSpyId !== playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an mekan tahmin etme hakkın yok.',
            };
          }

          if (!SPY_LOCATIONS.includes(action.location as (typeof SPY_LOCATIONS)[number])) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz mekan seçimi.',
            };
          }

          const spyName = state.players.find((p) => p.id === playerId)?.nickname ?? 'Ajan';
          if (action.location === state.location) {
            return {
              ok: true,
              state: finishRound(
                state,
                'spies',
                3,
                `Yakalanan ajan ${spyName} mekanı (${state.location}) doğru bildi!`,
                currentNow,
              ),
            };
          }

          return {
            ok: true,
            state: handleWrongSpyGuess(
              state,
              `${spyName} "${action.location}" diyerek yanlış tahmin yaptı.`,
              currentNow,
            ),
          };
        }
      }
    },

    onPlayerLeave(state: SpyGameState, playerId: string, permanent = false): SpyGameState {
      const currentNow = Math.max(state.clockMs, now());

      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }

        const nextDisconnected = [...state.disconnectedPlayerIds, playerId];
        const nextVotes = { ...state.votesByVoterId };
        delete nextVotes[playerId];

        let nextState: SpyGameState = {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: nextDisconnected,
          votesByVoterId: nextVotes,
        };

        if (nextState.currentQuestionerId === playerId) {
          nextState = {
            ...nextState,
            currentQuestionerId: findNextQuestionerId(nextState, playerId),
            disallowedTargetIdForQuestioner: null,
          };
        }

        if (nextState.phase === 'VOTING') {
          const activePlayers = getActivePlayers(nextState);
          if (activePlayers.length > 0 && activePlayers.every((p) => Boolean(nextVotes[p.id]))) {
            return resolveVoting(nextState, currentNow);
          }
        }

        return nextState;
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }

      const nextRemoved = [...state.removedPlayerIds, playerId];
      const nextDisconnected = state.disconnectedPlayerIds.filter((id) => id !== playerId);
      const nextVotes: Record<string, string> = {};
      for (const [voterId, targetId] of Object.entries(state.votesByVoterId)) {
        if (voterId !== playerId && targetId !== playerId) {
          nextVotes[voterId] = targetId;
        }
      }

      let nextState: SpyGameState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: nextRemoved,
        disconnectedPlayerIds: nextDisconnected,
        votesByVoterId: nextVotes,
      };

      if (nextState.phase === 'GUESS' && nextState.guessingSpyId === playerId) {
        return handleWrongSpyGuess(nextState, 'Yakalanan ajan oyundan ayrıldı.', currentNow);
      }

      const isActiveRound = state.phase !== 'ROUND_RESULT' && state.phase !== 'GAME_OVER';
      const wasActiveSpy =
        state.spyIds.includes(playerId) && !state.caughtSpyIds.includes(playerId);

      if (isActiveRound && wasActiveSpy) {
        const remainingSpies = state.spyIds.filter(
          (id) => id !== playerId && !state.caughtSpyIds.includes(id) && !nextRemoved.includes(id),
        );
        const spyName = state.players.find((p) => p.id === playerId)?.nickname ?? 'Ajan';
        if (remainingSpies.length === 0) {
          return finishRound(
            nextState,
            'citizens',
            0,
            `Ajan (${spyName}) oyundan ayrıldığı için tur iptal edildi. Ajan olmayanlar kazandı!`,
            currentNow,
          );
        }
        nextState = {
          ...nextState,
          statusMessage: `Ajan (${spyName}) oyundan ayrıldı! Kalan ajanla tur devam ediyor.`,
        };
      }

      if (nextState.currentQuestionerId === playerId) {
        nextState = {
          ...nextState,
          currentQuestionerId: findNextQuestionerId(nextState, playerId),
          disallowedTargetIdForQuestioner: null,
        };
      }

      if (nextState.phase === 'VOTING') {
        const activePlayers = getActivePlayers(nextState);
        if (activePlayers.length > 0 && activePlayers.every((p) => Boolean(nextVotes[p.id]))) {
          return resolveVoting(nextState, currentNow);
        }
      }

      return nextState;
    },

    onPlayerReturn(state: SpyGameState, playerId: string): SpyGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }

      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.filter((id) => id !== playerId);
      const nextState: SpyGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
      };

      if (
        nextState.currentQuestionerId === null &&
        !nextState.removedPlayerIds.includes(playerId)
      ) {
        return {
          ...nextState,
          currentQuestionerId: findNextQuestionerId(nextState, null),
        };
      }

      return nextState;
    },

    getPublicState(state: SpyGameState): SpyGamePublicState {
      const publicPlayers: SpyGamePublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isConnected:
          !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
        isEliminated: state.caughtSpyIds.includes(p.id),
        isRemoved: state.removedPlayerIds.includes(p.id),
        score: state.scores[p.id] ?? 0,
      }));

      const activePlayers = getActivePlayers(state);
      const activeIds = new Set(activePlayers.map((p) => p.id));
      const votedCount = Object.keys(state.votesByVoterId).filter((id) => activeIds.has(id)).length;
      const showResult = state.phase === 'ROUND_RESULT' || state.phase === 'GAME_OVER';

      return {
        phase: state.phase,
        currentRound: state.currentRound,
        totalRounds: state.totalRounds,
        phaseEndsAt: state.phaseEndsAt,
        voteLockEndsAt: state.voteLockEndsAt,
        serverNow: now(),
        players: publicPlayers,
        locations: SPY_LOCATIONS,
        currentQuestionerId: state.currentQuestionerId,
        currentAnswererId: state.currentAnswererId,
        disallowedTargetIdForQuestioner: state.disallowedTargetIdForQuestioner,
        votedCount,
        totalEligibleVoters: activePlayers.length,
        guessingSpyId: state.guessingSpyId,
        roundResult: showResult ? state.roundResult : null,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: SpyGameState, playerId: string): SpyGamePrivateState | null {
      const exists = state.players.some((p) => p.id === playerId);
      if (!exists) {
        return null;
      }

      const isSpy = state.spyIds.includes(playerId);
      return {
        isSpy,
        location: isSpy ? null : state.location,
        fellowSpyIds: isSpy ? state.spyIds.filter((id) => id !== playerId) : [],
        hasUsedVoteCall: state.voteCallUsedByPlayerId.includes(playerId),
        myVoteTargetId: state.votesByVoterId[playerId] ?? null,
      };
    },

    isFinished(state: SpyGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: SpyGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const spyGame = createSpyGame();
