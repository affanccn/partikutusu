import {
  ERROR_CODES,
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_GAME_ID,
  HIGHER_LOWER_MAX_PLAYERS,
  HIGHER_LOWER_MIN_PLAYERS,
  HIGHER_LOWER_MIN_PLAYERS_TO_CONTINUE,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  HIGHER_LOWER_REVEAL_DURATION_MS,
  buildStandingsFromScores,
  formatHigherLowerValue,
  getCorrectChoice,
  higherLowerGameActionSchema,
  higherLowerSettingsSchema,
  isGuessCorrect,
  selectInitialPair,
  selectNextRightItem,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type HigherLowerCategoryMeta,
  type HigherLowerChoice,
  type HigherLowerGameAction,
  type HigherLowerGamePhase,
  type HigherLowerGamePrivateState,
  type HigherLowerGamePublicState,
  type HigherLowerItem,
  type HigherLowerPublicCard,
  type HigherLowerRevealChoice,
  type HigherLowerRoundReveal,
  type HigherLowerSettings,
} from '@parti/shared';
import { HIGHER_LOWER_ALL_ITEMS } from '@parti/shared/higher-lower/all';
import { resolveNow, type PartyPackDeps } from './partyPackHelpers';

export interface HigherLowerGameDeps extends PartyPackDeps {
  categoriesMeta?: readonly HigherLowerCategoryMeta[];
  itemsByCategory?: Readonly<Record<string, readonly HigherLowerItem[]>>;
}

export interface HigherLowerGameState {
  settings: HigherLowerSettings;
  phase: HigherLowerGamePhase;
  roundIndex: number;
  currentCategoryId: string;
  leftItem: HigherLowerItem;
  rightItem: HigherLowerItem;
  usedIdsByCategory: Record<string, string[]>;
  recentIdsByCategory: Record<string, string[]>;
  recentCategoryIds: string[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  lives: Record<string, number>;
  currentStreaks: Record<string, number>;
  bestStreaks: Record<string, number>;
  choicesByPlayerId: Record<string, HigherLowerChoice>;
  reveal: HigherLowerRoundReveal | null;
  winnerIds: string[];
  statusMessage: string | null;
}

export function createHigherLowerGame(
  deps: HigherLowerGameDeps = {},
): GameModule<
  HigherLowerGameState,
  HigherLowerGamePublicState,
  HigherLowerGamePrivateState,
  HigherLowerGameAction,
  HigherLowerSettings
> {
  const rng = deps.rng ?? Math.random;
  const now = resolveNow(deps);
  const categoriesMeta =
    deps.categoriesMeta && deps.categoriesMeta.length > 0
      ? deps.categoriesMeta
      : HIGHER_LOWER_CATEGORIES_META;
  const itemsByCategory = deps.itemsByCategory ?? HIGHER_LOWER_ALL_ITEMS;

  const metaById = new Map<string, HigherLowerCategoryMeta>(
    categoriesMeta.map((meta) => [meta.id, meta]),
  );

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const getMeta = (categoryId: string): HigherLowerCategoryMeta =>
    metaById.get(categoryId) ?? categoriesMeta[0]!;

  const pickCategoryId = (
    selectedCategoryId: string,
    recentCategoryIds: readonly string[],
  ): string => {
    if (selectedCategoryId !== HIGHER_LOWER_MIXED_CATEGORY_ID && metaById.has(selectedCategoryId)) {
      return selectedCategoryId;
    }
    const recentSet = new Set(recentCategoryIds);
    const fresh = categoriesMeta.filter((m) => !recentSet.has(m.id));
    const pool = fresh.length > 0 ? fresh : categoriesMeta;
    const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    return pool[idx]!.id;
  };

  const buildFreshPairForCategory = (
    categoryId: string,
    roundIndex: number,
  ): {
    leftItem: HigherLowerItem;
    rightItem: HigherLowerItem;
    usedIds: string[];
    recentIds: string[];
  } => {
    const meta = getMeta(categoryId);
    const items = itemsByCategory[meta.id] ?? [];
    const initial = selectInitialPair(items, meta, rng);
    if (!initial) {
      throw new Error(`Kategori için geçerli çift oluşturulamadı: ${meta.id}`);
    }
    if (roundIndex <= 0) {
      return initial;
    }
    const nextRight = selectNextRightItem(
      items,
      initial.leftItem,
      meta,
      [initial.leftItem.id],
      [initial.leftItem.id],
      roundIndex,
      rng,
    );
    if (!nextRight) {
      return initial;
    }
    return {
      leftItem: initial.leftItem,
      rightItem: nextRight.item,
      usedIds: nextRight.usedIds,
      recentIds: nextRight.recentIds,
    };
  };

  const isPlayerAlive = (state: HigherLowerGameState, playerId: string): boolean =>
    !state.removedPlayerIds.includes(playerId) && (state.lives[playerId] ?? 0) > 0;

  const getConnectedAlivePlayers = (state: HigherLowerGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) => isPlayerAlive(state, p.id) && !state.disconnectedPlayerIds.includes(p.id),
    );

