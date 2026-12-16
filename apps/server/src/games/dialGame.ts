import {
  DIAL_GAME_ID,
  DIAL_MAX_PLAYERS,
  DIAL_MAX_VALUE,
  DIAL_MIN_PLAYERS,
  DIAL_MIN_PLAYERS_TO_CONTINUE,
  DIAL_MIN_VALUE,
  DIAL_PAIRS,
  DIAL_REVEAL_DURATION_MS,
  dialGameActionSchema,
  dialSettingsSchema,
  ERROR_CODES,
  type DialGameAction,
  type DialGamePhase,
  type DialGamePrivateState,
  type DialGamePublicState,
  type DialPair,
  type DialRevealGuess,
  type DialRoundReveal,
  type DialSettings,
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
  shuffleWith,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface DialGameDeps extends PartyPackDeps {
  pairs?: readonly DialPair[];
}

export interface DialGameState {
  settings: DialSettings;
  phase: DialGamePhase;
  roundIndex: number;
  narratorOrder: string[];
  pairs: DialPair[];
  targetValue: number;
  clue: string | null;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  guessesByPlayerId: Record<string, number>;
  reveal: DialRoundReveal | null;
  statusMessage: string | null;
}

export function computeDialPointsForDiff(diff: number): number {
  if (diff <= 5) return 4;
  if (diff <= 10) return 3;
  if (diff <= 20) return 2;
  if (diff <= 30) return 1;
  return 0;
}

export function createDialGame(
  deps: DialGameDeps = {},
): GameModule<
  DialGameState,
  DialGamePublicState,
  DialGamePrivateState,
  DialGameAction,
  DialSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pairPool = deps.pairs && deps.pairs.length > 0 ? deps.pairs : DIAL_PAIRS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getCurrentNarratorId = (state: DialGameState): string =>
    state.narratorOrder[state.roundIndex] ?? state.narratorOrder[0] ?? '';

  const finalizeRound = (state: DialGameState, currentNow: number): DialGameState => {
    const narratorId = getCurrentNarratorId(state);
    const nextScores = { ...state.scores };
    const guesses: DialRevealGuess[] = [];
    const guesserPoints: number[] = [];

    for (const player of state.players) {
      if (player.id === narratorId || state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const value = state.guessesByPlayerId[player.id] ?? null;
      if (value === null) {
        guesses.push({
          playerId: player.id,
          nickname: player.nickname,
          value: null,
          diff: null,
          pointsAwarded: 0,
        });
        continue;
      }
      const diff = Math.abs(value - state.targetValue);
      const pts = state.clue !== null ? computeDialPointsForDiff(diff) : 0;
      guesserPoints.push(pts);
      nextScores[player.id] = (nextScores[player.id] ?? 0) + pts;
      guesses.push({
        playerId: player.id,
        nickname: player.nickname,
        value,
        diff,
        pointsAwarded: pts,
      });
    }

    let narratorPoints = 0;
    if (state.clue !== null && guesserPoints.length > 0) {
      const avg = guesserPoints.reduce((sum, p) => sum + p, 0) / guesserPoints.length;
      narratorPoints = Math.round((avg / 2) * 10) / 10;
      nextScores[narratorId] =
        Math.round(((nextScores[narratorId] ?? 0) + narratorPoints) * 10) / 10;
    }

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + DIAL_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        targetValue: state.targetValue,
        clue: state.clue,
        guesses,
        narratorPoints,
      },
      statusMessage:
        state.clue === null
          ? 'Anlatıcı ipucu vermediği için bu turdan puan alınamadı.'
          : `Hedef ${state.targetValue}! Anlatıcı +${narratorPoints} puan kazandı.`,
    };
  };

  const advanceRoundOrFinish = (state: DialGameState, currentNow: number): DialGameState => {
    let nextRound = state.roundIndex + 1;
    while (
      nextRound < state.narratorOrder.length &&
      state.removedPlayerIds.includes(state.narratorOrder[nextRound]!)
    ) {
      nextRound += 1;
    }

    if (nextRound >= state.narratorOrder.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Herkes anlatıcı oldu! İşte final puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'CLUE',
      roundIndex: nextRound,
      targetValue: nextInt(DIAL_MIN_VALUE, DIAL_MAX_VALUE),
      clue: null,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.clueDurationSeconds * 1_000,
      guessesByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishGuessingEarly = (state: DialGameState, currentNow: number): DialGameState => {
    if (state.phase !== 'GUESSING') {
      return state;
    }
    const narratorId = getCurrentNarratorId(state);
    const connectedGuessers = getConnectedActivePlayers(state).filter((p) => p.id !== narratorId);
    if (connectedGuessers.length === 0) {
      return state;
    }
    const allLocked = connectedGuessers.every((p) => state.guessesByPlayerId[p.id] !== undefined);
    if (!allLocked) {
      return state;
    }
    return finalizeRound(state, currentNow);
  };

  return {
    id: DIAL_GAME_ID,
    name: 'Ayar',
    description:
      'İki zıt kavram arasındaki gizli noktayı tek kelimelik ipucuyla anlat, diğerleri kadranı çevirsin!',
    minPlayers: DIAL_MIN_PLAYERS,
    maxPlayers: DIAL_MAX_PLAYERS,
    minPlayersToContinue: DIAL_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: dialGameActionSchema,
    settingsSchema: dialSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<DialSettings>,
    ): DialGameState {
      const settings = dialSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const baseIds = shuffleWith(
        players.map((p) => p.id),
        nextInt,
      );
      const narratorOrder: string[] = [];
      for (let i = 0; i < settings.roundsPerPlayer; i += 1) {
        narratorOrder.push(...baseIds);
      }
      const pairs = pickUniqueItems(pairPool, narratorOrder.length, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'CLUE',
        roundIndex: 0,
        narratorOrder,
        pairs,
        targetValue: nextInt(DIAL_MIN_VALUE, DIAL_MAX_VALUE),
        clue: null,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.clueDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        guessesByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: DialGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<DialGameState> {
      const parsed = dialGameActionSchema.safeParse(rawAction);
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
      const narratorId = getCurrentNarratorId(state);

      if (action.type === 'SUBMIT_CLUE') {
        if (state.phase !== 'CLUE') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda ipucu aşamasında değiliz.',
          };
        }
        if (playerId !== narratorId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İpucunu yalnızca bu turun anlatıcısı yazabilir.',
          };
        }

        return {
          ok: true,
          state: {
            ...state,
            phase: 'GUESSING',
            clue: action.clue,
            clockMs: currentNow,
            phaseEndsAt: currentNow + state.settings.guessDurationSeconds * 1_000,
            statusMessage: null,
          },
        };
      }

      if (action.type === 'LOCK_GUESS') {
        if (state.phase !== 'GUESSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda tahmin aşamasında değiliz.',
          };
        }
        if (playerId === narratorId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Anlatıcı kendi ipucuna tahmin giremez.',
          };
        }

        const nextState: DialGameState = {
          ...state,
          clockMs: currentNow,
          guessesByPlayerId: {
            ...state.guessesByPlayerId,
            [playerId]: action.value,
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

    onTick(state: DialGameState, dtMs: number): DialGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'CLUE' || state.phase === 'GUESSING') {
        return finalizeRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(state: DialGameState, playerId: string, permanent = false): DialGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: DialGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      const narratorId = getCurrentNarratorId(updated);
      if (permanent && updated.phase === 'CLUE' && playerId === narratorId) {
        return finalizeRound(updated, currentNow);
      }
      return maybeFinishGuessingEarly(updated, currentNow);
    },

    onPlayerReturn(state: DialGameState, playerId: string): DialGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: DialGameState): DialGamePublicState {
      const pair = state.pairs[state.roundIndex] ?? state.pairs[0]!;
      const narratorId = getCurrentNarratorId(state);
      const connectedGuessers = getConnectedActivePlayers(state).filter((p) => p.id !== narratorId);
      const lockedCount = connectedGuessers.filter(
        (p) => state.guessesByPlayerId[p.id] !== undefined,
      ).length;

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.narratorOrder.length,
        narratorId,
        narratorNickname: getNickname(state.players, narratorId),
        leftLabel: pair.left,
        rightLabel: pair.right,
        clue: state.clue,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        lockedCount,
        totalGuessers: connectedGuessers.length,
        reveal: state.reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: DialGameState, playerId: string): DialGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const isNarrator = playerId === getCurrentNarratorId(state);
      const myGuess = state.guessesByPlayerId[playerId] ?? null;

      return {
        isNarrator,
        targetValue: isNarrator || state.phase === 'REVEAL' ? state.targetValue : null,
        myGuess,
        hasLockedGuess: myGuess !== null,
      };
    },

    isFinished(state: DialGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: DialGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const dialGame = createDialGame();
