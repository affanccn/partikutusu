import {
  BOMB_GAME_ID,
  BOMB_MAX_FUSE_MS,
  BOMB_MAX_PLAYERS,
  BOMB_MIN_FUSE_MS,
  BOMB_MIN_PLAYERS,
  BOMB_MIN_PLAYERS_TO_CONTINUE,
  BOMB_PASS_MIN_REMAINING_MS,
  BOMB_SYLLABLES,
  ERROR_CODES,
  bombGameActionSchema,
  bombSettingsSchema,
  buildStandingsFromScores,
  normalizeWordChainWord,
  type BombGameAction,
  type BombGamePhase,
  type BombGamePrivateState,
  type BombGamePublicState,
  type BombLastEvent,
  type BombRecentWord,
  type BombSettings,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
} from '@parti/shared';
import { resolveNextInt, resolveNow, shuffleWith, type PartyPackDeps } from './partyPackHelpers';

export interface BombGameDeps extends PartyPackDeps {
  syllables?: readonly string[];
}

export interface BombGameState {
  settings: BombSettings;
  phase: BombGamePhase;
  players: GamePlayerInfo[];
  playerOrder: string[];
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  livesByPlayerId: Record<string, number>;
  wordsAcceptedByPlayerId: Record<string, number>;
  eliminatedOrder: string[];
  currentHolderId: string | null;
  currentSyllable: string;
  usedWords: string[];
  recentWords: BombRecentWord[];
  clockMs: number;
  fuseEndsAt: number | null;
  eventSeq: number;
  lastEvent: BombLastEvent | null;
  winnerId: string | null;
  statusMessage: string | null;
}

export function normalizeBombSyllable(syllable: string): string {
  return syllable
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');
}

function getFuseBounds(fuseSpeed: BombSettings['fuseSpeed']): [number, number] {
  if (fuseSpeed === 'fast') {
    return [7_000, 13_000];
  }
  if (fuseSpeed === 'slow') {
    return [14_000, 26_000];
  }
  return [BOMB_MIN_FUSE_MS, BOMB_MAX_FUSE_MS];
}