  const getAlivePlayers = (state: HigherLowerGameState): GamePlayerInfo[] =>
    state.players.filter((p) => isPlayerAlive(state, p.id));

  const computeWinnerIds = (state: HigherLowerGameState): string[] => {
    const nonRemoved = state.players.filter((p) => !state.removedPlayerIds.includes(p.id));
    const alive = nonRemoved.filter((p) => (state.lives[p.id] ?? 0) > 0);
    const candidates =
      alive.length > 0 ? alive : nonRemoved.length > 0 ? nonRemoved : state.players;
    if (candidates.length === 0) {
      return [];
    }

    const sorted = [...candidates].sort((a, b) => {
      const scoreDiff = (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      const livesDiff = (state.lives[b.id] ?? 0) - (state.lives[a.id] ?? 0);
      if (livesDiff !== 0) return livesDiff;
      return (state.bestStreaks[b.id] ?? 0) - (state.bestStreaks[a.id] ?? 0);
    });

    const top = sorted[0]!;
    const topScore = state.scores[top.id] ?? 0;
    const topLives = state.lives[top.id] ?? 0;
    const topStreak = state.bestStreaks[top.id] ?? 0;

    return sorted
      .filter(
        (p) =>
          (state.scores[p.id] ?? 0) === topScore &&
          (state.lives[p.id] ?? 0) === topLives &&
          (state.bestStreaks[p.id] ?? 0) === topStreak,
      )
      .map((p) => p.id);
  };

  const finalizeGuessingRound = (
    state: HigherLowerGameState,
    currentNow: number,
  ): HigherLowerGameState => {
    const meta = getMeta(state.currentCategoryId);
    const correctChoice = getCorrectChoice(state.leftItem.value, state.rightItem.value);
    const nextScores = { ...state.scores };
    const nextLives = { ...state.lives };
    const nextCurrentStreaks = { ...state.currentStreaks };
    const nextBestStreaks = { ...state.bestStreaks };

    const choices: HigherLowerRevealChoice[] = [];
    let correctCount = 0;

    for (const player of state.players) {
      if (!isPlayerAlive(state, player.id)) {
        continue;
      }
      const choice = state.choicesByPlayerId[player.id] ?? null;
      const isCorrect =
        choice !== null && isGuessCorrect(state.leftItem.value, state.rightItem.value, choice);

      if (isCorrect) {
        correctCount += 1;
        nextScores[player.id] = (nextScores[player.id] ?? 0) + 1;
        const streak = (nextCurrentStreaks[player.id] ?? 0) + 1;
        nextCurrentStreaks[player.id] = streak;
        nextBestStreaks[player.id] = Math.max(nextBestStreaks[player.id] ?? 0, streak);
      } else {
        nextLives[player.id] = Math.max(0, (nextLives[player.id] ?? 0) - 1);
        nextCurrentStreaks[player.id] = 0;
      }

      const livesAfter = nextLives[player.id] ?? 0;
      choices.push({
        playerId: player.id,
        nickname: player.nickname,
        choice,
        isCorrect,
        livesAfter,
        eliminatedThisRound: livesAfter === 0,
      });
    }

    const rightFormattedValue = formatHigherLowerValue(state.rightItem.value, meta);

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + HIGHER_LOWER_REVEAL_DURATION_MS,
      scores: nextScores,
      lives: nextLives,
      currentStreaks: nextCurrentStreaks,
      bestStreaks: nextBestStreaks,
      reveal: {
        rightValue: state.rightItem.value,
        rightFormattedValue,
        correctChoice,
        choices,
      },
      statusMessage:
        correctCount > 0
          ? `${correctCount} oyuncu doğru bildi! (+1 puan)`
          : 'Bu turda kimse doğru bilemedi!',
    };
  };

