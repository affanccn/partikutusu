import {
  DEFAULT_PISTI_SETTINGS,
  ERROR_CODES,
  PISTI_GAME_ID,
  PISTI_MAX_PLAYERS,
  PISTI_MIN_PLAYERS,
  buildStandingsFromScores,
  createStandard52Deck,
  evaluatePistiPlay,
  pistiActionSchema,
  pistiSettingsSchema,
  scorePistiHand,
  shufflePistiDeck,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type PistiAction,
  type PistiCard,
  type PistiHandResult,
  type PistiLastEvent,
  type PistiPhase,
  type PistiPrivateState,
  type PistiPublicState,
  type PistiSettings,
} from '@parti/shared';

export interface PistiModuleDeps {
  rng?: () => number;
  now?: () => number;
}

interface PistiPlayerInternal {
  id: string;
  nickname: string;
  score: number;
  hand: PistiCard[];
  capturedCards: PistiCard[];
  pistiCount: number;
  valePistiCount: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface PistiGameState {
  phase: PistiPhase;
  settings: PistiSettings;
  handIndex: number;
  totalHands: number;
  dealerStartIndex: number;
  currentTurnIndex: number;
  deck: PistiCard[];
  tablePile: PistiCard[];
  /** El başında masaya kapalı konan ilk 3 kart; yığın alınana kadar gizlidir. */
  initialHiddenBottomCards: PistiCard[];
  hiddenBottomStillOnTable: boolean;
  lastCapturerId: string | null;
  eventSeq: number;
  lastEvent: PistiLastEvent | null;
  players: PistiPlayerInternal[];
  hostPlayerId: string;
  handResult: PistiHandResult | null;
  phaseEndsAt: number | null;
  winnerIds: string[];
  statusMessage: string | null;
}

const HAND_RESULT_DURATION_MS = 8_000;

function computeWinnerIds(players: readonly PistiPlayerInternal[]): string[] {
  const active = players.filter((p) => !p.isRemoved);
  const pool = active.length > 0 ? active : players;
  if (pool.length === 0) return [];
  const top = Math.max(...pool.map((p) => p.score));
  return pool.filter((p) => p.score === top).map((p) => p.id);
}

function findNextPlayerIndexWithCards(
  players: readonly PistiPlayerInternal[],
  fromIndex: number,
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (fromIndex + offset) % n;
    if (!players[idx]!.isRemoved && players[idx]!.hand.length > 0) {
      return idx;
    }
  }
  return fromIndex;
}

function findFirstActivePlayerIndex(
  players: readonly PistiPlayerInternal[],
  preferredIndex: number,
): number {
  const n = players.length;
  if (n === 0) return 0;
  for (let offset = 0; offset < n; offset += 1) {
    const idx = (preferredIndex + offset) % n;
    if (!players[idx]!.isRemoved) return idx;
  }
  return preferredIndex % n;
}

