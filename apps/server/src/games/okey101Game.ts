import {
  DEFAULT_OKEY101_SETTINGS,
  ERROR_CODES,
  OKEY101_GAME_ID,
  OKEY101_MAX_PLAYERS,
  OKEY101_MIN_PLAYERS,
  buildStandingsFromScores,
  calculateOkeyHandPenalty,
  createOkey106TileSet,
  deriveOkeySpec,
  isRealOkeyTile,
  okey101ActionSchema,
  okey101SettingsSchema,
  validateOkeyMeld,
  validateOkeyPair,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type Okey101Action,
  type Okey101HandPenaltyRow,
  type Okey101HandResult,
  type Okey101Phase,
  type Okey101PrivateState,
  type Okey101PublicState,
  type Okey101Settings,
  type Okey101TurnStage,
  type OkeyOpenedMeld,
  type OkeySpec,
  type OkeyTile,
} from '@parti/shared';

export interface Okey101ModuleDeps {
  rng?: () => number;
  now?: () => number;
}

interface Okey101PlayerInternal {
  id: string;
  nickname: string;
  hand: OkeyTile[];
  hasOpened: boolean;
  openedMode: 'series' | 'pairs' | null;
  totalPenalty: number;
  lastDrawnTileId: string | null;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface Okey101GameState {
  phase: Okey101Phase;
  settings: Okey101Settings;
  handIndex: number;
  totalHands: number;
  dealerStartIndex: number;
  currentTurnIndex: number;
  turnStage: Okey101TurnStage;
  indicatorTile: OkeyTile;
  okeySpec: OkeySpec;
  deck: OkeyTile[];
  discardPile: Array<{ tile: OkeyTile; playerId: string; nickname: string }>;
  openedMelds: OkeyOpenedMeld[];
  meldSeq: number;
  players: Okey101PlayerInternal[];
  hostPlayerId: string;
  handResult: Okey101HandResult | null;
  phaseEndsAt: number | null;
  winnerIds: string[];
  statusMessage: string | null;
}

const HAND_RESULT_DURATION_MS = 9_000;

function shuffleTiles(tiles: readonly OkeyTile[], rng: () => number): OkeyTile[] {
  const arr = [...tiles];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function computeWinnerIds(players: readonly Okey101PlayerInternal[]): string[] {
  const active = players.filter((p) => !p.isRemoved);
  const pool = active.length > 0 ? active : players;
  if (pool.length === 0) return [];
  const best = Math.min(...pool.map((p) => p.totalPenalty));
  return pool.filter((p) => p.totalPenalty === best).map((p) => p.id);
}

function findNextActivePlayerIndex(
  players: readonly Okey101PlayerInternal[],
  fromIdx: number,
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (fromIdx + offset) % n;
    if (!players[idx]!.isRemoved) {
      return idx;
    }
  }
  return fromIdx;
}

function findFirstActivePlayerIndex(
  players: readonly Okey101PlayerInternal[],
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

export function createOkey101Game(
  deps: Okey101ModuleDeps = {},
): GameModule<
  Okey101GameState,
  Okey101PublicState,
  Okey101PrivateState,
  Okey101Action,
  Okey101Settings
> {
  const rng = deps.rng ?? Math.random;
  const nowFn = deps.now ?? Date.now;

  function dealNewHand(
    players: readonly Okey101PlayerInternal[],
    hostPlayerId: string,
    settings: Okey101Settings,
    handIndex: number,
    dealerStartIndex: number,
    meldSeq: number,
    now: number,
  ): Okey101GameState {
    const pool = shuffleTiles(createOkey106TileSet(), rng);
    // Gösterge sahte okey olamaz
    const indIdx = pool.findIndex((t) => !t.isFakeOkey);
    const indicatorTile = pool.splice(indIdx >= 0 ? indIdx : 0, 1)[0]!;
    const okeySpec = deriveOkeySpec(indicatorTile);

    const startIdx = findFirstActivePlayerIndex(players, dealerStartIndex);
    const nextPlayers: Okey101PlayerInternal[] = players.map((p, idx) => {
      if (p.isRemoved) {
        return {
          ...p,
          hand: [],
          hasOpened: false,
          openedMode: null,
          lastDrawnTileId: null,
        };
      }
      const count = idx === startIdx ? 22 : 21;
      const dealt = pool.splice(0, count);
      return {
        ...p,
        hand: dealt,
        hasOpened: false,
        openedMode: null,
        lastDrawnTileId: idx === startIdx ? (dealt[dealt.length - 1]?.id ?? null) : null,
      };
    });

    return {
      phase: 'PLAYING',
      settings,
      handIndex,
      totalHands: settings.handCount,
      dealerStartIndex: startIdx,
      currentTurnIndex: startIdx,
      turnStage: 'DISCARD',
      indicatorTile,
      okeySpec,
      deck: pool,
      discardPile: [],
      openedMelds: [],
      meldSeq,
      players: nextPlayers,
      hostPlayerId,
      handResult: null,
      phaseEndsAt: now + settings.turnDurationSeconds * 1_000,
      winnerIds: [],
      statusMessage: `${handIndex + 1}. el başladı! İlk taş atışı: ${nextPlayers[startIdx]!.nickname}`,
    };
  }

  function finishHand(
    state: Okey101GameState,
    finisherId: string | null,
    finishedWithOkey: boolean,
    reason: string,
    now: number,
  ): Okey101GameState {
    const finisher = finisherId ? (state.players.find((p) => p.id === finisherId) ?? null) : null;

    const rows: Okey101HandPenaltyRow[] = [];
    const nextPlayers = state.players.map((p) => {
      const isFinisher = p.id === finisherId;
      const handPenalty = calculateOkeyHandPenalty(
        p.hand,
        p.hasOpened,
        isFinisher,
        finishedWithOkey,
        state.okeySpec,
      );
      const totalPenalty = p.totalPenalty + handPenalty;
      rows.push({
        playerId: p.id,
        nickname: p.nickname,
        hasOpened: p.hasOpened,
        handPenalty,
        totalPenalty,
        isFinisher,
      });
      return {
        ...p,
        totalPenalty,
      };
    });

    const handResult: Okey101HandResult = {
      handIndex: state.handIndex,
      finisherId,
      finisherNickname: finisher?.nickname ?? null,
      finishedWithOkey,
      reason,
      rows,
    };

    const isLastHand = state.handIndex + 1 >= state.totalHands;
    const winnerIds = isLastHand ? computeWinnerIds(nextPlayers) : [];

    return {
      ...state,
      phase: isLastHand ? 'GAME_OVER' : 'HAND_RESULT',
      players: nextPlayers,
      handResult,
      phaseEndsAt: isLastHand ? null : now + HAND_RESULT_DURATION_MS,
      winnerIds,
      statusMessage: reason,
    };
  }

  function executeDiscard(
    state: Okey101GameState,
    playerIdx: number,
    tileId: string,
    now: number,
  ): Okey101GameState {
    const actor = state.players[playerIdx]!;
    const idx = actor.hand.findIndex((t) => t.id === tileId);
    const tile = actor.hand[idx]!;
    const nextHand = [...actor.hand.slice(0, idx), ...actor.hand.slice(idx + 1)];

    const nextPlayers = state.players.map((p, i) =>
      i === playerIdx ? { ...p, hand: nextHand, lastDrawnTileId: null } : p,
    );
    const nextDiscardPile = [
      ...state.discardPile,
      { tile, playerId: actor.id, nickname: actor.nickname },
    ];

    const updated: Okey101GameState = {
      ...state,
      players: nextPlayers,
      discardPile: nextDiscardPile,
    };

    // Oyuncu son taşını atıp elini bitirdi!
    if (nextHand.length === 0) {
      const finishedWithOkey = isRealOkeyTile(tile, state.okeySpec);
      const reason = finishedWithOkey
        ? `${actor.nickname} OKEY ile bitirdi! Diğer oyuncuların cezası iki katına çıktı!`
        : `${actor.nickname} elini bitirdi!`;
      return finishHand(updated, actor.id, finishedWithOkey, reason, now);
    }

    // Deste tükendiyse el sona erer
    if (updated.deck.length === 0) {
      return finishHand(updated, null, false, 'Destede taş kalmadı! El tamamlandı.', now);
    }

    const nextTurnIdx = findNextActivePlayerIndex(nextPlayers, playerIdx);
    return {
      ...updated,
      currentTurnIndex: nextTurnIdx,
      turnStage: 'DRAW',
      phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
      statusMessage: `Sıra: ${nextPlayers[nextTurnIdx]!.nickname} (Taş çek)`,
    };
  }

  return {
    id: OKEY101_GAME_ID,
    name: '101 Okey',
    description:
      'Klasik 106 taşlı Türk 101 Okey! En az 101 puanlık perlerle veya 5 çiftle el aç, taş işle, en az cezayı al!',
    minPlayers: OKEY101_MIN_PLAYERS,
    maxPlayers: OKEY101_MAX_PLAYERS,
    minPlayersToContinue: OKEY101_MIN_PLAYERS,
    matchFormat: 'all-players',
    actionSchema: okey101ActionSchema,
    settingsSchema: okey101SettingsSchema,

    createInitialState(
      players: readonly GamePlayerInfo[],
      rawSettings?: Okey101Settings,
    ): Okey101GameState {
      const settings: Okey101Settings = rawSettings
        ? okey101SettingsSchema.parse(rawSettings)
        : DEFAULT_OKEY101_SETTINGS;
      const now = nowFn();
      const basePlayers: Okey101PlayerInternal[] = players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        hand: [],
        hasOpened: false,
        openedMode: null,
        totalPenalty: 0,
        lastDrawnTileId: null,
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
            state.meldSeq,
            now,
          ),
        };
      }

      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun şu anda aktif değil.',
        };
      }

      const actor = state.players[state.currentTurnIndex];
      if (!actor || actor.id !== playerId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sıra henüz sende değil.',
        };
      }

      if (action.type === 'DRAW_DECK') {
        if (state.turnStage !== 'DRAW') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Zaten taş çektin; şimdi per açabilir veya taş atabilirsin.',
          };
        }
        if (state.deck.length === 0) {
          return {
            ok: true,
            state: finishHand(state, null, false, 'Destede taş kalmadı!', now),
          };
        }
        const nextDeck = [...state.deck];
        const drawn = nextDeck.pop()!;
        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex
            ? { ...p, hand: [...p.hand, drawn], lastDrawnTileId: drawn.id }
            : p,
        );
        return {
          ok: true,
          state: {
            ...state,
            deck: nextDeck,
            players: nextPlayers,
            turnStage: 'DISCARD',
            statusMessage: `${actor.nickname} desteden taş çekti.`,
          },
        };
      }

      if (action.type === 'DRAW_DISCARD') {
        if (state.turnStage !== 'DRAW') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Zaten taş çektin.',
          };
        }
        if (state.discardPile.length === 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Yerde çekilecek atılmış taş yok.',
          };
        }
        const nextDiscard = [...state.discardPile];
        const taken = nextDiscard.pop()!;
        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex
            ? { ...p, hand: [...p.hand, taken.tile], lastDrawnTileId: taken.tile.id }
            : p,
        );
        return {
          ok: true,
          state: {
            ...state,
            discardPile: nextDiscard,
            players: nextPlayers,
            turnStage: 'DISCARD',
            statusMessage: `${actor.nickname} yerden atılan taşı aldı.`,
          },
        };
      }

      if (action.type === 'OPEN_SERIES') {
        if (state.turnStage !== 'DISCARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'El açmadan önce taş çekmelisin.',
          };
        }
        if (actor.hasOpened) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Elini zaten açtın; yeni per için Per Ekle kullan.',
          };
        }

        const handMap = new Map(actor.hand.map((t) => [t.id, t]));
        const usedIds = new Set<string>();
        const validatedMelds: Array<{ kind: 'group' | 'run'; tiles: OkeyTile[]; points: number }> =
          [];
        let totalPoints = 0;

        for (const meldIds of action.melds) {
          const meldTiles: OkeyTile[] = [];
          for (const id of meldIds) {
            if (usedIds.has(id)) {
              return {
                ok: false,
                code: ERROR_CODES.VALIDATION_ERROR,
                message: 'Aynı taş birden fazla perde kullanılamaz.',
              };
            }
            const t = handMap.get(id);
            if (!t) {
              return {
                ok: false,
                code: ERROR_CODES.VALIDATION_ERROR,
                message: 'Seçilen taşlardan biri ıstakanda bulunmuyor.',
              };
            }
            usedIds.add(id);
            meldTiles.push(t);
          }
          const valid = validateOkeyMeld(meldTiles, state.okeySpec);
          if (!valid) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message:
                'Geçersiz per bulundu. Her per 3-4’lü grup veya aynı renkte ardışık seri olmalı.',
            };
          }
          totalPoints += valid.points;
          validatedMelds.push({
            kind: valid.kind,
            tiles: valid.orderedTiles,
            points: valid.points,
          });
        }

        if (totalPoints < 101) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: `El açmak için en az 101 puan gerekiyor (şu an: ${totalPoints}).`,
          };
        }

        const remainingHand = actor.hand.filter((t) => !usedIds.has(t.id));
        if (remainingHand.length < 1) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Elini bitirmek için atacak en az 1 taş bırakmalısın.',
          };
        }

        let seq = state.meldSeq;
        const added: OkeyOpenedMeld[] = validatedMelds.map((m) => {
          seq += 1;
          return {
            id: `meld-${seq}`,
            ownerId: actor.id,
            ownerNickname: actor.nickname,
            kind: m.kind,
            tiles: m.tiles,
            points: m.points,
          };
        });

        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex
            ? { ...p, hand: remainingHand, hasOpened: true, openedMode: 'series' as const }
            : p,
        );

        return {
          ok: true,
          state: {
            ...state,
            meldSeq: seq,
            openedMelds: [...state.openedMelds, ...added],
            players: nextPlayers,
            statusMessage: `${actor.nickname} ${totalPoints} puanla elini açtı!`,
          },
        };
      }

      if (action.type === 'OPEN_PAIRS') {
        if (state.turnStage !== 'DISCARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Çift açmadan önce taş çekmelisin.',
          };
        }
        if (actor.hasOpened) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Elini zaten açtın.',
          };
        }
        if (action.pairs.length < 5) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Çift açmak için en az 5 geçerli çift gerekiyor.',
          };
        }

        const handMap = new Map(actor.hand.map((t) => [t.id, t]));
        const usedIds = new Set<string>();
        const pairMelds: Array<{ tiles: OkeyTile[]; points: number }> = [];

        for (const [idA, idB] of action.pairs) {
          if (idA === idB || usedIds.has(idA) || usedIds.has(idB)) {
            return {
              ok: false,
              code: ERROR_CODES.VALIDATION_ERROR,
              message: 'Aynı taş birden fazla çiftte kullanılamaz.',
            };
          }
          const tA = handMap.get(idA);
          const tB = handMap.get(idB);
          if (!tA || !tB) {
            return {
              ok: false,
              code: ERROR_CODES.VALIDATION_ERROR,
              message: 'Seçilen taşlar ıstakanda bulunmuyor.',
            };
          }
          const check = validateOkeyPair([tA, tB], state.okeySpec);
          if (!check.valid) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz çift: iki taş aynı renk ve aynı sayı olmalıdır.',
            };
          }
          usedIds.add(idA);
          usedIds.add(idB);
          pairMelds.push({ tiles: [tA, tB], points: check.points });
        }

        const remainingHand = actor.hand.filter((t) => !usedIds.has(t.id));
        if (remainingHand.length < 1) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Atacak en az 1 taş bırakmalısın.',
          };
        }

        let seq = state.meldSeq;
        const added: OkeyOpenedMeld[] = pairMelds.map((pm) => {
          seq += 1;
          return {
            id: `meld-${seq}`,
            ownerId: actor.id,
            ownerNickname: actor.nickname,
            kind: 'pair',
            tiles: pm.tiles,
            points: pm.points,
          };
        });

        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex
            ? { ...p, hand: remainingHand, hasOpened: true, openedMode: 'pairs' as const }
            : p,
        );

        return {
          ok: true,
          state: {
            ...state,
            meldSeq: seq,
            openedMelds: [...state.openedMelds, ...added],
            players: nextPlayers,
            statusMessage: `${actor.nickname} ${pairMelds.length} çift ile elini açtı!`,
          },
        };
      }

      if (action.type === 'ADD_MELD') {
        if (state.turnStage !== 'DISCARD' || !actor.hasOpened) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Ek per açmak için önce elini açmış ve taş çekmiş olmalısın.',
          };
        }
        const handMap = new Map(actor.hand.map((t) => [t.id, t]));
        const uniqueIds = new Set(action.tileIds);
        if (uniqueIds.size !== action.tileIds.length) {
          return {
            ok: false,
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Aynı taş tekrar seçilemez.',
          };
        }
        const tiles: OkeyTile[] = [];
        for (const id of action.tileIds) {
          const t = handMap.get(id);
          if (!t) {
            return {
              ok: false,
              code: ERROR_CODES.VALIDATION_ERROR,
              message: 'Taş ıstakanda bulunamadı.',
            };
          }
          tiles.push(t);
        }
        let addedKind: OkeyOpenedMeld['kind'];
        let orderedTiles: OkeyTile[];
        let points: number;

        if (actor.openedMode === 'pairs') {
          if (tiles.length !== 2) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Çift açan oyuncular yalnızca 2 taşlı çift ekleyebilir.',
            };
          }
          const pairCheck = validateOkeyPair([tiles[0]!, tiles[1]!], state.okeySpec);
          if (!pairCheck.valid) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz çift.',
            };
          }
          addedKind = 'pair';
          orderedTiles = tiles;
          points = pairCheck.points;
        } else {
          const valid = validateOkeyMeld(tiles, state.okeySpec);
          if (!valid) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz per.',
            };
          }
          addedKind = valid.kind;
          orderedTiles = valid.orderedTiles;
          points = valid.points;
        }
        const remaining = actor.hand.filter((t) => !uniqueIds.has(t.id));
        if (remaining.length < 1) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Elini bitirmek için atacak 1 taş bırakmalısın.',
          };
        }

        const seq = state.meldSeq + 1;
        const added: OkeyOpenedMeld = {
          id: `meld-${seq}`,
          ownerId: actor.id,
          ownerNickname: actor.nickname,
          kind: addedKind,
          tiles: orderedTiles,
          points,
        };
        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex ? { ...p, hand: remaining } : p,
        );
        return {
          ok: true,
          state: {
            ...state,
            meldSeq: seq,
            openedMelds: [...state.openedMelds, added],
            players: nextPlayers,
            statusMessage:
              addedKind === 'pair'
                ? `${actor.nickname} masaya yeni çift ekledi.`
                : `${actor.nickname} masaya yeni per ekledi (+${points}).`,
          },
        };
      }

      if (action.type === 'LAY_OFF') {
        if (state.turnStage !== 'DISCARD' || !actor.hasOpened) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Taş işlemek için önce elini açmış ve taş çekmiş olmalısın.',
          };
        }
        if (actor.openedMode === 'pairs') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Çift açan oyuncular masadaki perlere taş işleyemez.',
          };
        }
        const tile = actor.hand.find((t) => t.id === action.tileId);
        if (!tile) {
          return {
            ok: false,
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'İşlenecek taş ıstakanda bulunamadı.',
          };
        }
        if (actor.hand.length <= 1) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Son taşını işleyemezsin, masaya atarak bitirmelisin.',
          };
        }
        const targetIdx = state.openedMelds.findIndex((m) => m.id === action.targetMeldId);
        const target = state.openedMelds[targetIdx];
        if (!target || target.kind === 'pair') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu pere taş işlenemez.',
          };
        }

        const combinedValid = validateOkeyMeld([...target.tiles, tile], state.okeySpec);
        if (!combinedValid || combinedValid.kind !== target.kind) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu taş seçilen pere uymuyor.',
          };
        }

        const nextMelds = state.openedMelds.map((m, idx) =>
          idx === targetIdx
            ? {
                ...m,
                kind: combinedValid.kind,
                tiles: combinedValid.orderedTiles,
                points: combinedValid.points,
              }
            : m,
        );
        const nextPlayers = state.players.map((p, i) =>
          i === state.currentTurnIndex ? { ...p, hand: p.hand.filter((t) => t.id !== tile.id) } : p,
        );

        return {
          ok: true,
          state: {
            ...state,
            openedMelds: nextMelds,
            players: nextPlayers,
            statusMessage: `${actor.nickname} masadaki pere taş işledi!`,
          },
        };
      }

      if (action.type === 'DISCARD') {
        if (state.turnStage !== 'DISCARD') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Taş atmadan önce desteden veya yerden taş çekmelisin.',
          };
        }
        if (!actor.hand.some((t) => t.id === action.tileId)) {
          return {
            ok: false,
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Atılacak taş ıstakanda bulunamadı.',
          };
        }
        return {
          ok: true,
          state: executeDiscard(state, state.currentTurnIndex, action.tileId, now),
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz 101 Okey hamlesi.',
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
          state.meldSeq,
          now,
        );
      }

      // Süre aşımı: DRAW aşamasındaysa desteden çekip çektiği taşı otomatik at; DISCARD'daysa son çektiği/rastgele taşı at
      let working = state;
      const actorIdx = working.currentTurnIndex;
      if (working.turnStage === 'DRAW') {
        if (working.deck.length === 0) {
          return finishHand(working, null, false, 'Destede taş kalmadı! El tamamlandı.', now);
        }
        const nextDeck = [...working.deck];
        const drawn = nextDeck.pop()!;
        const nextPlayers = working.players.map((p, i) =>
          i === actorIdx ? { ...p, hand: [...p.hand, drawn], lastDrawnTileId: drawn.id } : p,
        );
        working = {
          ...working,
          deck: nextDeck,
          players: nextPlayers,
          turnStage: 'DISCARD',
        };
      }

      const actor = working.players[actorIdx]!;
      const preferred =
        (actor.lastDrawnTileId && actor.hand.find((t) => t.id === actor.lastDrawnTileId)) ||
        actor.hand.find((t) => !isRealOkeyTile(t, working.okeySpec)) ||
        actor.hand[0];
      if (!preferred) {
        return working;
      }
      return executeDiscard(working, actorIdx, preferred.id, now);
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
          lastDrawnTileId: permanent ? null : p.lastDrawnTileId,
        };
      });
      if (!changed) return state;

      const nextState: Okey101GameState = { ...state, players: nextPlayers };
      if (!permanent || state.phase !== 'PLAYING') {
        return nextState;
      }

      const activePlayers = nextPlayers.filter((p) => !p.isRemoved);
      if (activePlayers.length <= 1) {
        const finished = finishHand(
          nextState,
          activePlayers[0]?.id ?? null,
          false,
          'Oyuncu ayrıldığı için el sona erdi.',
          now,
        );
        return {
          ...finished,
          phase: 'GAME_OVER',
          phaseEndsAt: null,
          winnerIds: computeWinnerIds(finished.players),
          statusMessage: activePlayers[0]
            ? `${activePlayers[0].nickname} hükmen kazandı!`
            : 'Oyun sona erdi.',
        };
      }

      const currentActor = nextPlayers[nextState.currentTurnIndex];
      if (!currentActor || currentActor.id === playerId || currentActor.isRemoved) {
        const nextTurnIdx = findNextActivePlayerIndex(nextPlayers, nextState.currentTurnIndex);
        return {
          ...nextState,
          currentTurnIndex: nextTurnIdx,
          turnStage: 'DRAW',
          phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
          statusMessage: `Sıra: ${nextPlayers[nextTurnIdx]!.nickname} (Taş çek)`,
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

    getPublicState(state): Okey101PublicState {
      const actor = state.players[state.currentTurnIndex];
      const top =
        state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1]! : null;
      return {
        phase: state.phase,
        handIndex: state.handIndex,
        totalHands: state.totalHands,
        currentTurnPlayerId: actor?.id ?? '',
        currentTurnNickname: actor?.nickname ?? '',
        turnStage: state.turnStage,
        indicatorTile: state.indicatorTile,
        okeySpec: state.okeySpec,
        deckRemaining: state.deck.length,
        topDiscard: top ? top.tile : null,
        topDiscardByNickname: top ? top.nickname : null,
        openedMelds: state.openedMelds,
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          tileCount: p.hand.length,
          hasOpened: p.hasOpened,
          openedMode: p.openedMode,
          totalPenalty: p.totalPenalty,
          score: p.totalPenalty,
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

    getPrivateState(state, playerId): Okey101PrivateState {
      const me = state.players.find((p) => p.id === playerId);
      const actor = state.players[state.currentTurnIndex];
      return {
        hand: me ? [...me.hand] : [],
        isMyTurn: state.phase === 'PLAYING' && actor?.id === playerId,
        turnStage: state.turnStage,
        hasOpened: Boolean(me?.hasOpened),
        openedMode: me?.openedMode ?? null,
        lastDrawnTileId: me?.lastDrawnTileId ?? null,
      };
    },

    isFinished(state): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state): GameFinalStanding[] {
      // Aktif oyuncular önce sıralanır; en düşük ceza puanı kazanır (rank 1)
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: (p.isRemoved ? -1_000_000 : 0) - p.totalPenalty,
        })),
      );
    },
  };
}

export const okey101Game = createOkey101Game();
