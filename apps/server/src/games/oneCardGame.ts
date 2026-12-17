import {
  ERROR_CODES,
  ONE_CARD_COLORS,
  ONE_CARD_GAME_ID,
  ONE_CARD_HAND_RESULT_MS,
  ONE_CARD_INITIAL_HAND_SIZE,
  ONE_CARD_MAX_PLAYERS,
  ONE_CARD_MIN_PLAYERS,
  ONE_CARD_MIN_PLAYERS_TO_CONTINUE,
  canPlayOneCard,
  getOneCardPoints,
  oneCardGameActionSchema,
  oneCardSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type OneCard,
  type OneCardColor,
  type OneCardGameAction,
  type OneCardGamePhase,
  type OneCardGamePrivateState,
  type OneCardGamePublicState,
  type OneCardHandResult,
  type OneCardSettings,
  buildStandingsFromScores,
} from '@parti/shared';
import { resolveNextInt, resolveNow, shuffleWith, type PartyPackDeps } from './partyPackHelpers';

export interface OneCardGameDeps extends PartyPackDeps {
  deckBuilder?: () => OneCard[];
}

export interface OneCardGameState {
  settings: OneCardSettings;
  phase: OneCardGamePhase;
  handIndex: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  drawPile: OneCard[];
  discardPile: OneCard[];
  topCard: OneCard;
  activeColor: OneCardColor;
  direction: 1 | -1;
  currentTurnPlayerId: string;
  handsByPlayerId: Record<string, OneCard[]>;
  calledOneCardByPlayerId: Record<string, boolean>;
  catchablePlayerId: string | null;
  hasDrawnThisTurn: boolean;
  drawnPlayableCardId: string | null;
  handResult: OneCardHandResult | null;
  statusMessage: string | null;
}

