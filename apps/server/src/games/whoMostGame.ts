import {
  ERROR_CODES,
  WHO_MOST_GAME_ID,
  WHO_MOST_MAX_PLAYERS,
  WHO_MOST_MIN_PLAYERS,
  WHO_MOST_MIN_PLAYERS_TO_CONTINUE,
  WHO_MOST_QUESTIONS,
  WHO_MOST_REVEAL_DURATION_MS,
  whoMostGameActionSchema,
  whoMostSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WhoMostGameAction,
  type WhoMostGamePhase,
  type WhoMostGamePrivateState,
  type WhoMostGamePublicState,
  type WhoMostQuestion,
  type WhoMostRoundReveal,
  type WhoMostSettings,
  type WhoMostTitleAward,
  type WhoMostVoteCount,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface WhoMostGameDeps extends PartyPackDeps {
  questions?: readonly WhoMostQuestion[];
}

export interface WhoMostSubmission {
  voteTargetId: string;
  predictedWinnerId: string;
}

export interface WhoMostGameState {
  settings: WhoMostSettings;
  phase: WhoMostGamePhase;
  roundIndex: number;
  questions: WhoMostQuestion[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  submissionsByPlayerId: Record<string, WhoMostSubmission>;
  reveal: WhoMostRoundReveal | null;
  awards: WhoMostTitleAward[];
  statusMessage: string | null;
}

export function createWhoMostGame(
  deps: WhoMostGameDeps = {},
): GameModule<
  WhoMostGameState,
  WhoMostGamePublicState,
  WhoMostGamePrivateState,
  WhoMostGameAction,
  WhoMostSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.questions && deps.questions.length > 0 ? deps.questions : WHO_MOST_QUESTIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeVotingRound = (state: WhoMostGameState, currentNow: number): WhoMostGameState => {
    const q = state.questions[state.roundIndex]!;
    const countsById = new Map<string, number>();
    for (const p of state.players) {
      countsById.set(p.id, 0);
    }

    for (const [voterId, sub] of Object.entries(state.submissionsByPlayerId)) {
      if (state.removedPlayerIds.includes(voterId)) continue;
      countsById.set(sub.voteTargetId, (countsById.get(sub.voteTargetId) ?? 0) + 1);
    }

    const voteCounts: WhoMostVoteCount[] = state.players
      .filter((p) => !state.removedPlayerIds.includes(p.id))
      .map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        count: countsById.get(p.id) ?? 0,
      }))
      .sort((a, b) => b.count - a.count);

    const maxVotes = Math.max(0, ...voteCounts.map((vc) => vc.count));
    const winnerIds =
      maxVotes > 0 ? voteCounts.filter((vc) => vc.count === maxVotes).map((vc) => vc.playerId) : [];
    const winnerNicknames = winnerIds.map((id) => getNickname(state.players, id));

    const nextScores = { ...state.scores };
    const correctPredictorIds: string[] = [];
    for (const [voterId, sub] of Object.entries(state.submissionsByPlayerId)) {
      if (state.removedPlayerIds.includes(voterId)) continue;
      if (winnerIds.includes(sub.predictedWinnerId)) {
        nextScores[voterId] = (nextScores[voterId] ?? 0) + 1;
        correctPredictorIds.push(voterId);
      }
    }

    const nextAwards =
      winnerIds.length > 0
        ? [
            ...state.awards,
            {
              roundIndex: state.roundIndex,
              question: q.question,
              title: q.title,
              winnerIds,
              winnerNicknames,
            },
          ]
        : state.awards;

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + WHO_MOST_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        voteCounts,
        winnerIds,
        winnerNicknames,
        title: q.title,
        correctPredictorIds,
        correctPredictorNicknames: correctPredictorIds.map((id) => getNickname(state.players, id)),
      },
      awards: nextAwards,
      statusMessage:
        winnerNicknames.length > 0
          ? `"${q.title}" unvanı: ${winnerNicknames.join(', ')}!`
          : 'Oy kullanılmadığı için unvan verilmedi.',
    };
  };

  const advanceRoundOrFinish = (state: WhoMostGameState, currentNow: number): WhoMostGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.questions.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Kim Daha? bitti! İşte puanlar ve kazanılan unvanlar.',
      };
    }

    return {
      ...state,
      phase: 'VOTING',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.voteDurationSeconds * 1_000,
      submissionsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishVotingEarly = (
    state: WhoMostGameState,
    currentNow: number,
  ): WhoMostGameState => {
    if (state.phase !== 'VOTING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.submissionsByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return finalizeVotingRound(state, currentNow);
  };

  return {
    id: WHO_MOST_GAME_ID,
    name: 'Kim Daha?',
    description:
      'Masadan birini gizlice seç ve çoğunluğun kimi seçeceğini tahmin et! Doğru tahmin +1, seçilen unvanı alır.',
    minPlayers: WHO_MOST_MIN_PLAYERS,
    maxPlayers: WHO_MOST_MAX_PLAYERS,
    minPlayersToContinue: WHO_MOST_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: whoMostGameActionSchema,
    settingsSchema: whoMostSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<WhoMostSettings>,
    ): WhoMostGameState {
      const settings = whoMostSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const questions = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'VOTING',
        roundIndex: 0,
        questions,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.voteDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        submissionsByPlayerId: {},
        reveal: null,
        awards: [],
        statusMessage: null,
      };
    },

    handleAction(
      state: WhoMostGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<WhoMostGameState> {
      const parsed = whoMostGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SUBMIT_VOTE') {
        if (state.phase !== 'VOTING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Oylama yalnızca oylama aşamasında yapılabilir.',
          };
        }

        const isValidTarget = (targetId: string) =>
          state.players.some((p) => p.id === targetId && !state.removedPlayerIds.includes(p.id));
        if (!isValidTarget(action.voteTargetId) || !isValidTarget(action.predictedWinnerId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Seçilen oyuncu odada bulunamadı.',
          };
        }

        const nextState: WhoMostGameState = {
          ...state,
          clockMs: currentNow,
          submissionsByPlayerId: {
            ...state.submissionsByPlayerId,
            [playerId]: {
              voteTargetId: action.voteTargetId,
              predictedWinnerId: action.predictedWinnerId,
            },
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

    onTick(state: WhoMostGameState, dtMs: number): WhoMostGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'VOTING') {
        return finalizeVotingRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: WhoMostGameState, playerId: string, permanent = false): WhoMostGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: WhoMostGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
      return maybeFinishVotingEarly(updated, currentNow);
    },

    onPlayerReturn(state: WhoMostGameState, playerId: string): WhoMostGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: WhoMostGameState): WhoMostGamePublicState {
      const q = state.questions[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.questions.length,
        question: q.question,
        title: q.title,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount: activeConnected.filter(
          (p) => state.submissionsByPlayerId[p.id] !== undefined,
        ).length,
        totalActiveCount: activeConnected.length,
        reveal: state.reveal,
        awards: state.awards,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: WhoMostGameState, playerId: string): WhoMostGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const sub = state.submissionsByPlayerId[playerId] ?? null;
      return {
        myVoteTargetId: sub ? sub.voteTargetId : null,
        myPredictedWinnerId: sub ? sub.predictedWinnerId : null,
        hasSubmitted: sub !== null,
      };
    },

    isFinished(state: WhoMostGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WhoMostGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const whoMostGame = createWhoMostGame();
