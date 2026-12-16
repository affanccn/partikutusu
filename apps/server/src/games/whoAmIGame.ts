import {
  ERROR_CODES,
  WHO_AM_I_CHARACTERS,
  WHO_AM_I_GAME_ID,
  WHO_AM_I_MAX_PLAYERS,
  WHO_AM_I_MIN_PLAYERS,
  WHO_AM_I_MIN_PLAYERS_TO_CONTINUE,
  normalizeCompactTurkishText,
  whoAmIGameActionSchema,
  whoAmISettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type WhoAmICharacter,
  type WhoAmIGameAction,
  type WhoAmIGamePhase,
  type WhoAmIGamePrivateState,
  type WhoAmIGamePublicState,
  type WhoAmILogEntry,
  type WhoAmIOtherCharacter,
  type WhoAmIPublicPlayer,
  type WhoAmISettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface WhoAmIGameDeps extends PartyPackDeps {
  characters?: readonly WhoAmICharacter[];
}

export interface WhoAmIGameState {
  settings: WhoAmISettings;
  phase: WhoAmIGamePhase;
  currentTurnPlayerId: string | null;
  charactersByPlayerId: Record<string, WhoAmICharacter>;
  solvedRankByPlayerId: Record<string, number>;
  solvedCount: number;
  wrongGuessesByPlayerId: Record<string, number>;
  eliminatedPlayerIds: string[];
  scores: Record<string, number>;
  recentLog: WhoAmILogEntry[];
  logSequence: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  statusMessage: string | null;
}

const RANK_POINTS = [100, 80, 65, 50, 40, 35, 30] as const;

export function createWhoAmIGame(
  deps: WhoAmIGameDeps = {},
): GameModule<
  WhoAmIGameState,
  WhoAmIGamePublicState,
  WhoAmIGamePrivateState,
  WhoAmIGameAction,
  WhoAmISettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const fullPool =
    deps.characters && deps.characters.length > 0 ? deps.characters : WHO_AM_I_CHARACTERS;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const isEligibleForTurn = (state: WhoAmIGameState, playerId: string): boolean =>
    !state.removedPlayerIds.includes(playerId) &&
    !state.disconnectedPlayerIds.includes(playerId) &&
    !state.eliminatedPlayerIds.includes(playerId) &&
    state.solvedRankByPlayerId[playerId] === undefined;

  const getActiveUnsolvedPlayers = (state: WhoAmIGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) =>
        !state.removedPlayerIds.includes(p.id) &&
        !state.eliminatedPlayerIds.includes(p.id) &&
        state.solvedRankByPlayerId[p.id] === undefined,
    );

  const findNextTurnPlayerId = (
    state: WhoAmIGameState,
    afterPlayerId: string | null,
  ): string | null => {
    const len = state.players.length;
    if (len === 0) {
      return null;
    }
    const startIdx = afterPlayerId ? state.players.findIndex((p) => p.id === afterPlayerId) : -1;
    for (let offset = 1; offset <= len; offset += 1) {
      const candidate = state.players[(startIdx + offset + len) % len]!;
      if (isEligibleForTurn(state, candidate.id)) {
        return candidate.id;
      }
    }
    return null;
  };

  const appendLog = (
    state: WhoAmIGameState,
    text: string,
  ): { recentLog: WhoAmILogEntry[]; logSequence: number } => {
    const nextSeq = state.logSequence + 1;
    const next = [...state.recentLog, { id: `wai-log-${nextSeq}`, text }];
    return {
      recentLog: next.slice(-12),
      logSequence: nextSeq,
    };
  };

  const advanceTurnOrFinish = (
    state: WhoAmIGameState,
    afterPlayerId: string | null,
    currentNow: number,
    message: string | null,
  ): WhoAmIGameState => {
    const remainingUnsolved = getActiveUnsolvedPlayers(state);
    if (remainingUnsolved.length <= 1) {
      // Son kalan aktif çözemeyen oyuncu varsa (veya kimse kalmadıysa) oyunu bitir
      const endMsg =
        remainingUnsolved.length === 1
          ? `Oyun bitti! ${remainingUnsolved[0]!.nickname} karakteri son kalan kişi oldu.`
          : 'Tüm oyuncular karakterini buldu! Oyun bitti.';
      return {
        ...state,
        phase: 'GAME_OVER',
        currentTurnPlayerId: null,
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: endMsg,
      };
    }

    const nextTurnId = findNextTurnPlayerId(state, afterPlayerId);
    if (!nextTurnId) {
      return {
        ...state,
        currentTurnPlayerId: null,
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Çevrimiçi oyuncu bekleniyor...',
      };
    }

    return {
      ...state,
      currentTurnPlayerId: nextTurnId,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
      statusMessage: message,
    };
  };

  const markSolved = (
    state: WhoAmIGameState,
    playerId: string,
    currentNow: number,
    viaHost: boolean,
  ): WhoAmIGameState => {
    const nextRank = state.solvedCount + 1;
    const pts = RANK_POINTS[nextRank - 1] ?? 25;
    const char = state.charactersByPlayerId[playerId]!;
    const nickname = getNickname(state.players, playerId);
    const logText = viaHost
      ? `${nickname} sözlü olarak bildi (${char.name})! (+${pts} puan)`
      : `${nickname} kendi karakterini buldu: ${char.name}! (+${pts} puan)`;
    const logged = appendLog(state, logText);

    const updated: WhoAmIGameState = {
      ...state,
      solvedCount: nextRank,
      solvedRankByPlayerId: {
        ...state.solvedRankByPlayerId,
        [playerId]: nextRank,
      },
      scores: {
        ...state.scores,
        [playerId]: (state.scores[playerId] ?? 0) + pts,
      },
      recentLog: logged.recentLog,
      logSequence: logged.logSequence,
    };

    return advanceTurnOrFinish(updated, playerId, currentNow, logText);
  };

  const isCharacterMatch = (guessText: string, char: WhoAmICharacter): boolean => {
    const norm = normalizeCompactTurkishText(guessText);
    if (!norm) {
      return false;
    }
    const candidates = [char.name, ...(char.aliases ?? [])];
    return candidates.some((c) => normalizeCompactTurkishText(c) === norm);
  };

  return {
    id: WHO_AM_I_GAME_ID,
    name: 'Kimim Ben?',
    description:
      'Alnındaki gizli karakteri yalnızca sen görmüyorsun! Evet/hayır soruları sor, herkesten önce tahmin et.',
    minPlayers: WHO_AM_I_MIN_PLAYERS,
    maxPlayers: WHO_AM_I_MAX_PLAYERS,
    minPlayersToContinue: WHO_AM_I_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: whoAmIGameActionSchema,
    settingsSchema: whoAmISettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<WhoAmISettings>,
    ): WhoAmIGameState {
      const settings = whoAmISettingsSchema.parse(rawSettings ?? {});
      const filtered =
        settings.category === 'all'
          ? fullPool
          : fullPool.filter((c) => c.category === settings.category);
      const sourcePool = filtered.length >= players.length ? filtered : fullPool;
      const picked = pickUniqueItems(sourcePool, players.length, nextInt);

      const charactersByPlayerId: Record<string, WhoAmICharacter> = {};
      const wrongGuessesByPlayerId: Record<string, number> = {};
      const scores: Record<string, number> = {};
      players.forEach((p, idx) => {
        charactersByPlayerId[p.id] = picked[idx]!;
        wrongGuessesByPlayerId[p.id] = 0;
        scores[p.id] = 0;
      });

      const currentNow = now();
      return {
        settings,
        phase: 'PLAYING',
        currentTurnPlayerId: players[0]?.id ?? null,
        charactersByPlayerId,
        solvedRankByPlayerId: {},
        solvedCount: 0,
        wrongGuessesByPlayerId,
        eliminatedPlayerIds: [],
        scores,
        recentLog: [],
        logSequence: 0,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.turnDurationSeconds * 1_000,
        players,
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        statusMessage: `${players[0]?.nickname ?? 'İlk oyuncu'} soru sormaya başlasın!`,
      };
    },

    onTick(state: WhoAmIGameState, dtMs: number): WhoAmIGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }

      const timedOutName = state.currentTurnPlayerId
        ? getNickname(state.players, state.currentTurnPlayerId)
        : 'Oyuncu';
      const msg = `${timedOutName} için süre doldu, sıra geçti.`;
      const logged = appendLog(state, msg);
      return advanceTurnOrFinish(
        {
          ...state,
          recentLog: logged.recentLog,
          logSequence: logged.logSequence,
        },
        state.currentTurnPlayerId,
        effectiveNow,
        msg,
      );
    },

    handleAction(
      state: WhoAmIGameState,
      playerId: string,
      action: WhoAmIGameAction,
      context?: GameActionContext,
    ): GameActionResult<WhoAmIGameState> {
      const currentNow = Math.max(state.clockMs, now());
      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun sona erdi.',
        };
      }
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
        case 'SUBMIT_GUESS': {
          if (state.currentTurnPlayerId !== playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Tahmin yalnızca kendi sıranda yapılabilir.',
            };
          }
          const myChar = state.charactersByPlayerId[playerId]!;
          if (isCharacterMatch(action.text, myChar)) {
            return {
              ok: true,
              state: markSolved(state, playerId, currentNow, false),
            };
          }

          const nextWrong = (state.wrongGuessesByPlayerId[playerId] ?? 0) + 1;
          const isEliminated = nextWrong >= state.settings.maxWrongGuesses;
          const nickname = getNickname(state.players, playerId);
          const msg = isEliminated
            ? `${nickname} "${action.text}" tahmininde yanıldı ve hakkı dolduğu için elendi (${myChar.name}).`
            : `${nickname} "${action.text}" dedi ama doğru değil (${nextWrong}/${state.settings.maxWrongGuesses}).`;
          const logged = appendLog(state, msg);

          const updated: WhoAmIGameState = {
            ...state,
            wrongGuessesByPlayerId: {
              ...state.wrongGuessesByPlayerId,
              [playerId]: nextWrong,
            },
            eliminatedPlayerIds: isEliminated
              ? [...state.eliminatedPlayerIds, playerId]
              : state.eliminatedPlayerIds,
            recentLog: logged.recentLog,
            logSequence: logged.logSequence,
          };

          return {
            ok: true,
            state: advanceTurnOrFinish(updated, playerId, currentNow, msg),
          };
        }

        case 'END_TURN': {
          const hostId = context?.hostPlayerId ?? state.hostPlayerId;
          if (state.currentTurnPlayerId !== playerId && playerId !== hostId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Sırayı yalnızca aktif oyuncu veya host geçebilir.',
            };
          }
          const activeName = state.currentTurnPlayerId
            ? getNickname(state.players, state.currentTurnPlayerId)
            : 'Oyuncu';
          const msg = `${activeName} sırasını devretti.`;
          const logged = appendLog(state, msg);
          return {
            ok: true,
            state: advanceTurnOrFinish(
              {
                ...state,
                recentLog: logged.recentLog,
                logSequence: logged.logSequence,
              },
              state.currentTurnPlayerId,
              currentNow,
              msg,
            ),
          };
        }

        case 'HOST_APPROVE_GUESS': {
          const hostId = context?.hostPlayerId ?? state.hostPlayerId;
          if (playerId !== hostId) {
            return {
              ok: false,
              code: ERROR_CODES.NOT_HOST,
              message: 'Sözlü tahmini yalnızca oda kurucusu onaylayabilir.',
            };
          }
          if (!state.currentTurnPlayerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an aktif sırada oyuncu yok.',
            };
          }
          return {
            ok: true,
            state: markSolved(state, state.currentTurnPlayerId, currentNow, true),
          };
        }
      }
    },

    onPlayerLeave(state: WhoAmIGameState, playerId: string, permanent = false): WhoAmIGameState {
      const currentNow = Math.max(state.clockMs, now());
      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }
        const next: WhoAmIGameState = {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
        };
        if (state.phase === 'PLAYING' && state.currentTurnPlayerId === playerId) {
          const msg = `${getNickname(state.players, playerId)} bağlantısı koptuğu için sıra geçti.`;
          return advanceTurnOrFinish(next, playerId, currentNow, msg);
        }
        return next;
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }
      const next: WhoAmIGameState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: [...state.removedPlayerIds, playerId],
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
      if (state.phase === 'PLAYING') {
        const remaining = getActiveUnsolvedPlayers(next);
        if (remaining.length <= 1 || state.currentTurnPlayerId === playerId) {
          return advanceTurnOrFinish(
            next,
            playerId,
            currentNow,
            `${getNickname(state.players, playerId)} oyundan ayrıldı.`,
          );
        }
      }
      return next;
    },

    onPlayerReturn(state: WhoAmIGameState, playerId: string): WhoAmIGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      const next: WhoAmIGameState = {
        ...state,
        clockMs: Math.max(state.clockMs, now()),
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
      if (next.phase === 'PLAYING' && next.currentTurnPlayerId === null) {
        return advanceTurnOrFinish(next, null, next.clockMs, null);
      }
      return next;
    },

    getPublicState(state: WhoAmIGameState): WhoAmIGamePublicState {
      const showAll = state.phase === 'GAME_OVER';
      const publicPlayers: WhoAmIPublicPlayer[] = state.players.map((p) => {
        const char = state.charactersByPlayerId[p.id]!;
        const solvedRank = state.solvedRankByPlayerId[p.id] ?? null;
        const isEliminated = state.eliminatedPlayerIds.includes(p.id);
        const revealSelf = showAll || solvedRank !== null || isEliminated;
        return {
          id: p.id,
          nickname: p.nickname,
          isConnected:
            !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          category: char.category,
          solvedRank,
          wrongGuesses: state.wrongGuessesByPlayerId[p.id] ?? 0,
          isEliminated,
          score: state.scores[p.id] ?? 0,
          revealedCharacter: revealSelf ? char.name : null,
        };
      });

      return {
        phase: state.phase,
        currentTurnPlayerId: state.currentTurnPlayerId,
        players: publicPlayers,
        maxWrongGuesses: state.settings.maxWrongGuesses,
        recentLog: state.recentLog,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: WhoAmIGameState, playerId: string): WhoAmIGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const myChar = state.charactersByPlayerId[playerId]!;
      const solvedRank = state.solvedRankByPlayerId[playerId] ?? null;
      const isEliminated = state.eliminatedPlayerIds.includes(playerId);
      const revealMyChar = state.phase === 'GAME_OVER' || solvedRank !== null || isEliminated;

      const otherCharactersByPlayerId: Record<string, WhoAmIOtherCharacter> = {};
      for (const p of state.players) {
        if (p.id === playerId) {
          continue;
        }
        const ch = state.charactersByPlayerId[p.id];
        if (ch) {
          otherCharactersByPlayerId[p.id] = {
            name: ch.name,
            category: ch.category,
          };
        }
      }

      return {
        myCategory: myChar.category,
        myRevealedCharacter: revealMyChar ? myChar.name : null,
        otherCharactersByPlayerId,
        wrongGuesses: state.wrongGuessesByPlayerId[playerId] ?? 0,
        solvedRank,
        isEliminated,
      };
    },

    isFinished(state: WhoAmIGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: WhoAmIGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const whoAmIGame = createWhoAmIGame();
