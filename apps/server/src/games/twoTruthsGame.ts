import {
  ERROR_CODES,
  TWO_TRUTHS_GAME_ID,
  TWO_TRUTHS_MAX_PLAYERS,
  TWO_TRUTHS_MIN_PLAYERS,
  TWO_TRUTHS_MIN_PLAYERS_TO_CONTINUE,
  TWO_TRUTHS_REVEAL_DURATION_MS,
  twoTruthsGameActionSchema,
  twoTruthsSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type TwoTruthsGameAction,
  type TwoTruthsGamePhase,
  type TwoTruthsGamePrivateState,
  type TwoTruthsGamePublicState,
  type TwoTruthsRevealStatement,
  type TwoTruthsSettings,
  type TwoTruthsTurnReveal,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  makeOpaqueId,
  resolveNextInt,
  resolveNow,
  shuffleWith,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface TwoTruthsSubmittedTrio {
  statements: [string, string, string];
  lieIndex: 0 | 1 | 2;
}

export interface TwoTruthsTurnStatement {
  id: string;
  text: string;
  isLie: boolean;
}

export interface TwoTruthsTurn {
  authorId: string;
  authorNickname: string;
  statements: TwoTruthsTurnStatement[];
  lieStatementId: string;
}

export interface TwoTruthsGameState {
  settings: TwoTruthsSettings;
  phase: TwoTruthsGamePhase;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  submittedTrios: Record<string, TwoTruthsSubmittedTrio>;
  turns: TwoTruthsTurn[];
  turnIndex: number;
  votesByVoterId: Record<string, string>;
  reveal: TwoTruthsTurnReveal | null;
  statusMessage: string | null;
}

export function createTwoTruthsGame(
  deps: PartyPackDeps = {},
): GameModule<
  TwoTruthsGameState,
  TwoTruthsGamePublicState,
  TwoTruthsGamePrivateState,
  TwoTruthsGameAction,
  TwoTruthsSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const startVotingTurns = (state: TwoTruthsGameState, currentNow: number): TwoTruthsGameState => {
    const authors = shuffleWith(
      Object.keys(state.submittedTrios).filter((id) => !state.removedPlayerIds.includes(id)),
      nextInt,
    );

    if (authors.length === 0) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        turns: [],
        turnIndex: 0,
        statusMessage: 'Kimse ifade göndermediği için oyun sona erdi.',
      };
    }

    const turns: TwoTruthsTurn[] = authors.map((authorId) => {
      const trio = state.submittedTrios[authorId]!;
      const rawItems = trio.statements.map((text, idx) => ({
        id: makeOpaqueId('st', nextInt),
        text,
        isLie: idx === trio.lieIndex,
      }));
      const shuffled = shuffleWith(rawItems, nextInt);
      const lieStatementId = shuffled.find((s) => s.isLie)!.id;
      return {
        authorId,
        authorNickname: getNickname(state.players, authorId),
        statements: shuffled,
        lieStatementId,
      };
    });

    return {
      ...state,
      phase: 'VOTING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.votingDurationSeconds * 1_000,
      turns,
      turnIndex: 0,
      votesByVoterId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const finalizeVotingTurn = (
    state: TwoTruthsGameState,
    currentNow: number,
  ): TwoTruthsGameState => {
    const turn = state.turns[state.turnIndex];
    if (!turn) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
      };
    }

    const nextScores = { ...state.scores };
    const roundPointsByPlayerId: Record<string, number> = {};
    let fooledCount = 0;

    for (const [voterId, statementId] of Object.entries(state.votesByVoterId)) {
      if (voterId === turn.authorId || state.removedPlayerIds.includes(voterId)) {
        continue;
      }
      if (statementId === turn.lieStatementId) {
        nextScores[voterId] = (nextScores[voterId] ?? 0) + 2;
        roundPointsByPlayerId[voterId] = (roundPointsByPlayerId[voterId] ?? 0) + 2;
      } else {
        fooledCount += 1;
        nextScores[turn.authorId] = (nextScores[turn.authorId] ?? 0) + 1;
        roundPointsByPlayerId[turn.authorId] = (roundPointsByPlayerId[turn.authorId] ?? 0) + 1;
      }
    }

    const revealStatements: TwoTruthsRevealStatement[] = turn.statements.map((st) => {
      const voterIds = Object.entries(state.votesByVoterId)
        .filter(
          ([vid, sid]) =>
            sid === st.id && vid !== turn.authorId && !state.removedPlayerIds.includes(vid),
        )
        .map(([vid]) => vid);
      return {
        id: st.id,
        text: st.text,
        isLie: st.isLie,
        voterIds,
        voterNicknames: voterIds.map((vid) => getNickname(state.players, vid)),
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + TWO_TRUTHS_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        authorId: turn.authorId,
        authorNickname: turn.authorNickname,
        lieStatementId: turn.lieStatementId,
        statements: revealStatements,
        fooledCount,
        roundPointsByPlayerId,
      },
      statusMessage:
        fooledCount > 0
          ? `${turn.authorNickname} ${fooledCount} kişiyi kandırdı!`
          : 'Yalan ortaya çıktı!',
    };
  };

  const advanceTurnOrFinish = (
    state: TwoTruthsGameState,
    currentNow: number,
  ): TwoTruthsGameState => {
    const nextTurnIndex = state.turnIndex + 1;
    if (nextTurnIndex >= state.turns.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Tüm yalanlar ortaya çıktı! İşte puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'VOTING',
      turnIndex: nextTurnIndex,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.votingDurationSeconds * 1_000,
      votesByVoterId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeAdvanceFromWriting = (
    state: TwoTruthsGameState,
    currentNow: number,
  ): TwoTruthsGameState => {
    if (state.phase !== 'WRITING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    const allSubmitted = connectedActive.every((p) => state.submittedTrios[p.id] !== undefined);
    if (!allSubmitted) {
      return state;
    }
    return startVotingTurns(state, currentNow);
  };

  const maybeAdvanceFromVoting = (
    state: TwoTruthsGameState,
    currentNow: number,
  ): TwoTruthsGameState => {
    if (state.phase !== 'VOTING') {
      return state;
    }
    const turn = state.turns[state.turnIndex];
    if (!turn) {
      return state;
    }
    const nonRemovedVoters = state.players.filter(
      (p) => !state.removedPlayerIds.includes(p.id) && p.id !== turn.authorId,
    );
    if (nonRemovedVoters.length === 0) {
      return finalizeVotingTurn(state, currentNow);
    }
    const connectedVoters = nonRemovedVoters.filter(
      (p) => !state.disconnectedPlayerIds.includes(p.id),
    );
    if (connectedVoters.length === 0) {
      return state;
    }
    const allVoted = connectedVoters.every((p) => state.votesByVoterId[p.id] !== undefined);
    if (!allVoted) {
      return state;
    }
    return finalizeVotingTurn(state, currentNow);
  };

  return {
    id: TWO_TRUTHS_GAME_ID,
    name: 'Bir Yalan',
    description:
      'Kendin hakkında 2 doğru, 1 yalan yaz! Diğerlerinin yalanını bul (+2), kendi yalanınla kandır (+1).',
    minPlayers: TWO_TRUTHS_MIN_PLAYERS,
    maxPlayers: TWO_TRUTHS_MAX_PLAYERS,
    minPlayersToContinue: TWO_TRUTHS_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: twoTruthsGameActionSchema,
    settingsSchema: twoTruthsSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<TwoTruthsSettings>,
    ): TwoTruthsGameState {
      const settings = twoTruthsSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'WRITING',
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.writingDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        submittedTrios: {},
        turns: [],
        turnIndex: 0,
        votesByVoterId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: TwoTruthsGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<TwoTruthsGameState> {
      const parsed = twoTruthsGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SUBMIT_TRIO') {
        if (state.phase !== 'WRITING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İfadeler yalnızca yazma aşamasında gönderilebilir.',
          };
        }
        if (state.submittedTrios[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Üçlünü zaten gönderdin.',
          };
        }

        const nextState: TwoTruthsGameState = {
          ...state,
          clockMs: currentNow,
          submittedTrios: {
            ...state.submittedTrios,
            [playerId]: {
              statements: action.statements,
              lieIndex: action.lieIndex,
            },
          },
        };
        return { ok: true, state: maybeAdvanceFromWriting(nextState, currentNow) };
      }

      if (action.type === 'VOTE_LIE') {
        if (state.phase !== 'VOTING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda yalan oylaması yapılmıyor.',
          };
        }
        const turn = state.turns[state.turnIndex]!;
        if (playerId === turn.authorId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kendi ifadelerin için oy kullanamazsın.',
          };
        }
        if (!turn.statements.some((s) => s.id === action.statementId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Geçersiz ifade seçimi.',
          };
        }

        const nextState: TwoTruthsGameState = {
          ...state,
          clockMs: currentNow,
          votesByVoterId: {
            ...state.votesByVoterId,
            [playerId]: action.statementId,
          },
        };
        return { ok: true, state: maybeAdvanceFromVoting(nextState, currentNow) };
      }

      if (state.phase !== 'REVEAL') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sonraki kişiye yalnızca sonuç ekranında geçilebilir.',
        };
      }

      const expectedHostId = context?.hostPlayerId ?? state.hostPlayerId;
      if (playerId !== expectedHostId) {
        return {
          ok: false,
          code: ERROR_CODES.NOT_HOST,
          message: 'Sonraki kişiye yalnızca oda kurucusu geçebilir.',
        };
      }

      return { ok: true, state: advanceTurnOrFinish(state, currentNow) };
    },

    onTick(state: TwoTruthsGameState, dtMs: number): TwoTruthsGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'WRITING') {
        return startVotingTurns(state, nextNow);
      }
      if (state.phase === 'VOTING') {
        return finalizeVotingTurn(state, nextNow);
      }
      return advanceTurnOrFinish(state, nextNow);
    },

    onPlayerLeave(
      state: TwoTruthsGameState,
      playerId: string,
      permanent = false,
    ): TwoTruthsGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: TwoTruthsGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (updated.phase === 'WRITING') {
        return maybeAdvanceFromWriting(updated, currentNow);
      }
      if (updated.phase === 'VOTING') {
        return maybeAdvanceFromVoting(updated, currentNow);
      }
      return updated;
    },

    onPlayerReturn(state: TwoTruthsGameState, playerId: string): TwoTruthsGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: TwoTruthsGameState): TwoTruthsGamePublicState {
      const activeConnected = getConnectedActivePlayers(state);
      const turn = state.turns[state.turnIndex] ?? null;
      const connectedVoters = turn ? activeConnected.filter((p) => p.id !== turn.authorId) : [];
      const votedCount = connectedVoters.filter(
        (p) => state.votesByVoterId[p.id] !== undefined,
      ).length;

      return {
        phase: state.phase,
        turnIndex: state.turnIndex,
        totalTurns: state.turns.length,
        currentAuthorId: turn ? turn.authorId : null,
        currentAuthorNickname: turn ? turn.authorNickname : null,
        statements:
          state.phase === 'VOTING' && turn
            ? turn.statements.map((s) => ({ id: s.id, text: s.text }))
            : [],
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount: activeConnected.filter((p) => state.submittedTrios[p.id] !== undefined)
          .length,
        totalActiveCount: activeConnected.length,
        votedCount,
        totalVoters: connectedVoters.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: TwoTruthsGameState, playerId: string): TwoTruthsGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const trio = state.submittedTrios[playerId] ?? null;
      const turn = state.turns[state.turnIndex] ?? null;
      return {
        hasSubmittedTrio: trio !== null,
        myStatements: trio ? [...trio.statements] : null,
        myLieIndex: trio ? trio.lieIndex : null,
        isCurrentAuthor: turn ? turn.authorId === playerId : false,
        myVotedStatementId: state.votesByVoterId[playerId] ?? null,
      };
    },

    isFinished(state: TwoTruthsGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: TwoTruthsGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const twoTruthsGame = createTwoTruthsGame();
