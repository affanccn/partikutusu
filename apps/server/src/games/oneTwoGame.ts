import {
  ERROR_CODES,
  ONE_TWO_COLLISION_MS,
  ONE_TWO_COUNTDOWN_MS,
  ONE_TWO_GAME_ID,
  ONE_TWO_HAND_RESULT_MS,
  ONE_TWO_MAX_PLAYERS,
  ONE_TWO_MIN_PLAYERS,
  ONE_TWO_MIN_PLAYERS_TO_CONTINUE,
  ONE_TWO_WAVE_RESULT_MS,
  oneTwoGameActionSchema,
  oneTwoSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type OneTwoGameAction,
  type OneTwoGamePhase,
  type OneTwoGamePrivateState,
  type OneTwoGamePublicState,
  type OneTwoPressRecord,
  type OneTwoSettings,
  type OneTwoWaveSummary,
  buildStandingsFromScores,
} from '@parti/shared';
import { getConnectedActivePlayers, resolveNow, type PartyPackDeps } from './partyPackHelpers';

export interface OneTwoGameState {
  settings: OneTwoSettings;
  phase: OneTwoGamePhase;
  handIndex: number;
  waveNumber: number;
  waveStartedAt: number | null;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  eliminatedInHandIds: string[];
  pressOffsetByPlayerId: Record<string, number>;
  lastSummary: OneTwoWaveSummary | null;
  statusMessage: string | null;
}

export function createOneTwoGame(
  deps: PartyPackDeps = {},
): GameModule<
  OneTwoGameState,
  OneTwoGamePublicState,
  OneTwoGamePrivateState,
  OneTwoGameAction,
  OneTwoSettings