  const advanceRoundOrFinish = (
    state: HigherLowerGameState,
    currentNow: number,
  ): HigherLowerGameState => {
    const alivePlayers = getAlivePlayers(state);
    const nextRoundIndex = state.roundIndex + 1;
    const shouldEnd = alivePlayers.length <= 1 || nextRoundIndex >= state.settings.maxRounds;

    if (shouldEnd) {
      const winnerIds = computeWinnerIds(state);
      let statusMessage = 'Oyun bitti! İşte final sıralaması.';
      if (alivePlayers.length === 1) {
        statusMessage = `${alivePlayers[0]!.nickname} ayakta kalan son oyuncu oldu!`;
      } else if (alivePlayers.length === 0) {
        statusMessage = 'Herkesin canı bitti! Puanlara göre kazanan belirlendi.';
      }
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        winnerIds,
        statusMessage,
      };
    }

    const isMixed = state.settings.categoryId === HIGHER_LOWER_MIXED_CATEGORY_ID;
    const nextCategoryId = isMixed
      ? pickCategoryId(HIGHER_LOWER_MIXED_CATEGORY_ID, state.recentCategoryIds)
      : state.currentCategoryId;

    let nextLeft: HigherLowerItem;
    let nextRight: HigherLowerItem;
    const nextUsedByCategory = { ...state.usedIdsByCategory };
    const nextRecentByCategory = { ...state.recentIdsByCategory };
    const nextRecentCategoryIds = isMixed
      ? [...state.recentCategoryIds, nextCategoryId].slice(-Math.min(8, categoriesMeta.length - 1))
      : state.recentCategoryIds;

    if (isMixed) {
      const pair = buildFreshPairForCategory(nextCategoryId, nextRoundIndex);
      nextLeft = pair.leftItem;
      nextRight = pair.rightItem;
      nextUsedByCategory[nextCategoryId] = pair.usedIds;
      nextRecentByCategory[nextCategoryId] = pair.recentIds;
    } else {
      const meta = getMeta(nextCategoryId);
      const items = itemsByCategory[meta.id] ?? [];
      const candidateLeft = state.rightItem;
      const next = selectNextRightItem(
        items,
        candidateLeft,
        meta,
        state.usedIdsByCategory[nextCategoryId] ?? [candidateLeft.id],
        state.recentIdsByCategory[nextCategoryId] ?? [candidateLeft.id],
        nextRoundIndex,
        rng,
      );
      if (next) {
        nextLeft = candidateLeft;
        nextRight = next.item;
        nextUsedByCategory[nextCategoryId] = next.usedIds;
        nextRecentByCategory[nextCategoryId] = next.recentIds;
      } else {
        const pair = buildFreshPairForCategory(nextCategoryId, nextRoundIndex);
        nextLeft = pair.leftItem;
        nextRight = pair.rightItem;
        nextUsedByCategory[nextCategoryId] = pair.usedIds;
        nextRecentByCategory[nextCategoryId] = pair.recentIds;
      }
    }