export function createBombGame(
  deps: BombGameDeps = {},
): GameModule<
  BombGameState,
  BombGamePublicState,
  BombGamePrivateState,
  BombGameAction,
  BombSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);
  const syllablePool =
    deps.syllables && deps.syllables.length > 0 ? deps.syllables : BOMB_SYLLABLES;

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getAlivePlayerIds = (state: {
    playerOrder: readonly string[];
    removedPlayerIds: readonly string[];
    livesByPlayerId: Record<string, number>;
  }): string[] =>
    state.playerOrder.filter(
      (id) => !state.removedPlayerIds.includes(id) && (state.livesByPlayerId[id] ?? 0) > 0,
    );

  const pickNextSyllable = (currentSyllable: string | null): string => {
    const candidates =
      syllablePool.length > 1 && currentSyllable
        ? syllablePool.filter((s) => s !== currentSyllable)
        : syllablePool;
    return candidates[nextInt(0, candidates.length - 1)] ?? syllablePool[0]!;
  };

  const pickNextAliveHolder = (
    playerOrder: readonly string[],
    removedPlayerIds: readonly string[],
    livesByPlayerId: Record<string, number>,
    currentHolderId: string | null,
  ): string | null => {
    const aliveSet = new Set(
      playerOrder.filter((id) => !removedPlayerIds.includes(id) && (livesByPlayerId[id] ?? 0) > 0),
    );
    if (aliveSet.size === 0) {
      return null;
    }
    const startIdx = currentHolderId ? playerOrder.indexOf(currentHolderId) : -1;
    for (let offset = 1; offset <= playerOrder.length; offset += 1) {
      const idx = (startIdx + offset + playerOrder.length) % playerOrder.length;
      const candidate = playerOrder[idx]!;
      if (aliveSet.has(candidate)) {
        return candidate;
      }
    }
    return null;
  };

  const finishGame = (
    state: BombGameState,
    currentNow: number,
    winnerId: string | null,
    statusMessage: string,
  ): BombGameState => ({
    ...state,
    phase: 'GAME_OVER',
    currentHolderId: null,
    clockMs: currentNow,
    fuseEndsAt: null,
    winnerId,
    statusMessage,
  });

  const computePlayerScore = (state: BombGameState, playerId: string): number => {
    const words = state.wordsAcceptedByPlayerId[playerId] ?? 0;
    const isWinner = state.winnerId === playerId;
    if (isWinner) {
      return state.players.length * 100 + Math.min(words, 99);
    }
    const elimIdx = state.eliminatedOrder.indexOf(playerId);
    const survivalBonus = elimIdx >= 0 ? elimIdx * 100 : 0;
    return survivalBonus + Math.min(words, 99);
  };

  return {
    id: BOMB_GAME_ID,
    name: 'Bomba',
    description:
      'Ekrandaki heceyi içeren geçerli Türkçe kelime yazıp bombayı devret! Rastgele fitil elinde patlarsa 1 can gider.',
    minPlayers: BOMB_MIN_PLAYERS,
    maxPlayers: BOMB_MAX_PLAYERS,
    minPlayersToContinue: BOMB_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: bombGameActionSchema,
    settingsSchema: bombSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<BombSettings>,
    ): BombGameState {
      const settings = bombSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const playerOrder = shuffleWith(
        players.map((p) => p.id),
        nextInt,
      );
      const livesByPlayerId: Record<string, number> = {};
      const wordsAcceptedByPlayerId: Record<string, number> = {};
      for (const p of players) {
        livesByPlayerId[p.id] = settings.initialLives;
        wordsAcceptedByPlayerId[p.id] = 0;
      }

      const firstSyllable = pickNextSyllable(null);
      const [minFuse, maxFuse] = getFuseBounds(settings.fuseSpeed);
      const fuseMs = nextInt(minFuse, maxFuse);

      return {
        settings,
        phase: 'PLAYING',
        players: [...players],
        playerOrder,
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        livesByPlayerId,
        wordsAcceptedByPlayerId,
        eliminatedOrder: [],
        currentHolderId: playerOrder[0] ?? null,
        currentSyllable: firstSyllable,
        usedWords: [],
        recentWords: [],
        clockMs: currentNow,
        fuseEndsAt: currentNow + fuseMs,
        eventSeq: 0,
        lastEvent: null,
        winnerId: null,
        statusMessage: null,
      };
    },

    handleAction(
      state: BombGameState,
      playerId: string,
      rawAction: unknown,
    ): GameActionResult<BombGameState> {
      const parsed = bombGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz kelime.',
        };
      }

      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun sona erdi.',
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyundan çıkarıldığınız için hamle yapamazsınız.',
        };
      }

      if (playerId !== state.currentHolderId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bomba şu anda sende değil!',
        };
      }

      const normalized = normalizeWordChainWord(parsed.data.word);
      if (!normalized.ok) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: normalized.reason,
        };
      }

      const requiredSyllable = normalizeBombSyllable(state.currentSyllable);
      if (!normalized.normalizedWord.includes(requiredSyllable)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: `Kelime "${state.currentSyllable}" hecesini içermelidir.`,
        };
      }

      if (state.usedWords.includes(normalized.normalizedWord)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: `"${normalized.displayWord}" bu oyunda zaten kullanıldı.`,
        };
      }

      const currentNow = Math.max(state.clockMs, now());
      const nextHolderId = pickNextAliveHolder(
        state.playerOrder,
        state.removedPlayerIds,
        state.livesByPlayerId,
        playerId,
      );
      const nextSyllable = pickNextSyllable(state.currentSyllable);
      const remainingMs =
        state.fuseEndsAt !== null ? state.fuseEndsAt - currentNow : BOMB_MIN_FUSE_MS;
      const nextFuseEndsAt = currentNow + Math.max(remainingMs, BOMB_PASS_MIN_REMAINING_MS);
      const nickname = getNickname(state.players, playerId);
      const nextSeq = state.eventSeq + 1;

      return {
        ok: true,
        state: {
          ...state,
          clockMs: currentNow,
          currentHolderId: nextHolderId,
          currentSyllable: nextSyllable,
          fuseEndsAt: nextFuseEndsAt,
          wordsAcceptedByPlayerId: {
            ...state.wordsAcceptedByPlayerId,
            [playerId]: (state.wordsAcceptedByPlayerId[playerId] ?? 0) + 1,
          },
          usedWords: [...state.usedWords, normalized.normalizedWord],
          recentWords: [{ word: normalized.displayWord, nickname }, ...state.recentWords].slice(
            0,
            10,
          ),
          eventSeq: nextSeq,
          lastEvent: {
            seq: nextSeq,
            type: 'word',
            playerId,
            nickname,
            word: normalized.displayWord,
            syllable: state.currentSyllable,
          },
          statusMessage: `${nickname} "${normalized.displayWord}" dedi! Bomba devredildi.`,
        },
      };
    },

    onTick(state: BombGameState, dtMs: number): BombGameState {
      if (state.phase === 'GAME_OVER' || state.fuseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.fuseEndsAt) {
        return state;
      }

      const holderId = state.currentHolderId;
      if (!holderId) {
        return finishGame(state, nextNow, null, 'Oyun bitti.');
      }

      const prevLives = state.livesByPlayerId[holderId] ?? 0;
      const nextLives = Math.max(0, prevLives - 1);
      const nextLivesMap = {
        ...state.livesByPlayerId,
        [holderId]: nextLives,
      };
      const nextEliminated =
        nextLives === 0 && !state.eliminatedOrder.includes(holderId)
          ? [...state.eliminatedOrder, holderId]
          : state.eliminatedOrder;
      const holderNickname = getNickname(state.players, holderId);
      const nextSeq = state.eventSeq + 1;

      const explosionState: BombGameState = {
        ...state,
        clockMs: nextNow,
        livesByPlayerId: nextLivesMap,
        eliminatedOrder: nextEliminated,
        eventSeq: nextSeq,
        lastEvent: {
          seq: nextSeq,
          type: 'explosion',
          playerId: holderId,
          nickname: holderNickname,
          syllable: state.currentSyllable,
        },
      };

      const aliveIds = getAlivePlayerIds(explosionState);
      if (aliveIds.length <= 1) {
        const winnerId = aliveIds[0] ?? null;
        const winnerNick = winnerId ? getNickname(state.players, winnerId) : 'Kimse';
        return finishGame(
          explosionState,
          nextNow,
          winnerId,
          `Bomba ${holderNickname} elinde patladı! Kazanan: ${winnerNick}!`,
        );
      }

      const nextHolder = pickNextAliveHolder(
        explosionState.playerOrder,
        explosionState.removedPlayerIds,
        nextLivesMap,
        holderId,
      );
      const nextSyllable = pickNextSyllable(state.currentSyllable);
      const [minFuse, maxFuse] = getFuseBounds(state.settings.fuseSpeed);
      const nextFuseMs = nextInt(minFuse, maxFuse);

      return {
        ...explosionState,
        currentHolderId: nextHolder,
        currentSyllable: nextSyllable,
        fuseEndsAt: nextNow + nextFuseMs,
        statusMessage:
          nextLives === 0
            ? `BOOM! ${holderNickname} son canını kaybedip elendi!`
            : `BOOM! ${holderNickname} 1 can kaybetti (${nextLives} can kaldı).`,
      };
    },

    onPlayerLeave(state: BombGameState, playerId: string, permanent = false): BombGameState {
      if (state.phase === 'GAME_OVER') {
        return state;
      }
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];

      if (!permanent) {
        return {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: nextDisconnected,
        };
      }

      const nextRemoved = state.removedPlayerIds.includes(playerId)
        ? state.removedPlayerIds
        : [...state.removedPlayerIds, playerId];
      const nextLives = { ...state.livesByPlayerId, [playerId]: 0 };
      const nextEliminated = state.eliminatedOrder.includes(playerId)
        ? state.eliminatedOrder
        : [...state.eliminatedOrder, playerId];
      const nickname = getNickname(state.players, playerId);

      const updated: BombGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        livesByPlayerId: nextLives,
        eliminatedOrder: nextEliminated,
      };

      const alive = getAlivePlayerIds(updated);
      if (alive.length <= 1) {
        const winnerId = alive[0] ?? null;
        return finishGame(
          updated,
          currentNow,
          winnerId,
          winnerId
            ? `${nickname} oyundan ayrıldı. Kazanan: ${getNickname(state.players, winnerId)}!`
            : `${nickname} oyundan ayrıldı.`,
        );
      }

      if (state.currentHolderId === playerId) {
        const nextHolder = pickNextAliveHolder(
          updated.playerOrder,
          nextRemoved,
          nextLives,
          playerId,
        );
        const [minFuse, maxFuse] = getFuseBounds(state.settings.fuseSpeed);
        const nextFuseMs = nextInt(minFuse, maxFuse);
        const nextSeq = state.eventSeq + 1;
        return {
          ...updated,
          currentHolderId: nextHolder,
          currentSyllable: pickNextSyllable(state.currentSyllable),
          fuseEndsAt: currentNow + nextFuseMs,
          eventSeq: nextSeq,
          lastEvent: {
            seq: nextSeq,
            type: 'leave',
            playerId,
            nickname,
            syllable: state.currentSyllable,
          },
          statusMessage: `${nickname} ayrıldığı için bomba sıradaki oyuncuya geçti.`,
        };
      }

      return updated;
    },

    onPlayerReturn(state: BombGameState, playerId: string): BombGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: BombGameState): BombGamePublicState {
      return {
        phase: state.phase,
        maxLives: state.settings.initialLives,
        currentHolderId: state.currentHolderId,
        currentHolderNickname: state.currentHolderId
          ? getNickname(state.players, state.currentHolderId)
          : null,
        currentSyllable: state.currentSyllable,
        usedWordCount: state.usedWords.length,
        recentWords: [...state.recentWords],
        players: state.players.map((p) => {
          const lives = state.livesByPlayerId[p.id] ?? 0;
          const isRemoved = state.removedPlayerIds.includes(p.id);
          return {
            id: p.id,
            nickname: p.nickname,
            isConnected: !state.disconnectedPlayerIds.includes(p.id),
            isRemoved,
            lives,
            wordsAccepted: state.wordsAcceptedByPlayerId[p.id] ?? 0,
            isAlive: !isRemoved && lives > 0,
            score: computePlayerScore(state, p.id),
          };
        }),
        lastEvent: state.lastEvent,
        winnerId: state.winnerId,
        winnerNickname: state.winnerId ? getNickname(state.players, state.winnerId) : null,
        serverNow: Math.max(state.clockMs, now()),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: BombGameState, playerId: string): BombGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      return {
        isMyTurn: state.phase === 'PLAYING' && state.currentHolderId === playerId,
        myLives: state.livesByPlayerId[playerId] ?? 0,
      };
    },

    isFinished(state: BombGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: BombGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => {
          const lives = state.livesByPlayerId[p.id] ?? 0;
          const elimIdx = state.eliminatedOrder.indexOf(p.id);
          const isAlive = lives > 0 && !state.removedPlayerIds.includes(p.id);
          const score = isAlive
            ? 10_000 + lives * 100 + (state.wordsAcceptedByPlayerId[p.id] ?? 0)
            : elimIdx >= 0
              ? elimIdx + 1
              : 0;
          return {
            playerId: p.id,
            score,
            tieBreaker: state.wordsAcceptedByPlayerId[p.id] ?? 0,
          };
        }),
      );
    },
  };
}

export const bombGame = createBombGame();