> {
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getAliveInHand = (state: OneTwoGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) => !state.removedPlayerIds.includes(p.id) && !state.eliminatedInHandIds.includes(p.id),
    );

  const awardSoleSurvivorHand = (
    state: OneTwoGameState,
    currentNow: number,
    message: string,
  ): OneTwoGameState => {
    const alive = getAliveInHand(state);
    const survivor = alive[0] ?? null;
    const nextScores = { ...state.scores };
    if (survivor) {
      nextScores[survivor.id] = (nextScores[survivor.id] ?? 0) + 2;
    }
    return {
      ...state,
      phase: 'HAND_RESULT',
      clockMs: currentNow,
      phaseEndsAt: currentNow + ONE_TWO_HAND_RESULT_MS,
      scores: nextScores,
      lastSummary: {
        reason: 'timeout',
        collidedPlayerIds: [],
        eliminatedIds: [],
        eliminatedNicknames: [],
        survivorIds: survivor ? [survivor.id] : [],
        handWinnerId: survivor?.id ?? null,
        handWinnerNickname: survivor?.nickname ?? null,
        records: [],
      },
      statusMessage: survivor ? `${message} El kazananı: ${survivor.nickname}` : message,
    };
  };

  const resolveWave = (
    state: OneTwoGameState,
    currentNow: number,
    collidedPair: [string, string] | null,
  ): OneTwoGameState => {
    const alive = getAliveInHand(state);
    if (alive.length <= 1 && !collidedPair) {
      return awardSoleSurvivorHand(state, currentNow, 'Elde tek oyuncu kaldı!');
    }
    const nextScores = { ...state.scores };
    let reason: OneTwoWaveSummary['reason'] = 'last_presser';
    let eliminatedThisWave: string[] = [];
    let collidedPlayerIds: string[] = [];

    if (collidedPair) {
      reason = 'collision';
      collidedPlayerIds = [...collidedPair];
      eliminatedThisWave = [...collidedPair];
    } else {
      const nonPressers = alive.filter((p) => state.pressOffsetByPlayerId[p.id] === undefined);
      if (nonPressers.length > 0) {
        reason = 'timeout';
        eliminatedThisWave = nonPressers.map((p) => p.id);
      } else if (alive.length > 0) {
        reason = 'last_presser';
        const maxOffset = Math.max(...alive.map((p) => state.pressOffsetByPlayerId[p.id] ?? 0));
        eliminatedThisWave = alive
          .filter((p) => (state.pressOffsetByPlayerId[p.id] ?? 0) === maxOffset)
          .map((p) => p.id);
      }
    }

    const nextEliminatedInHand = Array.from(
      new Set([...state.eliminatedInHandIds, ...eliminatedThisWave]),
    );
    const survivors = alive.filter((p) => !eliminatedThisWave.includes(p.id));
    const survivorIds = survivors.map((p) => p.id);

    // Her elenen oyuncu için elenmemiş her oyuncuya +1 (bu elde daha önce elenmemiş tüm hayatta kalanlar)
    if (eliminatedThisWave.length > 0) {
      for (const sid of survivorIds) {
        nextScores[sid] = (nextScores[sid] ?? 0) + eliminatedThisWave.length;
      }
    }

    const handEnded = reason === 'collision' || survivorIds.length <= 1;
    let handWinnerId: string | null = null;
    if (handEnded && reason !== 'collision' && survivorIds.length === 1) {
      handWinnerId = survivorIds[0]!;
      nextScores[handWinnerId] = (nextScores[handWinnerId] ?? 0) + 2;
    } else if (handEnded && reason === 'collision' && survivorIds.length === 1) {
      handWinnerId = survivorIds[0]!;
      nextScores[handWinnerId] = (nextScores[handWinnerId] ?? 0) + 2;
    }

    const records: OneTwoPressRecord[] = alive
      .map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        pressedOffsetMs: state.pressOffsetByPlayerId[p.id] ?? null,
        eliminatedThisWave: eliminatedThisWave.includes(p.id),
      }))
      .sort((a, b) => {
        if (a.pressedOffsetMs === null && b.pressedOffsetMs === null) return 0;
        if (a.pressedOffsetMs === null) return 1;
        if (b.pressedOffsetMs === null) return -1;
        return a.pressedOffsetMs - b.pressedOffsetMs;
      });

    const eliminatedNicknames = eliminatedThisWave.map((id) => getNickname(state.players, id));
    const handWinnerNickname = handWinnerId ? getNickname(state.players, handWinnerId) : null;

    const summary: OneTwoWaveSummary = {
      reason,
      collidedPlayerIds,
      eliminatedIds: eliminatedThisWave,
      eliminatedNicknames,
      survivorIds,
      handWinnerId,
      handWinnerNickname,
      records,
    };

    const statusMessage =
      reason === 'collision'
        ? `Çakışma (<300 ms)! ${eliminatedNicknames.join(' ve ')} elendi, el bitti!`
        : handEnded
          ? `${eliminatedNicknames.join(', ')} elendi! El kazananı: ${handWinnerNickname ?? 'Kimse'}`
          : reason === 'timeout'
            ? `${eliminatedNicknames.join(', ')} süre dolana kadar basmadığı için elendi!`
            : `${eliminatedNicknames.join(', ')} en son bastığı için elendi!`;

    return {
      ...state,
      phase: handEnded ? 'HAND_RESULT' : 'WAVE_RESULT',
      clockMs: currentNow,
      phaseEndsAt: currentNow + (handEnded ? ONE_TWO_HAND_RESULT_MS : ONE_TWO_WAVE_RESULT_MS),
      scores: nextScores,
      eliminatedInHandIds: nextEliminatedInHand,
      lastSummary: summary,
      statusMessage,
    };
  };

  const advanceNextHandOrFinish = (state: OneTwoGameState, currentNow: number): OneTwoGameState => {
    const nextHand = state.handIndex + 1;
    if (nextHand >= state.settings.totalHands) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Bir İki bitti! İşte final puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'COUNTDOWN',
      handIndex: nextHand,
      waveNumber: 1,
      waveStartedAt: null,
      clockMs: currentNow,
      phaseEndsAt: currentNow + ONE_TWO_COUNTDOWN_MS,
      eliminatedInHandIds: [],
      pressOffsetByPlayerId: {},
      lastSummary: null,
      statusMessage: null,
    };
  };

  return {
    id: ONE_TWO_GAME_ID,
    name: 'Bir İki',
    description:
      'Her elde tek kez bas! 300ms yakın basanlar çarpışıp elenir; çakışma olmazsa en son basan elenir.',
    minPlayers: ONE_TWO_MIN_PLAYERS,
    maxPlayers: ONE_TWO_MAX_PLAYERS,
    minPlayersToContinue: ONE_TWO_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: oneTwoGameActionSchema,
    settingsSchema: oneTwoSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<OneTwoSettings>,
    ): OneTwoGameState {
      const settings = oneTwoSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'COUNTDOWN',
        handIndex: 0,
        waveNumber: 1,
        waveStartedAt: null,
        clockMs: currentNow,
        phaseEndsAt: currentNow + ONE_TWO_COUNTDOWN_MS,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        eliminatedInHandIds: [],
        pressOffsetByPlayerId: {},
        lastSummary: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: OneTwoGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<OneTwoGameState> {
      const parsed = oneTwoGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'PRESS') {
        if (state.phase !== 'ACTIVE' || state.waveStartedAt === null) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Düğme şu anda aktif değil.',
          };
        }
        if (state.eliminatedInHandIds.includes(playerId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu elde elendiğin için basamazsın.',
          };
        }
        if (state.pressOffsetByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu dalgada zaten bastın.',
          };
        }

        const offsetMs = Math.max(0, currentNow - state.waveStartedAt);

        // 300ms çakışma kontrolü (yalnızca eldeki aktif oyuncular arasında)
        const aliveIdSet = new Set(getAliveInHand(state).map((p) => p.id));
        for (const [otherId, otherOffset] of Object.entries(state.pressOffsetByPlayerId)) {
          if (!aliveIdSet.has(otherId)) continue;
          if (Math.abs(offsetMs - otherOffset) < ONE_TWO_COLLISION_MS) {
            const withPress: OneTwoGameState = {
              ...state,
              clockMs: currentNow,
              pressOffsetByPlayerId: {
                ...state.pressOffsetByPlayerId,
                [playerId]: offsetMs,
              },
            };
            return { ok: true, state: resolveWave(withPress, currentNow, [otherId, playerId]) };
          }
        }

        const nextState: OneTwoGameState = {
          ...state,
          clockMs: currentNow,
          pressOffsetByPlayerId: {
            ...state.pressOffsetByPlayerId,
            [playerId]: offsetMs,
          },
        };

        const connectedAlive = getConnectedActivePlayers(nextState).filter(
          (p) => !nextState.eliminatedInHandIds.includes(p.id),
        );
        if (
          connectedAlive.length > 0 &&
          connectedAlive.every((p) => nextState.pressOffsetByPlayerId[p.id] !== undefined)
        ) {
          return { ok: true, state: resolveWave(nextState, currentNow, null) };
        }
        return { ok: true, state: nextState };
      }

      if (state.phase !== 'HAND_RESULT') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sonraki ele yalnızca el sonucu ekranında geçilebilir.',
        };
      }

      const expectedHostId = context?.hostPlayerId ?? state.hostPlayerId;
      if (playerId !== expectedHostId) {
        return {
          ok: false,
          code: ERROR_CODES.NOT_HOST,
          message: 'Sonraki ele yalnızca oda kurucusu geçebilir.',
        };
      }

      return { ok: true, state: advanceNextHandOrFinish(state, currentNow) };
    },

    onTick(state: OneTwoGameState, dtMs: number): OneTwoGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'COUNTDOWN') {
        return {
          ...state,
          phase: 'ACTIVE',
          waveStartedAt: nextNow,
          clockMs: nextNow,
          phaseEndsAt: nextNow + state.settings.waveDurationSeconds * 1_000,
          pressOffsetByPlayerId: {},
        };
      }
      if (state.phase === 'ACTIVE') {
        return resolveWave(state, nextNow, null);
      }
      if (state.phase === 'WAVE_RESULT') {
        return {
          ...state,
          phase: 'ACTIVE',
          waveNumber: state.waveNumber + 1,
          waveStartedAt: nextNow,
          clockMs: nextNow,
          phaseEndsAt: nextNow + state.settings.waveDurationSeconds * 1_000,
          pressOffsetByPlayerId: {},
          statusMessage: null,
        };
      }
      return advanceNextHandOrFinish(state, nextNow);
    },

    onPlayerLeave(state: OneTwoGameState, playerId: string, permanent = false): OneTwoGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const nextPressOffsets = { ...state.pressOffsetByPlayerId };
      if (permanent) {
        delete nextPressOffsets[playerId];
      }

      const updated: OneTwoGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        pressOffsetByPlayerId: nextPressOffsets,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (
        permanent &&
        (updated.phase === 'COUNTDOWN' ||
          updated.phase === 'ACTIVE' ||
          updated.phase === 'WAVE_RESULT')
      ) {
        const remainingAlive = getAliveInHand(updated);
        if (remainingAlive.length <= 1) {
          return awardSoleSurvivorHand(
            updated,
            currentNow,
            `${getNickname(state.players, playerId)} oyundan ayrıldı!`,
          );
        }
      }

      if (updated.phase === 'ACTIVE') {
        const connectedAlive = getConnectedActivePlayers(updated).filter(
          (p) => !updated.eliminatedInHandIds.includes(p.id),
        );
        if (
          connectedAlive.length > 0 &&
          connectedAlive.every((p) => updated.pressOffsetByPlayerId[p.id] !== undefined)
        ) {
          return resolveWave(updated, currentNow, null);
        }
      }
      return updated;
    },

    onPlayerReturn(state: OneTwoGameState, playerId: string): OneTwoGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: OneTwoGameState): OneTwoGamePublicState {
      const alive = getAliveInHand(state);
      return {
        phase: state.phase,
        handIndex: state.handIndex,
        totalHands: state.settings.totalHands,
        waveNumber: state.waveNumber,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          isEliminatedInHand: state.eliminatedInHandIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        pressedCount: alive.filter((p) => state.pressOffsetByPlayerId[p.id] !== undefined).length,
        aliveCount: alive.length,
        lastSummary: state.lastSummary,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: OneTwoGameState, playerId: string): OneTwoGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      return {
        isEliminatedInHand: state.eliminatedInHandIds.includes(playerId),
        hasPressedThisWave: state.pressOffsetByPlayerId[playerId] !== undefined,
      };
    },

    isFinished(state: OneTwoGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: OneTwoGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const oneTwoGame = createOneTwoGame();