export function createPistiGame(
  deps: PistiModuleDeps = {},
): GameModule<PistiGameState, PistiPublicState, PistiPrivateState, PistiAction, PistiSettings> {
  const rng = deps.rng ?? Math.random;
  const nowFn = deps.now ?? Date.now;

  function dealNewHand(
    players: readonly PistiPlayerInternal[],
    hostPlayerId: string,
    settings: PistiSettings,
    handIndex: number,
    dealerStartIndex: number,
    eventSeq: number,
    now: number,
  ): PistiGameState {
    const deck = shufflePistiDeck(createStandard52Deck(), rng);
    const tablePile = deck.splice(0, 4);
    const initialHiddenBottomCards = tablePile.slice(0, 3);

    const nextPlayers: PistiPlayerInternal[] = players.map((p) => ({
      ...p,
      hand: p.isRemoved ? [] : deck.splice(0, 4),
      capturedCards: [],
      pistiCount: 0,
      valePistiCount: 0,
    }));

    const startIdx = findFirstActivePlayerIndex(nextPlayers, dealerStartIndex);
    return {
      phase: 'PLAYING',
      settings,
      handIndex,
      totalHands: settings.handCount,
      dealerStartIndex: startIdx,
      currentTurnIndex: startIdx,
      deck,
      tablePile,
      initialHiddenBottomCards,
      hiddenBottomStillOnTable: true,
      lastCapturerId: null,
      eventSeq,
      lastEvent: null,
      players: nextPlayers,
      hostPlayerId,
      handResult: null,
      phaseEndsAt: now + settings.turnDurationSeconds * 1_000,
      winnerIds: [],
      statusMessage: `${handIndex + 1}. el başladı!`,
    };
  }

  function finishHand(state: PistiGameState, now: number): PistiGameState {
    // Masada kalan son kartlar son yığını alan oyuncuya gider
    const remainingTable = [...state.tablePile];
    const finalPlayers = state.players.map((p) => {
      if (remainingTable.length > 0 && p.id === state.lastCapturerId) {
        return {
          ...p,
          capturedCards: [...p.capturedCards, ...remainingTable],
        };
      }
      return p;
    });

    const breakdowns = scorePistiHand(
      finalPlayers.map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        capturedCards: p.capturedCards,
        pistiCount: p.pistiCount,
        valePistiCount: p.valePistiCount,
        previousScore: p.score,
      })),
    );

    const updatedPlayers = finalPlayers.map((p) => {
      const b = breakdowns.find((row) => row.playerId === p.id);
      return b ? { ...p, score: b.cumulativeScore } : p;
    });

    const handResult: PistiHandResult = {
      handIndex: state.handIndex,
      revealedHiddenCards: state.initialHiddenBottomCards,
      breakdowns,
    };

    const isLastHand = state.handIndex + 1 >= state.totalHands;
    const winnerIds = isLastHand ? computeWinnerIds(updatedPlayers) : [];

    return {
      ...state,
      phase: isLastHand ? 'GAME_OVER' : 'HAND_RESULT',
      tablePile: [],
      hiddenBottomStillOnTable: false,
      players: updatedPlayers,
      handResult,
      phaseEndsAt: isLastHand ? null : now + HAND_RESULT_DURATION_MS,
      winnerIds,
      statusMessage: isLastHand
        ? 'Tüm eller tamamlandı!'
        : `${state.handIndex + 1}. el tamamlandı!`,
    };
  }

  function applyCardPlay(
    state: PistiGameState,
    playerIdx: number,
    cardId: string,
    now: number,
  ): PistiGameState {
    const actor = state.players[playerIdx]!;
    const cardIdx = actor.hand.findIndex((c) => c.id === cardId);
    const playedCard = actor.hand[cardIdx]!;
    const nextHand = [...actor.hand.slice(0, cardIdx), ...actor.hand.slice(cardIdx + 1)];

    const evalRes = evaluatePistiPlay(state.tablePile, playedCard);

    const nextEventSeq = state.eventSeq + 1;
    const eventKind: PistiLastEvent['kind'] = evalRes.isValePisti
      ? 'vale_pisti'
      : evalRes.isPisti
        ? 'pisti'
        : evalRes.captured
          ? 'capture'
          : 'place';

    const pointsBanner = evalRes.isValePisti
      ? 'VALE PİŞTİ! (+20)'
      : evalRes.isPisti
        ? 'PİŞTİ! (+10)'
        : evalRes.captured
          ? `${evalRes.capturedCards.length} kart aldı`
          : null;

    const lastEvent: PistiLastEvent = {
      id: nextEventSeq,
      playerId: actor.id,
      nickname: actor.nickname,
      card: playedCard,
      kind: eventKind,
      capturedCount: evalRes.capturedCards.length,
      pointsBanner,
    };

    let nextPlayers = state.players.map((p, idx) => {
      if (idx !== playerIdx) return p;
      return {
        ...p,
        hand: nextHand,
        capturedCards: evalRes.captured
          ? [...p.capturedCards, ...evalRes.capturedCards]
          : p.capturedCards,
        pistiCount: evalRes.isPisti ? p.pistiCount + 1 : p.pistiCount,
        valePistiCount: evalRes.isValePisti ? p.valePistiCount + 1 : p.valePistiCount,
      };
    });

    const nextDeck = [...state.deck];
    const nextTablePile = evalRes.nextTablePile;
    const nextHiddenStillOnTable = evalRes.captured ? false : state.hiddenBottomStillOnTable;
    const nextLastCapturer = evalRes.captured ? actor.id : state.lastCapturerId;

    // Aktif eller boşsa desteden yalnızca aktif oyunculara 4'er kart dağıt; deste de bittiyse eli sonlandır
    const activePlayers = nextPlayers.filter((p) => !p.isRemoved);
    const allHandsEmpty = activePlayers.every((p) => p.hand.length === 0);
    if (allHandsEmpty) {
      if (activePlayers.length > 0 && nextDeck.length >= activePlayers.length * 4) {
        nextPlayers = nextPlayers.map((p) => ({
          ...p,
          hand: p.isRemoved ? [] : nextDeck.splice(0, 4),
        }));
      } else {
        return finishHand(
          {
            ...state,
            deck: nextDeck,
            tablePile: nextTablePile,
            hiddenBottomStillOnTable: nextHiddenStillOnTable,
            lastCapturerId: nextLastCapturer,
            eventSeq: nextEventSeq,
            lastEvent,
            players: nextPlayers,
          },
          now,
        );
      }
    }

    const nextTurnIdx = findNextPlayerIndexWithCards(nextPlayers, playerIdx);
    return {
      ...state,
      deck: nextDeck,
      tablePile: nextTablePile,
      hiddenBottomStillOnTable: nextHiddenStillOnTable,
      lastCapturerId: nextLastCapturer,
      currentTurnIndex: nextTurnIdx,
      eventSeq: nextEventSeq,
      lastEvent,
      players: nextPlayers,
      phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
      statusMessage: pointsBanner
        ? `${actor.nickname}: ${pointsBanner}`
        : `${actor.nickname} kart oynadı.`,
    };
  }

  return {
    id: PISTI_GAME_ID,
    name: 'Pişti',
    description: 'Klasik 52 kartlık Türk Pişti! Aynı kartla veya Vale ile yığını kap, pişti yap!',
    minPlayers: PISTI_MIN_PLAYERS,
    maxPlayers: PISTI_MAX_PLAYERS,
    minPlayersToContinue: PISTI_MIN_PLAYERS,
    matchFormat: 'all-players',
    actionSchema: pistiActionSchema,
    settingsSchema: pistiSettingsSchema,

    createInitialState(
      players: readonly GamePlayerInfo[],
      rawSettings?: PistiSettings,
    ): PistiGameState {
      const settings: PistiSettings = rawSettings
        ? pistiSettingsSchema.parse(rawSettings)
        : DEFAULT_PISTI_SETTINGS;
      const now = nowFn();
      const basePlayers: PistiPlayerInternal[] = players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        score: 0,
        hand: [],
        capturedCards: [],
        pistiCount: 0,
        valePistiCount: 0,
        isConnected: true,
        isRemoved: false,
      }));
      return dealNewHand(basePlayers, players[0]?.id ?? '', settings, 0, 0, 0, now);
    },

    handleAction(state, playerId, action, context) {
      const now = nowFn();
      if (action.type === 'NEXT_HAND') {
        if (state.phase !== 'HAND_RESULT') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda sonraki ele geçilemez.',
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
        return {
          ok: true,
          state: dealNewHand(
            state.players,
            expectedHostId,
            state.settings,
            state.handIndex + 1,
            state.dealerStartIndex + 1,
            state.eventSeq,
            now,
          ),
        };
      }

      if (action.type === 'PLAY_CARD') {
        if (state.phase !== 'PLAYING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda kart oynanamaz.',
          };
        }
        const currentPlayer = state.players[state.currentTurnIndex];
        if (!currentPlayer || currentPlayer.id !== playerId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sıra henüz sende değil.',
          };
        }
        if (!currentPlayer.hand.some((c) => c.id === action.cardId)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu kart elinde bulunmuyor.',
          };
        }
        return {
          ok: true,
          state: applyCardPlay(state, state.currentTurnIndex, action.cardId, now),
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz oyun hamlesi.',
      };
    },

    onTick(state) {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const now = nowFn();
      if (now < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'HAND_RESULT') {
        return dealNewHand(
          state.players,
          state.hostPlayerId,
          state.settings,
          state.handIndex + 1,
          state.dealerStartIndex + 1,
          state.eventSeq,
          now,
        );
      }

      if (state.phase === 'PLAYING') {
        const actor = state.players[state.currentTurnIndex];
        if (!actor || actor.hand.length === 0) {
          return state;
        }
        const autoCard = actor.hand[Math.floor(rng() * actor.hand.length)] ?? actor.hand[0]!;
        return applyCardPlay(state, state.currentTurnIndex, autoCard.id, now);
      }

      return state;
    },

    onPlayerLeave(state, playerId, permanent = false) {
      if (state.phase === 'GAME_OVER') return state;
      const now = nowFn();
      let changed = false;
      const nextPlayers = state.players.map((p) => {
        if (p.id !== playerId) return p;
        changed = true;
        return {
          ...p,
          isConnected: false,
          isRemoved: permanent ? true : p.isRemoved,
          hand: permanent ? [] : p.hand,
        };
      });
      if (!changed) return state;

      let nextState: PistiGameState = {
        ...state,
        players: nextPlayers,
      };
      if (!permanent || state.phase !== 'PLAYING') {
        return nextState;
      }

      const activePlayers = nextPlayers.filter((p) => !p.isRemoved);
      if (activePlayers.length <= 1) {
        const finishedHand = finishHand(nextState, now);
        return {
          ...finishedHand,
          phase: 'GAME_OVER',
          phaseEndsAt: null,
          winnerIds: computeWinnerIds(finishedHand.players),
          statusMessage: activePlayers[0]
            ? `${activePlayers[0].nickname} hükmen kazandı!`
            : 'Oyun sona erdi.',
        };
      }

      let workingPlayers = nextPlayers;
      const nextDeck = [...nextState.deck];
      if (activePlayers.every((p) => p.hand.length === 0)) {
        if (nextDeck.length >= activePlayers.length * 4) {
          workingPlayers = workingPlayers.map((p) => ({
            ...p,
            hand: p.isRemoved ? [] : nextDeck.splice(0, 4),
          }));
          nextState = { ...nextState, players: workingPlayers, deck: nextDeck };
        } else {
          return finishHand(nextState, now);
        }
      }

      const currentActor = workingPlayers[nextState.currentTurnIndex];
      if (
        !currentActor ||
        currentActor.id === playerId ||
        currentActor.isRemoved ||
        currentActor.hand.length === 0
      ) {
        const nextTurnIdx = findNextPlayerIndexWithCards(
          workingPlayers,
          nextState.currentTurnIndex,
        );
        return {
          ...nextState,
          currentTurnIndex: nextTurnIdx,
          phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
          statusMessage: `${state.players.find((p) => p.id === playerId)?.nickname ?? 'Oyuncu'} ayrıldı. Sıra ${workingPlayers[nextTurnIdx]?.nickname ?? ''} oyuncusunda.`,
        };
      }
      return nextState;
    },

    onPlayerReturn(state, playerId) {
      let changed = false;
      const nextPlayers = state.players.map((p) => {
        if (p.id !== playerId || p.isRemoved || p.isConnected) return p;
        changed = true;
        return { ...p, isConnected: true };
      });
      return changed ? { ...state, players: nextPlayers } : state;
    },

    getPublicState(state): PistiPublicState {
      const currentPlayer = state.players[state.currentTurnIndex];
      const topCard =
        state.tablePile.length > 0 ? state.tablePile[state.tablePile.length - 1]! : null;
      return {
        phase: state.phase,
        handIndex: state.handIndex,
        totalHands: state.totalHands,
        currentTurnPlayerId: currentPlayer?.id ?? '',
        currentTurnNickname: currentPlayer?.nickname ?? '',
        tableTopCard: topCard,
        tablePileCount: state.tablePile.length,
        hiddenBottomCount: state.hiddenBottomStillOnTable
          ? Math.min(3, Math.max(0, state.tablePile.length - 1))
          : 0,
        deckRemaining: state.deck.length,
        lastEvent: state.lastEvent,
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          score: p.score,
          handCount: p.hand.length,
          capturedCount: p.capturedCards.length,
          pistiCount: p.pistiCount,
          valePistiCount: p.valePistiCount,
          isConnected: p.isConnected,
          isRemoved: p.isRemoved,
        })),
        handResult:
          state.phase === 'HAND_RESULT' || state.phase === 'GAME_OVER' ? state.handResult : null,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: nowFn(),
        winnerIds: state.winnerIds,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state, playerId): PistiPrivateState {
      const me = state.players.find((p) => p.id === playerId);
      const current = state.players[state.currentTurnIndex];
      return {
        hand: me ? [...me.hand] : [],
        isMyTurn: state.phase === 'PLAYING' && current?.id === playerId,
      };
    },

    isFinished(state): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state): GameFinalStanding[] {
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: (p.isRemoved ? 0 : 1_000_000) + p.score,
          tieBreaker: p.pistiCount + p.valePistiCount * 2,
        })),
      );
    },
  };
}

export const pistiGame = createPistiGame();