export function buildStandardOneCardDeck(): OneCard[] {
  const deck: OneCard[] = [];
  let seq = 1;
  for (const color of ONE_CARD_COLORS) {
    deck.push({ id: `c-${seq++}`, color, value: '0' });
    for (const val of [
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      'skip',
      'reverse',
      'draw2',
    ] as const) {
      deck.push({ id: `c-${seq++}`, color, value: val });
      deck.push({ id: `c-${seq++}`, color, value: val });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    deck.push({ id: `c-${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `c-${seq++}`, color: 'wild', value: 'wild4' });
  }
  return deck;
}

export function createOneCardGame(
  deps: OneCardGameDeps = {},
): GameModule<
  OneCardGameState,
  OneCardGamePublicState,
  OneCardGamePrivateState,
  OneCardGameAction,
  OneCardSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getActivePlayers = (state: {
    players: readonly GamePlayerInfo[];
    removedPlayerIds: readonly string[];
  }): GamePlayerInfo[] => state.players.filter((p) => !state.removedPlayerIds.includes(p.id));

  const getNextPlayerId = (
    activeIds: readonly string[],
    currentId: string,
    direction: 1 | -1,
    steps = 1,
  ): string => {
    if (activeIds.length === 0) return currentId;
    const idx = Math.max(0, activeIds.indexOf(currentId));
    const nextIdx = (idx + direction * steps + activeIds.length * 4) % activeIds.length;
    return activeIds[nextIdx]!;
  };

  const drawCardsFromPile = (
    drawPile: OneCard[],
    discardPile: OneCard[],
    count: number,
  ): { drawn: OneCard[]; nextDrawPile: OneCard[]; nextDiscardPile: OneCard[] } => {
    let pool = [...drawPile];
    let discard = [...discardPile];
    const drawn: OneCard[] = [];

    for (let i = 0; i < count; i += 1) {
      if (pool.length === 0) {
        if (discard.length <= 1) {
          break;
        }
        const top = discard[discard.length - 1]!;
        const recyclable = discard.slice(0, -1);
        pool = shuffleWith(recyclable, nextInt);
        discard = [top];
      }
      const card = pool.shift();
      if (card) {
        drawn.push(card);
      }
    }

    return { drawn, nextDrawPile: pool, nextDiscardPile: discard };
  };

  const dealHand = (
    settings: OneCardSettings,
    players: readonly GamePlayerInfo[],
    removedPlayerIds: readonly string[],
    handIndex: number,
    scores: Record<string, number>,
    disconnectedPlayerIds: readonly string[],
    hostPlayerId: string,
    currentNow: number,
  ): OneCardGameState => {
    const rawDeck = deps.deckBuilder ? deps.deckBuilder() : buildStandardOneCardDeck();
    const deck = shuffleWith(rawDeck, nextInt);

    const activePlayers = players.filter((p) => !removedPlayerIds.includes(p.id));
    const handsByPlayerId: Record<string, OneCard[]> = {};
    const calledOneCardByPlayerId: Record<string, boolean> = {};

    for (const p of activePlayers) {
      handsByPlayerId[p.id] = deck.splice(0, ONE_CARD_INITIAL_HAND_SIZE);
      calledOneCardByPlayerId[p.id] = false;
    }

    let topIdx = deck.findIndex(
      (c) =>
        c.color !== 'wild' && c.value !== 'skip' && c.value !== 'reverse' && c.value !== 'draw2',
    );
    if (topIdx === -1) {
      topIdx = 0;
    }
    const [topCard] = deck.splice(topIdx, 1);
    const safeTop: OneCard = topCard ?? { id: 'fallback', color: 'red', value: '0' };
    const activeColor: OneCardColor = safeTop.color === 'wild' ? 'red' : safeTop.color;
    const starter = activePlayers[handIndex % activePlayers.length]?.id ?? activePlayers[0]!.id;

    return {
      settings,
      phase: 'PLAYING',
      handIndex,
      clockMs: currentNow,
      phaseEndsAt: currentNow + settings.turnDurationSeconds * 1_000,
      players: [...players],
      hostPlayerId,
      removedPlayerIds: [...removedPlayerIds],
      disconnectedPlayerIds: [...disconnectedPlayerIds],
      scores,
      drawPile: deck,
      discardPile: [safeTop],
      topCard: safeTop,
      activeColor,
      direction: 1,
      currentTurnPlayerId: starter,
      handsByPlayerId,
      calledOneCardByPlayerId,
      catchablePlayerId: null,
      hasDrawnThisTurn: false,
      drawnPlayableCardId: null,
      handResult: null,
      statusMessage: null,
    };
  };

  const finishHand = (
    state: OneCardGameState,
    winnerId: string,
    currentNow: number,
  ): OneCardGameState => {
    const nextScores = { ...state.scores };
    const remainingPointsByPlayerId: Record<string, number> = {};
    let pointsEarned = 0;

    for (const p of getActivePlayers(state)) {
      if (p.id === winnerId) {
        remainingPointsByPlayerId[p.id] = 0;
        continue;
      }
      const hand = state.handsByPlayerId[p.id] ?? [];
      const handPts = hand.reduce((sum, card) => sum + getOneCardPoints(card), 0);
      remainingPointsByPlayerId[p.id] = handPts;
      pointsEarned += handPts;
    }

    nextScores[winnerId] = (nextScores[winnerId] ?? 0) + pointsEarned;
    const winnerNickname = getNickname(state.players, winnerId);
    const isFinalHand = state.handIndex + 1 >= state.settings.totalHands;

    return {
      ...state,
      phase: isFinalHand ? 'GAME_OVER' : 'HAND_RESULT',
      clockMs: currentNow,
      phaseEndsAt: isFinalHand ? null : currentNow + ONE_CARD_HAND_RESULT_MS,
      scores: nextScores,
      handResult: {
        handIndex: state.handIndex,
        winnerId,
        winnerNickname,
        pointsEarned,
        remainingPointsByPlayerId,
      },
      statusMessage: isFinalHand
        ? `${winnerNickname} son eli de bitirdi (+${pointsEarned} puan)! Oyun bitti.`
        : `${winnerNickname} eli kazandı (+${pointsEarned} puan)!`,
    };
  };

  return {
    id: ONE_CARD_GAME_ID,
    name: 'Tek Kart',
    description:
      'Elindeki kartları bitir! Son kartta "Tek Kart!" demeyeni yakala (+2 ceza). 3 el sonunda en yüksek puan kazanır.',
    minPlayers: ONE_CARD_MIN_PLAYERS,
    maxPlayers: ONE_CARD_MAX_PLAYERS,
    minPlayersToContinue: ONE_CARD_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: oneCardGameActionSchema,
    settingsSchema: oneCardSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<OneCardSettings>,
    ): OneCardGameState {
      const settings = oneCardSettingsSchema.parse(rawSettings ?? {});
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }
      return dealHand(settings, players, [], 0, scores, [], players[0]?.id ?? '', now());
    },

    handleAction(
      state: OneCardGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<OneCardGameState> {
      const parsed = oneCardGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'NEXT_HAND') {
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
        return {
          ok: true,
          state: dealHand(
            state.settings,
            state.players,
            state.removedPlayerIds,
            state.handIndex + 1,
            state.scores,
            state.disconnectedPlayerIds,
            expectedHostId,
            currentNow,
          ),
        };
      }

      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu hamle yalnızca oyun oynanırken yapılabilir.',
        };
      }

      if (action.type === 'CALL_ONE_CARD') {
        const myHand = state.handsByPlayerId[playerId] ?? [];
        const allowedNow =
          myHand.length === 1 || (myHand.length === 2 && state.currentTurnPlayerId === playerId);
        if (!allowedNow) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: '"Tek Kart!" yalnızca elinde 1 (veya oynarken 2) kart varken söylenir.',
          };
        }
        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            calledOneCardByPlayerId: {
              ...state.calledOneCardByPlayerId,
              [playerId]: true,
            },
            catchablePlayerId:
              state.catchablePlayerId === playerId ? null : state.catchablePlayerId,
            statusMessage: `${getNickname(state.players, playerId)} "Tek Kart!" dedi!`,
          },
        };
      }

      if (action.type === 'CATCH_ONE_CARD') {
        if (
          action.targetPlayerId === playerId ||
          state.catchablePlayerId !== action.targetPlayerId
        ) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Yakalanabilecek böyle bir oyuncu yok.',
          };
        }

        const { drawn, nextDrawPile, nextDiscardPile } = drawCardsFromPile(
          state.drawPile,
          state.discardPile,
          2,
        );
        const targetHand = state.handsByPlayerId[action.targetPlayerId] ?? [];
        const targetNick = getNickname(state.players, action.targetPlayerId);
        const catcherNick = getNickname(state.players, playerId);

        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            drawPile: nextDrawPile,
            discardPile: nextDiscardPile,
            handsByPlayerId: {
              ...state.handsByPlayerId,
              [action.targetPlayerId]: [...targetHand, ...drawn],
            },
            calledOneCardByPlayerId: {
              ...state.calledOneCardByPlayerId,
              [action.targetPlayerId]: false,
            },
            catchablePlayerId: null,
            statusMessage: `${catcherNick}, ${targetNick} oyuncusunu yakaladı! (+2 ceza kartı)`,
          },
        };
      }

      if (playerId !== state.currentTurnPlayerId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sıra şu anda sende değil.',
        };
      }

      const activeIds = getActivePlayers(state).map((p) => p.id);

      if (action.type === 'DRAW_CARD') {
        if (state.hasDrawnThisTurn) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turda zaten kart çektin; atabilir ya da pas geçebilirsin.',
          };
        }
        const { drawn, nextDrawPile, nextDiscardPile } = drawCardsFromPile(
          state.drawPile,
          state.discardPile,
          1,
        );
        const drawnCard = drawn[0];
        if (!drawnCard) {
          const nextPlayer = getNextPlayerId(activeIds, playerId, state.direction, 1);
          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
              calledOneCardByPlayerId: {
                ...state.calledOneCardByPlayerId,
                [playerId]: false,
              },
              catchablePlayerId: null,
              currentTurnPlayerId: nextPlayer,
              hasDrawnThisTurn: false,
              drawnPlayableCardId: null,
              statusMessage: 'Destede kart kalmadığı için sıra geçti.',
            },
          };
        }

        const myHand = [...(state.handsByPlayerId[playerId] ?? []), drawnCard];
        const canPlayDrawn = canPlayOneCard(drawnCard, state.topCard, state.activeColor);
        if (canPlayDrawn) {
          return {
            ok: true,
            state: {
              ...state,
              clockMs: currentNow,
              drawPile: nextDrawPile,
              discardPile: nextDiscardPile,
              handsByPlayerId: {
                ...state.handsByPlayerId,
                [playerId]: myHand,
              },
              calledOneCardByPlayerId: {
                ...state.calledOneCardByPlayerId,
                [playerId]: false,
              },
              catchablePlayerId: null,
              hasDrawnThisTurn: true,
              drawnPlayableCardId: drawnCard.id,
              statusMessage: `${getNickname(state.players, playerId)} bir kart çekti.`,
            },
          };
        }

        const nextPlayer = getNextPlayerId(activeIds, playerId, state.direction, 1);
        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
            drawPile: nextDrawPile,
            discardPile: nextDiscardPile,
            handsByPlayerId: {
              ...state.handsByPlayerId,
              [playerId]: myHand,
            },
            calledOneCardByPlayerId: {
              ...state.calledOneCardByPlayerId,
              [playerId]: false,
            },
            catchablePlayerId: null,
            currentTurnPlayerId: nextPlayer,
            hasDrawnThisTurn: false,
            drawnPlayableCardId: null,
            statusMessage: `${getNickname(state.players, playerId)} kart çekip pas geçti.`,
          },
        };
      }

      if (action.type === 'PASS_TURN') {
        if (!state.hasDrawnThisTurn) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Pas geçmek için önce kart çekmelisin.',
          };
        }
        const nextPlayer = getNextPlayerId(activeIds, playerId, state.direction, 1);
        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
            currentTurnPlayerId: nextPlayer,
            hasDrawnThisTurn: false,
            drawnPlayableCardId: null,
            statusMessage: `${getNickname(state.players, playerId)} pas geçti.`,
          },
        };
      }

      // PLAY_CARD
      const myHand = state.handsByPlayerId[playerId] ?? [];
      const card = myHand.find((c) => c.id === action.cardId);
      if (!card) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu kart elinde bulunmuyor.',
        };
      }
      if (state.hasDrawnThisTurn && card.id !== state.drawnPlayableCardId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Kart çektikten sonra yalnızca yeni çektiğin kartı oynayabilirsin.',
        };
      }
      if (!canPlayOneCard(card, state.topCard, state.activeColor)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu kart yerdeki kartın rengi veya sembolüyle eşleşmiyor.',
        };
      }
      if (card.color === 'wild' && !action.chosenColor) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Joker kart için yeni bir renk seçmelisin.',
        };
      }

      const remainingHand = myHand.filter((c) => c.id !== card.id);
      const nextColor: OneCardColor = card.color === 'wild' ? action.chosenColor! : card.color;
      let nextDrawPile = state.drawPile;
      let nextDiscardPile = [...state.discardPile, card];
      const nextHands: Record<string, OneCard[]> = {
        ...state.handsByPlayerId,
        [playerId]: remainingHand,
      };
      const nextCalled: Record<string, boolean> = {
        ...state.calledOneCardByPlayerId,
      };

      if (remainingHand.length === 0) {
        return {
          ok: true,
          state: finishHand(
            {
              ...state,
              drawPile: nextDrawPile,
              discardPile: nextDiscardPile,
              topCard: card,
              activeColor: nextColor,
              handsByPlayerId: nextHands,
              catchablePlayerId: null,
            },
            playerId,
            currentNow,
          ),
        };
      }

      let nextDirection = state.direction;
      let stepCount = 1;
      let penaltyDrawCount = 0;

      if (card.value === 'reverse') {
        if (activeIds.length === 2) {
          stepCount = 2; // 2 kişide tekrar oyna
        } else {
          nextDirection = (state.direction * -1) as 1 | -1;
        }
      } else if (card.value === 'skip') {
        stepCount = 2;
      } else if (card.value === 'draw2') {
        penaltyDrawCount = 2;
        stepCount = 2;
      } else if (card.value === 'wild4') {
        penaltyDrawCount = 4;
        stepCount = 2;
      }

      if (penaltyDrawCount > 0) {
        const victimId = getNextPlayerId(activeIds, playerId, nextDirection, 1);
        const drawRes = drawCardsFromPile(nextDrawPile, nextDiscardPile, penaltyDrawCount);
        nextDrawPile = drawRes.nextDrawPile;
        nextDiscardPile = drawRes.nextDiscardPile;
        nextHands[victimId] = [...(nextHands[victimId] ?? []), ...drawRes.drawn];
        nextCalled[victimId] = false;
      }

      const catchablePlayerId =
        remainingHand.length === 1 && !nextCalled[playerId] ? playerId : null;
      if (remainingHand.length > 1) {
        nextCalled[playerId] = false;
      }

      const nextTurnPlayerId = getNextPlayerId(activeIds, playerId, nextDirection, stepCount);

      return {
        ok: true,
        state: {
          ...state,
          clockMs: currentNow,
          phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
          drawPile: nextDrawPile,
          discardPile: nextDiscardPile,
          topCard: card,
          activeColor: nextColor,
          direction: nextDirection,
          currentTurnPlayerId: nextTurnPlayerId,
          handsByPlayerId: nextHands,
          calledOneCardByPlayerId: nextCalled,
          catchablePlayerId,
          hasDrawnThisTurn: false,
          drawnPlayableCardId: null,
          statusMessage: `${getNickname(state.players, playerId)} kart oynadı.`,
        },
      };
    },

    onTick(state: OneCardGameState, dtMs: number): OneCardGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'HAND_RESULT') {
        return dealHand(
          state.settings,
          state.players,
          state.removedPlayerIds,
          state.handIndex + 1,
          state.scores,
          state.disconnectedPlayerIds,
          state.hostPlayerId,
          nextNow,
        );
      }

      // PLAYING tur süresi doldu -> sıradaki oyuncu 1 kart çeker ve sıra geçer
      const activeIds = getActivePlayers(state).map((p) => p.id);
      const pid = state.currentTurnPlayerId;
      const { drawn, nextDrawPile, nextDiscardPile } = drawCardsFromPile(
        state.drawPile,
        state.discardPile,
        1,
      );
      const curHand = state.handsByPlayerId[pid] ?? [];
      const nextTurn = getNextPlayerId(activeIds, pid, state.direction, 1);

      return {
        ...state,
        clockMs: nextNow,
        phaseEndsAt: nextNow + state.settings.turnDurationSeconds * 1_000,
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        handsByPlayerId: {
          ...state.handsByPlayerId,
          [pid]: [...curHand, ...drawn],
        },
        calledOneCardByPlayerId: {
          ...state.calledOneCardByPlayerId,
          [pid]: false,
        },
        catchablePlayerId: null,
        currentTurnPlayerId: nextTurn,
        hasDrawnThisTurn: false,
        drawnPlayableCardId: null,
        statusMessage: `${getNickname(state.players, pid)} süre dolduğu için 1 kart çekti.`,
      };
    },

    onPlayerLeave(state: OneCardGameState, playerId: string, permanent = false): OneCardGameState {
      if (state.phase === 'GAME_OVER') {
        return state;
      }
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      let nextTurnPlayerId = state.currentTurnPlayerId;
      let nextHasDrawn = state.hasDrawnThisTurn;
      let nextDrawnPlayable = state.drawnPlayableCardId;
      let nextPhaseEndsAt = state.phaseEndsAt;
      if (permanent && state.phase === 'PLAYING' && state.currentTurnPlayerId === playerId) {
        const prevActive = getActivePlayers(state).map((p) => p.id);
        nextTurnPlayerId = getNextPlayerId(prevActive, playerId, state.direction, 1);
        nextHasDrawn = false;
        nextDrawnPlayable = null;
        nextPhaseEndsAt = currentNow + state.settings.turnDurationSeconds * 1_000;
      }

      const nextCatchable =
        permanent && state.catchablePlayerId === playerId ? null : state.catchablePlayerId;

      return {
        ...state,
        clockMs: currentNow,
        phaseEndsAt: nextPhaseEndsAt,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        catchablePlayerId: nextCatchable,
        currentTurnPlayerId: nextTurnPlayerId,
        hasDrawnThisTurn: nextHasDrawn,
        drawnPlayableCardId: nextDrawnPlayable,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };
    },

    onPlayerReturn(state: OneCardGameState, playerId: string): OneCardGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: OneCardGameState): OneCardGamePublicState {
      return {
        phase: state.phase,
        handIndex: state.handIndex,
        totalHands: state.settings.totalHands,
        topCard: state.topCard,
        activeColor: state.activeColor,
        direction: state.direction,
        drawPileCount: state.drawPile.length,
        currentTurnPlayerId: state.currentTurnPlayerId,
        currentTurnNickname: getNickname(state.players, state.currentTurnPlayerId),
        catchablePlayerId: state.catchablePlayerId,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          handCount: (state.handsByPlayerId[p.id] ?? []).length,
          hasCalledOneCard: Boolean(state.calledOneCardByPlayerId[p.id]),
          score: state.scores[p.id] ?? 0,
        })),
        handResult: state.handResult,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: OneCardGameState, playerId: string): OneCardGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const hand = state.handsByPlayerId[playerId] ?? [];
      const isMyTurn = state.phase === 'PLAYING' && state.currentTurnPlayerId === playerId;
      const playableCardIds = isMyTurn
        ? state.hasDrawnThisTurn && state.drawnPlayableCardId
          ? [state.drawnPlayableCardId]
          : hand.filter((c) => canPlayOneCard(c, state.topCard, state.activeColor)).map((c) => c.id)
        : [];
      const canCallOneCard =
        state.phase === 'PLAYING' &&
        !state.calledOneCardByPlayerId[playerId] &&
        (hand.length === 1 || (hand.length === 2 && isMyTurn));

      return {
        hand: [...hand],
        isMyTurn,
        hasDrawnThisTurn: isMyTurn ? state.hasDrawnThisTurn : false,
        drawnPlayableCardId: isMyTurn ? state.drawnPlayableCardId : null,
        playableCardIds,
        canCallOneCard,
      };
    },

    isFinished(state: OneCardGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: OneCardGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const oneCardGame = createOneCardGame();
