import {
  CLOSEST_GAME_ID,
  CLOSEST_MAX_PLAYERS,
  CLOSEST_MIN_PLAYERS,
  CLOSEST_MIN_PLAYERS_TO_CONTINUE,
  CLOSEST_QUESTIONS,
  CLOSEST_REVEAL_DURATION_MS,
  closestGameActionSchema,
  closestSettingsSchema,
  ERROR_CODES,
  type ClosestGameAction,
  type ClosestGamePhase,
  type ClosestGamePrivateState,
  type ClosestGamePublicState,
  type ClosestQuestion,
  type ClosestRevealSlot,
  type ClosestRoundReveal,
  type ClosestSettings,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  makeOpaqueId,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface ClosestGameDeps extends PartyPackDeps {
  questions?: readonly ClosestQuestion[];
}

export interface ClosestSlot {
  id: string;
  value: number;
  ownerIds: string[];
}

export interface ClosestGameState {
  settings: ClosestSettings;
  phase: ClosestGamePhase;
  roundIndex: number;
  questions: ClosestQuestion[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  guessesByPlayerId: Record<string, number>;
  slots: ClosestSlot[];
  votesByVoterId: Record<string, string>;
  reveal: ClosestRoundReveal | null;
  statusMessage: string | null;
}

export function createClosestGame(
  deps: ClosestGameDeps = {},
): GameModule<
  ClosestGameState,
  ClosestGamePublicState,
  ClosestGamePrivateState,
  ClosestGameAction,
  ClosestSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.questions && deps.questions.length > 0 ? deps.questions : CLOSEST_QUESTIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const transitionToVotingOrEmptyReveal = (
    state: ClosestGameState,
    currentNow: number,
  ): ClosestGameState => {
    const question = state.questions[state.roundIndex]!;
    const grouped = new Map<number, string[]>();

    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const guess = state.guessesByPlayerId[player.id];
      if (guess === undefined) {
        continue;
      }
      const list = grouped.get(guess) ?? [];
      list.push(player.id);
      grouped.set(guess, list);
    }

    if (grouped.size === 0) {
      return {
        ...state,
        phase: 'REVEAL',
        clockMs: currentNow,
        phaseEndsAt: currentNow + CLOSEST_REVEAL_DURATION_MS,
        slots: [],
        votesByVoterId: {},
        reveal: {
          correctAnswer: question.answer,
          unit: question.unit,
          slots: [],
          roundPointsByPlayerId: {},
        },
        statusMessage: 'Kimse sayı tahmini girmediği için bu turdan puan alınamadı.',
      };
    }

    const sortedValues = Array.from(grouped.keys()).sort((a, b) => a - b);
    const slots: ClosestSlot[] = sortedValues.map((value) => ({
      id: makeOpaqueId('slot', nextInt),
      value,
      ownerIds: grouped.get(value)!,
    }));

    return {
      ...state,
      phase: 'VOTING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.voteDurationSeconds * 1_000,
      slots,
      votesByVoterId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const finalizeVotingRound = (state: ClosestGameState, currentNow: number): ClosestGameState => {
    const question = state.questions[state.roundIndex]!;
    const nextScores = { ...state.scores };
    const roundPointsByPlayerId: Record<string, number> = {};

    const normalizedDiff = (val: number): number =>
      Math.round(Math.abs(val - question.answer) * 1_000_000) / 1_000_000;

    const minDiff =
      state.slots.length > 0 ? Math.min(...state.slots.map((s) => normalizedDiff(s.value))) : 0;

    const revealSlots: ClosestRevealSlot[] = state.slots.map((slot) => {
      const diff = normalizedDiff(slot.value);
      const isClosest = diff === minDiff;
      const voterIds = Object.entries(state.votesByVoterId)
        .filter(([, sid]) => sid === slot.id)
        .map(([vid]) => vid);

      if (isClosest) {
        for (const ownerId of slot.ownerIds) {
          nextScores[ownerId] = (nextScores[ownerId] ?? 0) + 3;
          roundPointsByPlayerId[ownerId] = (roundPointsByPlayerId[ownerId] ?? 0) + 3;
        }
        for (const voterId of voterIds) {
          nextScores[voterId] = (nextScores[voterId] ?? 0) + 2;
          roundPointsByPlayerId[voterId] = (roundPointsByPlayerId[voterId] ?? 0) + 2;
        }
      }

      return {
        id: slot.id,
        value: slot.value,
        diff,
        isClosest,
        ownerIds: [...slot.ownerIds],
        ownerNicknames: slot.ownerIds.map((oid) => getNickname(state.players, oid)),
        voterIds,
        voterNicknames: voterIds.map((vid) => getNickname(state.players, vid)),
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + CLOSEST_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        correctAnswer: question.answer,
        unit: question.unit,
        slots: revealSlots,
        roundPointsByPlayerId,
      },
      statusMessage: `Doğru cevap: ${question.answer} ${question.unit}!`,
    };
  };

  const advanceRoundOrFinish = (state: ClosestGameState, currentNow: number): ClosestGameState => {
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
      phase: 'GUESSING',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.guessDurationSeconds * 1_000,
      guessesByPlayerId: {},
      slots: [],
      votesByVoterId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishGuessingEarly = (
    state: ClosestGameState,
    currentNow: number,
  ): ClosestGameState => {
    if (state.phase !== 'GUESSING') {
      return state;
    }
    const activeConnected = getConnectedActivePlayers(state);
    if (activeConnected.length === 0) {
      return state;
    }
    if (!activeConnected.every((p) => state.guessesByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return transitionToVotingOrEmptyReveal(state, currentNow);
  };

  const maybeFinishVotingEarly = (
    state: ClosestGameState,
    currentNow: number,
  ): ClosestGameState => {
    if (state.phase !== 'VOTING') {
      return state;
    }
    const activeConnected = getConnectedActivePlayers(state);
    if (activeConnected.length === 0) {
      return state;
    }
    if (!activeConnected.every((p) => state.votesByVoterId[p.id] !== undefined)) {
      return state;
    }
    return finalizeVotingRound(state, currentNow);
  };

  return {
    id: CLOSEST_GAME_ID,
    name: 'Kıl Payı',
    description:
      'Sayısal soruya en yakın tahmini yap (+3) ve sayı doğrusundaki en yakın cevaba oy ver (+2)!',
    minPlayers: CLOSEST_MIN_PLAYERS,
    maxPlayers: CLOSEST_MAX_PLAYERS,
    minPlayersToContinue: CLOSEST_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: closestGameActionSchema,
    settingsSchema: closestSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<ClosestSettings>,
    ): ClosestGameState {
      const settings = closestSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const questions = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'GUESSING',
        roundIndex: 0,
        questions,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.guessDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        guessesByPlayerId: {},
        slots: [],
        votesByVoterId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: ClosestGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<ClosestGameState> {
      const parsed = closestGameActionSchema.safeParse(rawAction);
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
            message: 'Sayı tahmini yalnızca tahmin aşamasında gönderilebilir.',
          };
        }
        if (state.guessesByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turdaki tahminini zaten gönderdin.',
          };
        }

        const nextState: ClosestGameState = {
          ...state,
          clockMs: currentNow,
          guessesByPlayerId: {
            ...state.guessesByPlayerId,
            [playerId]: action.value,
          },
        };
        return { ok: true, state: maybeFinishGuessingEarly(nextState, currentNow) };
      }

      if (action.type === 'VOTE_SLOT') {
        if (state.phase !== 'VOTING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda oylama aşamasında değiliz.',
          };
        }
        if (!state.slots.some((s) => s.id === action.slotId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Geçersiz tahmin seçimi.',
          };
        }

        const nextState: ClosestGameState = {
          ...state,
          clockMs: currentNow,
          votesByVoterId: {
            ...state.votesByVoterId,
            [playerId]: action.slotId,
          },
        };
        return { ok: true, state: maybeFinishVotingEarly(nextState, currentNow) };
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

    onTick(state: ClosestGameState, dtMs: number): ClosestGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'GUESSING') {
        return transitionToVotingOrEmptyReveal(state, nextNow);
      }
      if (state.phase === 'VOTING') {
        return finalizeVotingRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: ClosestGameState, playerId: string, permanent = false): ClosestGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: ClosestGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (updated.phase === 'GUESSING') {
        return maybeFinishGuessingEarly(updated, currentNow);
      }
      if (updated.phase === 'VOTING') {
        return maybeFinishVotingEarly(updated, currentNow);
      }
      return updated;
    },

    onPlayerReturn(state: ClosestGameState, playerId: string): ClosestGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: ClosestGameState): ClosestGamePublicState {
      const question = state.questions[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.questions.length,
        question: question.question,
        unit: question.unit,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount: activeConnected.filter((p) => state.guessesByPlayerId[p.id] !== undefined)
          .length,
        votedCount: activeConnected.filter((p) => state.votesByVoterId[p.id] !== undefined).length,
        totalActiveCount: activeConnected.length,
        slots:
          state.phase === 'VOTING' ? state.slots.map((s) => ({ id: s.id, value: s.value })) : [],
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: ClosestGameState, playerId: string): ClosestGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const myGuess = state.guessesByPlayerId[playerId] ?? null;
      const ownSlot = state.slots.find((s) => s.ownerIds.includes(playerId)) ?? null;
      const myVote = state.votesByVoterId[playerId] ?? null;

      return {
        myGuess,
        hasSubmittedGuess: myGuess !== null,
        ownSlotId: ownSlot ? ownSlot.id : null,
        myVotedSlotId: myVote,
        hasVoted: myVote !== null,
      };
    },

    isFinished(state: ClosestGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: ClosestGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const closestGame = createClosestGame();