    return {
      ...state,
      phase: 'GUESSING',
      roundIndex: nextRoundIndex,
      currentCategoryId: nextCategoryId,
      leftItem: nextLeft,
      rightItem: nextRight,
      usedIdsByCategory: nextUsedByCategory,
      recentIdsByCategory: nextRecentByCategory,
      recentCategoryIds: nextRecentCategoryIds,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.turnDurationSeconds * 1_000,
      choicesByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const maybeFinishGuessingEarly = (
    state: HigherLowerGameState,
    currentNow: number,
  ): HigherLowerGameState => {
    if (state.phase !== 'GUESSING') {
      return state;
    }
    const connectedAlive = getConnectedAlivePlayers(state);
    if (connectedAlive.length === 0) {
      return state;
    }
    const allSubmitted = connectedAlive.every((p) => state.choicesByPlayerId[p.id] !== undefined);
    if (!allSubmitted) {
      return state;
    }
    return finalizeGuessingRound(state, currentNow);
  };

  return {
    id: HIGHER_LOWER_GAME_ID,
    name: 'Yüksek mi Düşük mü?',
    description:
      'İki gerçek değer arasında yüksek mi düşük mü tahmin et! Doğru bilen +1 puan alır, yanlış bilen can kaybeder.',
    minPlayers: HIGHER_LOWER_MIN_PLAYERS,
    maxPlayers: HIGHER_LOWER_MAX_PLAYERS,
    minPlayersToContinue: HIGHER_LOWER_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: higherLowerGameActionSchema,
    settingsSchema: higherLowerSettingsSchema,

    validateSettings(_players: GamePlayerInfo[], settings: HigherLowerSettings): string | null {
      const { categoryId } = settings;
      if (categoryId !== HIGHER_LOWER_MIXED_CATEGORY_ID && !metaById.has(categoryId)) {
        return 'Seçilen kategori bulunamadı.';
      }
      return null;
    },

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<HigherLowerSettings>,
    ): HigherLowerGameState {
      const settings = higherLowerSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const firstCategoryId = pickCategoryId(settings.categoryId, []);
      const pair = buildFreshPairForCategory(firstCategoryId, 0);

      const scores: Record<string, number> = {};
      const lives: Record<string, number> = {};
      const currentStreaks: Record<string, number> = {};
      const bestStreaks: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
        lives[p.id] = settings.lives;
        currentStreaks[p.id] = 0;
        bestStreaks[p.id] = 0;
      }

      return {
        settings,
        phase: 'GUESSING',
        roundIndex: 0,
        currentCategoryId: firstCategoryId,
        leftItem: pair.leftItem,
        rightItem: pair.rightItem,
        usedIdsByCategory: { [firstCategoryId]: pair.usedIds },
        recentIdsByCategory: { [firstCategoryId]: pair.recentIds },
        recentCategoryIds: [firstCategoryId],
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.turnDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        lives,
        currentStreaks,
        bestStreaks,
        choicesByPlayerId: {},
        reveal: null,
        winnerIds: [],
        statusMessage: null,
      };
    },

