import {
  ERROR_CODES,
  WHERE_IS_GAME_ID,
  WHERE_IS_LOCATIONS,
  WHERE_IS_MAX_PLAYERS,
  WHERE_IS_MIN_PLAYERS,
  WHERE_IS_MIN_PLAYERS_TO_CONTINUE,
  WHERE_IS_REVEAL_DURATION_MS,
  whereIsGameActionSchema,
  whereIsSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WhereIsGameAction,
  type WhereIsGamePhase,
  type WhereIsGamePrivateState,
  type WhereIsGamePublicState,
  type WhereIsLocation,
  type WhereIsPublicPlayer,
  type WhereIsRevealGuess,
  type WhereIsRoundReveal,
  type WhereIsSettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface WhereIsGameDeps extends PartyPackDeps {
  locations?: readonly WhereIsLocation[];
}

export interface WhereIsGameState {
  settings: WhereIsSettings;
  phase: WhereIsGamePhase;
  roundIndex: number;
  locations: WhereIsLocation[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  pinsByPlayerId: Record<string, { lat: number; lng: number }>;
  reveal: WhereIsRoundReveal | null;
  statusMessage: string | null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(r * c * 10) / 10;
}

export function scoreWhereIsDistance(distanceKm: number): number {
  return Math.max(0, Math.round(1000 * Math.exp(-distanceKm / 220)));
}

export function createWhereIsGame(
  deps: WhereIsGameDeps = {},
): GameModule<
  WhereIsGameState,
  WhereIsGamePublicState,
  WhereIsGamePrivateState,
  WhereIsGameAction,
  WhereIsSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const pool = deps.locations && deps.locations.length > 0 ? deps.locations : WHERE_IS_LOCATIONS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const finalizeRound = (state: WhereIsGameState, currentNow: number): WhereIsGameState => {
    const loc = state.locations[state.roundIndex]!;
    const entries: Array<{
      playerId: string;
      nickname: string;
      lat: number;
      lng: number;
      distanceKm: number;
      basePoints: number;
    }> = [];

    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const pin = state.pinsByPlayerId[player.id];
      if (!pin) {
        continue;
      }
      const distanceKm = haversineKm(pin.lat, pin.lng, loc.lat, loc.lng);
      entries.push({
        playerId: player.id,
        nickname: getNickname(state.players, player.id),
        lat: pin.lat,
        lng: pin.lng,
        distanceKm,
        basePoints: scoreWhereIsDistance(distanceKm),
      });
    }

    const minDist =
      entries.length > 0 ? Math.min(...entries.map((entry) => entry.distanceKm)) : Infinity;

    const nextScores = { ...state.scores };
    const guesses: WhereIsRevealGuess[] = entries
      .map((entry) => {
        const isClosest = entries.length > 0 && Math.abs(entry.distanceKm - minDist) <= 0.15;
        const pointsAwarded = entry.basePoints + (isClosest ? 100 : 0);
        nextScores[entry.playerId] = (nextScores[entry.playerId] ?? 0) + pointsAwarded;
        return {
          playerId: entry.playerId,
          nickname: entry.nickname,
          lat: entry.lat,
          lng: entry.lng,
          distanceKm: entry.distanceKm,
          pointsAwarded,
          isClosest,
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + WHERE_IS_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        targetLat: loc.lat,
        targetLng: loc.lng,
        region: loc.region,
        guesses,
      },
      statusMessage:
        guesses.length > 0
          ? `${loc.name} (${loc.region})! En yakın: ${guesses[0]!.nickname} (${guesses[0]!.distanceKm} km)`
          : `${loc.name} (${loc.region}) konumuna kimse iğne bırakmadı.`,
    };
  };

  const advanceRoundOrFinish = (state: WhereIsGameState, currentNow: number): WhereIsGameState => {
    const nextIndex = state.roundIndex + 1;
    if (nextIndex >= state.locations.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Tüm turlar tamamlandı!',
      };
    }

    return {
      ...state,
      phase: 'PINNING',
      roundIndex: nextIndex,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.pinDurationSeconds * 1_000,
      pinsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const checkEarlyFinalize = (state: WhereIsGameState, currentNow: number): WhereIsGameState => {
    if (state.phase !== 'PINNING') {
      return state;
    }
    const active = getConnectedActivePlayers(state);
    if (
      active.length > 0 &&
      active.every((p) => Object.prototype.hasOwnProperty.call(state.pinsByPlayerId, p.id))
    ) {
      return finalizeRound(state, currentNow);
    }
    return state;
  };

  return {
    id: WHERE_IS_GAME_ID,
    name: 'Nerede?',
    description:
      'Sümela nerede, Salda Gölü nerede? Türkiye haritasına iğneni bas, hedefe en yakın sen ol!',
    minPlayers: WHERE_IS_MIN_PLAYERS,
    maxPlayers: WHERE_IS_MAX_PLAYERS,
    minPlayersToContinue: WHERE_IS_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: whereIsGameActionSchema,
    settingsSchema: whereIsSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<WhereIsSettings>,
    ): WhereIsGameState {
      const settings = whereIsSettingsSchema.parse(rawSettings ?? {});
      const picked = pickUniqueItems(pool, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }
      const currentNow = now();
      return {
        settings,
        phase: 'PINNING',
        roundIndex: 0,
        locations: picked,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.pinDurationSeconds * 1_000,
        players,
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        pinsByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    onTick(state: WhereIsGameState, dtMs: number): WhereIsGameState {
      if (state.phaseEndsAt === null || state.phase === 'GAME_OVER') {
        return state;
      }
      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }
      if (state.phase === 'PINNING') {
        return finalizeRound(state, effectiveNow);
      }
      return advanceRoundOrFinish(state, effectiveNow);
    },

    handleAction(
      state: WhereIsGameState,
      playerId: string,
      action: WhereIsGameAction,
      context?: GameActionContext,
    ): GameActionResult<WhereIsGameState> {
      const currentNow = Math.max(state.clockMs, now());
      if (
        !state.players.some((p) => p.id === playerId) ||
        state.removedPlayerIds.includes(playerId)
      ) {
        return {
          ok: false,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Bu oyunda aktif değilsin.',
        };
      }

      switch (action.type) {
        case 'PLACE_PIN': {
          if (state.phase !== 'PINNING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'İğne yalnızca işaretleme aşamasında bırakılabilir.',
            };
          }
          if (Object.prototype.hasOwnProperty.call(state.pinsByPlayerId, playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu tur için iğneni zaten kilitledin.',
            };
          }
          const nextState: WhereIsGameState = {
            ...state,
            clockMs: currentNow,
            pinsByPlayerId: {
              ...state.pinsByPlayerId,
              [playerId]: { lat: action.lat, lng: action.lng },
            },
          };
          return {
            ok: true,
            state: checkEarlyFinalize(nextState, currentNow),
          };
        }

        case 'NEXT_ROUND': {
          if (state.phase !== 'REVEAL') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Sonraki tura yalnızca sonuç ekranında geçilebilir.',
            };
          }
          const hostId = context?.hostPlayerId ?? state.hostPlayerId;
          if (playerId !== hostId) {
            return {
              ok: false,
              code: ERROR_CODES.NOT_HOST,
              message: 'Sonraki tura yalnızca oda kurucusu geçebilir.',
            };
          }
          return {
            ok: true,
            state: advanceRoundOrFinish(state, currentNow),
          };
        }
      }
    },

    onPlayerLeave(state: WhereIsGameState, playerId: string, permanent = false): WhereIsGameState {
      const currentNow = Math.max(state.clockMs, now());
      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }
        return checkEarlyFinalize(
          {
            ...state,
            clockMs: currentNow,
            disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
          },
          currentNow,
        );
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }
      return checkEarlyFinalize(
        {
          ...state,
          clockMs: currentNow,
          removedPlayerIds: [...state.removedPlayerIds, playerId],
          disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
        },
        currentNow,
      );
    },

    onPlayerReturn(state: WhereIsGameState, playerId: string): WhereIsGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        clockMs: Math.max(state.clockMs, now()),
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: WhereIsGameState): WhereIsGamePublicState {
      const loc = state.locations[state.roundIndex]!;
      const active = getConnectedActivePlayers(state);
      const activeIds = new Set(active.map((p) => p.id));
      const submittedCount = Object.keys(state.pinsByPlayerId).filter((id) =>
        activeIds.has(id),
      ).length;

      const publicPlayers: WhereIsPublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isConnected:
          !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
        isRemoved: state.removedPlayerIds.includes(p.id),
        score: state.scores[p.id] ?? 0,
      }));

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.locations.length,
        locationName: loc.name,
        locationCategory: loc.category,
        submittedCount,
        totalActiveCount: active.length,
        reveal: state.phase === 'PINNING' ? null : state.reveal,
        players: publicPlayers,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: WhereIsGameState, playerId: string): WhereIsGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const pin = state.pinsByPlayerId[playerId] ?? null;
      return {
        hasPlacedPin: pin !== null,
        myPin: pin,
      };
    },

    isFinished(state: WhereIsGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WhereIsGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const whereIsGame = createWhereIsGame();