    handleAction(
      state: HigherLowerGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<HigherLowerGameState> {
      const parsed = higherLowerGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      if (
        !state.players.some((p) => p.id === playerId) ||
        state.removedPlayerIds.includes(playerId)
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyundan çıkarıldığınız için hamle yapamazsınız.',
        };
      }

      const action = parsed.data;
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'SUBMIT_GUESS') {
        if (state.phase !== 'GUESSING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Şu anda tahmin zamanı değil.',
          };
        }
        if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turun süresi doldu.',
          };
        }
        if ((state.lives[playerId] ?? 0) <= 0) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Canınız bittiği için artık izleyicisiniz.',
          };
        }
        if (state.choicesByPlayerId[playerId] !== undefined) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Bu turda tahmininizi zaten gönderdiniz.',
          };
        }

        const nextState: HigherLowerGameState = {
          ...state,
          clockMs: currentNow,
          choicesByPlayerId: {
            ...state.choicesByPlayerId,
            [playerId]: action.choice,
          },
        };
        return { ok: true, state: maybeFinishGuessingEarly(nextState, currentNow) };
      }

      // NEXT_ROUND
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

    onTick(state: HigherLowerGameState, dtMs: number): HigherLowerGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'GUESSING') {
        return finalizeGuessingRound(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(
      state: HigherLowerGameState,
      playerId: string,
      permanent = false,
    ): HigherLowerGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;
      const nextLives = permanent ? { ...state.lives, [playerId]: 0 } : state.lives;

      const updated: HigherLowerGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        lives: nextLives,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (permanent && updated.phase !== 'GAME_OVER') {
        const aliveLeft = getAlivePlayers(updated);
        if (aliveLeft.length <= 1) {
          return {
            ...updated,
            phase: 'GAME_OVER',
            phaseEndsAt: null,
            winnerIds: computeWinnerIds(updated),
            statusMessage:
              aliveLeft.length === 1
                ? `${aliveLeft[0]!.nickname} ayakta kalan son oyuncu oldu!`
                : 'Oyun sona erdi.',
          };
        }
      }

      return maybeFinishGuessingEarly(updated, currentNow);
    },

    onPlayerReturn(state: HigherLowerGameState, playerId: string): HigherLowerGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: HigherLowerGameState): HigherLowerGamePublicState {
      const meta = getMeta(state.currentCategoryId);
      const alivePlayers = getAlivePlayers(state);
      const submittedCount = alivePlayers.filter(
        (p) => state.choicesByPlayerId[p.id] !== undefined,
      ).length;

      // GİZLİLİK KURALI: GUESSING fazında sağ kartın değeri ve spoiler verebilecek notu ASLA gönderilmez.
      const rightCard: HigherLowerPublicCard =
        state.phase === 'GUESSING'
          ? {
              id: state.rightItem.id,
              name: state.rightItem.name,
              emoji: state.rightItem.emoji,
              flag: state.rightItem.flag,
            }
          : {
              id: state.rightItem.id,
              name: state.rightItem.name,
              emoji: state.rightItem.emoji,
              flag: state.rightItem.flag,
              note: state.rightItem.note,
            };

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        maxRounds: state.settings.maxRounds,
        selectedCategoryId: state.settings.categoryId,
        categoryId: meta.id,
        categoryTitle: meta.title,
        categoryEmoji: meta.emoji,
        question: meta.question,
        higherLabel: meta.higherLabel,
        lowerLabel: meta.lowerLabel,
        sourceLabel: meta.sourceLabel,
        asOf: meta.asOf,
        isApproximate: meta.isApproximate,
        leftCard: {
          id: state.leftItem.id,
          name: state.leftItem.name,
          emoji: state.leftItem.emoji,
          flag: state.leftItem.flag,
          note: state.leftItem.note,
          value: state.leftItem.value,
          formattedValue: formatHigherLowerValue(state.leftItem.value, meta),
        },
        rightCard,
        submittedCount,
        aliveCount: alivePlayers.length,
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          score: state.scores[p.id] ?? 0,
          lives: state.lives[p.id] ?? 0,
          maxLives: state.settings.lives,
          currentStreak: state.currentStreaks[p.id] ?? 0,
          bestStreak: state.bestStreaks[p.id] ?? 0,
          isAlive: isPlayerAlive(state, p.id),
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
        })),
        reveal: state.reveal,
        winnerIds: [...state.winnerIds],
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(
      state: HigherLowerGameState,
      playerId: string,
    ): HigherLowerGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const myChoice = state.choicesByPlayerId[playerId] ?? null;
      return {
        myChoice,
        hasSubmitted: myChoice !== null,
        isAlive: isPlayerAlive(state, playerId),
        lives: state.lives[playerId] ?? 0,
        currentStreak: state.currentStreaks[playerId] ?? 0,
        bestStreak: state.bestStreaks[playerId] ?? 0,
      };
    },

    isFinished(state: HigherLowerGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: HigherLowerGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => {
          const isRemoved = state.removedPlayerIds.includes(p.id);
          const isAlive = !isRemoved && (state.lives[p.id] ?? 0) > 0;
          const tier = isAlive ? 2 : isRemoved ? 0 : 1;
          return {
            playerId: p.id,
            score: tier * 100_000 + (state.scores[p.id] ?? 0),
            tieBreaker: (state.lives[p.id] ?? 0) * 1_000 + (state.bestStreaks[p.id] ?? 0),
          };
        }),
      );
    },
  };
}

export const higherLowerGame = createHigherLowerGame();
