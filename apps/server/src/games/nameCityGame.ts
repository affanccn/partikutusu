import {
  EMPTY_NAME_CITY_ENTRIES,
  ERROR_CODES,
  NAME_CITY_CATEGORIES,
  NAME_CITY_GAME_ID,
  NAME_CITY_LETTERS,
  NAME_CITY_MAX_PLAYERS,
  NAME_CITY_MIN_PLAYERS,
  NAME_CITY_MIN_PLAYERS_TO_CONTINUE,
  NAME_CITY_REVEAL_DURATION_MS,
  NAME_CITY_STOP_COUNTDOWN_MS,
  nameCityGameActionSchema,
  nameCitySettingsSchema,
  normalizeCompactTurkishText,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type NameCityCategory,
  type NameCityCategoryScoreDetail,
  type NameCityEntries,
  type NameCityGameAction,
  type NameCityGamePhase,
  type NameCityGamePrivateState,
  type NameCityGamePublicState,
  type NameCityRevealPlayerResult,
  type NameCityReviewEntry,
  type NameCitySettings,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  pickUniqueItems,
  resolveNextInt,
  resolveNow,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface NameCityGameState {
  settings: NameCitySettings;
  phase: NameCityGamePhase;
  roundIndex: number;
  letters: string[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  entriesByPlayerId: Record<string, NameCityEntries>;
  submittedPlayerIds: string[];
  stopCallerNickname: string | null;
  challenges: Record<string, Record<NameCityCategory, string[]>>;
  approvedReviewPlayerIds: string[];
  revealResults: NameCityRevealPlayerResult[];
  statusMessage: string | null;
}

function createEmptyChallengeRecord(): Record<NameCityCategory, string[]> {
  return {
    isim: [],
    sehir: [],
    hayvan: [],
    bitki: [],
    esya: [],
  };
}

function startsWithExpectedLetter(rawText: string, letter: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return false;
  }
  const actualFirst = trimmed
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .slice(0, 1);
  const expectedFirst = letter
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .slice(0, 1);
  return actualFirst === expectedFirst;
}

export function createNameCityGame(
  deps: PartyPackDeps = {},
): GameModule<
  NameCityGameState,
  NameCityGamePublicState,
  NameCityGamePrivateState,
  NameCityGameAction,
  NameCitySettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const startReviewPhase = (state: NameCityGameState, currentNow: number): NameCityGameState => {
    const challenges: Record<string, Record<NameCityCategory, string[]>> = {};
    for (const p of state.players) {
      if (!state.removedPlayerIds.includes(p.id)) {
        challenges[p.id] = createEmptyChallengeRecord();
      }
    }

    return {
      ...state,
      phase: 'REVIEW',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.reviewDurationSeconds * 1_000,
      challenges,
      approvedReviewPlayerIds: [],
      statusMessage: 'Cevaplar açıldı! Şüpheli cevaplara itiraz edebilirsin.',
    };
  };

  const finalizeRoundScores = (state: NameCityGameState, currentNow: number): NameCityGameState => {
    const letter = state.letters[state.roundIndex]!;
    const activePlayers = state.players.filter((p) => !state.removedPlayerIds.includes(p.id));
    const otherVoterCount = Math.max(1, activePlayers.length - 1);

    const validMap = new Map<
      string,
      Record<
        NameCityCategory,
        { text: string; norm: string; rejected: boolean; wrongLetter: boolean }
      >
    >();
    const categoryValidCounts: Record<NameCityCategory, Map<string, number>> = {
      isim: new Map(),
      sehir: new Map(),
      hayvan: new Map(),
      bitki: new Map(),
      esya: new Map(),
    };
    const categoryTotalValidCount: Record<NameCityCategory, number> = {
      isim: 0,
      sehir: 0,
      hayvan: 0,
      bitki: 0,
      esya: 0,
    };

    const activeIdSet = new Set(activePlayers.map((p) => p.id));

    for (const player of activePlayers) {
      const entries = state.entriesByPlayerId[player.id] ?? EMPTY_NAME_CITY_ENTRIES;
      const playerChallenges = state.challenges[player.id] ?? createEmptyChallengeRecord();
      const record = {} as Record<
        NameCityCategory,
        { text: string; norm: string; rejected: boolean; wrongLetter: boolean }
      >;

      for (const cat of NAME_CITY_CATEGORIES) {
        const text = entries[cat] ?? '';
        const trimmed = text.trim();
        const wrongLetter = trimmed.length > 0 && !startsWithExpectedLetter(trimmed, letter);
        const challengers = (playerChallenges[cat] ?? []).filter((cid) => activeIdSet.has(cid));
        const rejected = challengers.length > otherVoterCount / 2;
        const norm = trimmed.length > 0 ? normalizeCompactTurkishText(trimmed) : '';

        record[cat] = { text: trimmed, norm, rejected, wrongLetter };

        if (trimmed.length > 0 && !wrongLetter && !rejected && norm.length > 0) {
          categoryTotalValidCount[cat] += 1;
          categoryValidCounts[cat].set(norm, (categoryValidCounts[cat].get(norm) ?? 0) + 1);
        }
      }

      validMap.set(player.id, record);
    }

    const nextScores = { ...state.scores };
    const revealResults: NameCityRevealPlayerResult[] = activePlayers.map((player) => {
      const rec = validMap.get(player.id)!;
      const details = {} as Record<NameCityCategory, NameCityCategoryScoreDetail>;
      let roundPoints = 0;

      for (const cat of NAME_CITY_CATEGORIES) {
        const info = rec[cat];
        let points = 0;
        if (info.text.length > 0 && !info.wrongLetter && !info.rejected && info.norm.length > 0) {
          const totalInCat = categoryTotalValidCount[cat];
          const sameCount = categoryValidCounts[cat].get(info.norm) ?? 0;
          if (totalInCat === 1) {
            points = 20;
          } else if (sameCount === 1) {
            points = 10;
          } else {
            points = 5;
          }
        }
        roundPoints += points;
        details[cat] = {
          text: info.text,
          points,
          rejectedByChallenge: info.rejected,
          wrongLetter: info.wrongLetter,
        };
      }

      nextScores[player.id] = (nextScores[player.id] ?? 0) + roundPoints;
      return {
        playerId: player.id,
        nickname: player.nickname,
        details,
        roundPoints,
      };
    });

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + NAME_CITY_REVEAL_DURATION_MS,
      scores: nextScores,
      revealResults,
      statusMessage: `${letter} harfi puanları hesaplandı!`,
    };
  };

  const advanceRoundOrFinish = (
    state: NameCityGameState,
    currentNow: number,
  ): NameCityGameState => {
    const nextRound = state.roundIndex + 1;
    if (nextRound >= state.letters.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'İsim Şehir bitti! İşte final puan tablosu.',
      };
    }

    return {
      ...state,
      phase: 'FILLING',
      roundIndex: nextRound,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.fillDurationSeconds * 1_000,
      entriesByPlayerId: {},
      submittedPlayerIds: [],
      stopCallerNickname: null,
      challenges: {},
      approvedReviewPlayerIds: [],
      revealResults: [],
      statusMessage: null,
    };
  };

  const maybeAdvanceFromFilling = (
    state: NameCityGameState,
    currentNow: number,
  ): NameCityGameState => {
    if (state.phase !== 'FILLING' && state.phase !== 'COUNTDOWN') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.submittedPlayerIds.includes(p.id))) {
      return state;
    }
    return startReviewPhase(state, currentNow);
  };

  const maybeAdvanceFromReview = (
    state: NameCityGameState,
    currentNow: number,
  ): NameCityGameState => {
    if (state.phase !== 'REVIEW') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.approvedReviewPlayerIds.includes(p.id))) {
      return state;
    }
    return finalizeRoundScores(state, currentNow);
  };

  return {
    id: NAME_CITY_GAME_ID,
    name: 'İsim Şehir',
    description:
      'Seçilen harfle İsim, Şehir, Hayvan, Bitki, Eşya yaz; ilk bitiren Dur! desin. Tek yazan 20, farklı 10, aynı 5 puan!',
    minPlayers: NAME_CITY_MIN_PLAYERS,
    maxPlayers: NAME_CITY_MAX_PLAYERS,
    minPlayersToContinue: NAME_CITY_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: nameCityGameActionSchema,
    settingsSchema: nameCitySettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<NameCitySettings>,
    ): NameCityGameState {
      const settings = nameCitySettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const letters = pickUniqueItems(NAME_CITY_LETTERS, settings.roundCount, nextInt);
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'FILLING',
        roundIndex: 0,
        letters,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.fillDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        entriesByPlayerId: {},
        submittedPlayerIds: [],
        stopCallerNickname: null,
        challenges: {},
        approvedReviewPlayerIds: [],
        revealResults: [],
        statusMessage: null,
      };
    },

    handleAction(
      state: NameCityGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<NameCityGameState> {
      const parsed = nameCityGameActionSchema.safeParse(rawAction);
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

      if (action.type === 'SUBMIT_ENTRIES') {
        if (state.phase !== 'FILLING' && state.phase !== 'COUNTDOWN') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Cevaplar yalnızca yazma aşamasında gönderilebilir.',
          };
        }

        if (action.callStop && state.phase === 'FILLING') {
          const allFilled = NAME_CITY_CATEGORIES.every(
            (cat) => action.entries[cat].trim().length > 0,
          );
          if (!allFilled) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Dur demek için tüm 5 kategoriyi doldurmalısın.',
            };
          }
        }

        const nextSubmittedIds = state.submittedPlayerIds.includes(playerId)
          ? state.submittedPlayerIds
          : [...state.submittedPlayerIds, playerId];

        const shouldStartCountdown = action.callStop && state.phase === 'FILLING';
        const callerNickname = getNickname(state.players, playerId);

        const nextState: NameCityGameState = {
          ...state,
          phase: shouldStartCountdown ? 'COUNTDOWN' : state.phase,
          clockMs: currentNow,
          phaseEndsAt: shouldStartCountdown
            ? Math.min(
                state.phaseEndsAt ?? currentNow + NAME_CITY_STOP_COUNTDOWN_MS,
                currentNow + NAME_CITY_STOP_COUNTDOWN_MS,
              )
            : state.phaseEndsAt,
          stopCallerNickname: shouldStartCountdown ? callerNickname : state.stopCallerNickname,
          entriesByPlayerId: {
            ...state.entriesByPlayerId,
            [playerId]: { ...action.entries },
          },
          submittedPlayerIds: nextSubmittedIds,
          statusMessage: shouldStartCountdown
            ? `${callerNickname} "Dur!" dedi! Kalan oyuncular için 10 saniye.`
            : state.statusMessage,
        };

        return { ok: true, state: maybeAdvanceFromFilling(nextState, currentNow) };
      }

      if (action.type === 'TOGGLE_CHALLENGE') {
        if (state.phase !== 'REVIEW') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İtirazlar yalnızca inceleme aşamasında yapılabilir.',
          };
        }
        if (action.targetPlayerId === playerId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Kendi cevabına itiraz edemezsin.',
          };
        }
        const targetChallenges = state.challenges[action.targetPlayerId];
        if (!targetChallenges) {
          return {
            ok: false,
            code: ERROR_CODES.PLAYER_NOT_FOUND,
            message: 'Hedef oyuncu bulunamadı.',
          };
        }

        const currentList = targetChallenges[action.category] ?? [];
        const exists = currentList.includes(playerId);
        const nextList = exists
          ? currentList.filter((id) => id !== playerId)
          : [...currentList, playerId];

        return {
          ok: true,
          state: {
            ...state,
            clockMs: currentNow,
            challenges: {
              ...state.challenges,
              [action.targetPlayerId]: {
                ...targetChallenges,
                [action.category]: nextList,
              },
            },
          },
        };
      }

      if (action.type === 'APPROVE_REVIEW') {
        if (state.phase !== 'REVIEW') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'İnceleme yalnızca inceleme aşamasında onaylanabilir.',
          };
        }
        if (state.approvedReviewPlayerIds.includes(playerId)) {
          return { ok: true, state };
        }

        const nextState: NameCityGameState = {
          ...state,
          clockMs: currentNow,
          approvedReviewPlayerIds: [...state.approvedReviewPlayerIds, playerId],
        };
        return { ok: true, state: maybeAdvanceFromReview(nextState, currentNow) };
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

    onTick(state: NameCityGameState, dtMs: number): NameCityGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'FILLING' || state.phase === 'COUNTDOWN') {
        return startReviewPhase(state, nextNow);
      }
      if (state.phase === 'REVIEW') {
        return finalizeRoundScores(state, nextNow);
      }
      return advanceRoundOrFinish(state, nextNow);
    },

    onPlayerLeave(
      state: NameCityGameState,
      playerId: string,
      permanent = false,
    ): NameCityGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      let nextChallenges = state.challenges;
      if (permanent) {
        nextChallenges = {};
        for (const [targetId, rec] of Object.entries(state.challenges)) {
          if (targetId === playerId) continue;
          const cleanedRec = createEmptyChallengeRecord();
          for (const cat of NAME_CITY_CATEGORIES) {
            cleanedRec[cat] = (rec[cat] ?? []).filter((cid) => cid !== playerId);
          }
          nextChallenges[targetId] = cleanedRec;
        }
      }

      const updated: NameCityGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        challenges: nextChallenges,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (updated.phase === 'FILLING' || updated.phase === 'COUNTDOWN') {
        return maybeAdvanceFromFilling(updated, currentNow);
      }
      if (updated.phase === 'REVIEW') {
        return maybeAdvanceFromReview(updated, currentNow);
      }
      return updated;
    },

    onPlayerReturn(state: NameCityGameState, playerId: string): NameCityGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: NameCityGameState): NameCityGamePublicState {
      const letter = state.letters[state.roundIndex]!;
      const activeConnected = getConnectedActivePlayers(state);

      const reviewEntries: NameCityReviewEntry[] =
        state.phase === 'REVIEW'
          ? state.players
              .filter((p) => !state.removedPlayerIds.includes(p.id))
              .map((p) => ({
                playerId: p.id,
                nickname: p.nickname,
                entries: state.entriesByPlayerId[p.id] ?? EMPTY_NAME_CITY_ENTRIES,
                challengesByCategory: (() => {
                  const raw = state.challenges[p.id] ?? createEmptyChallengeRecord();
                  const filtered = createEmptyChallengeRecord();
                  for (const cat of NAME_CITY_CATEGORIES) {
                    filtered[cat] = (raw[cat] ?? []).filter(
                      (cid) => !state.removedPlayerIds.includes(cid),
                    );
                  }
                  return filtered;
                })(),
              }))
          : [];

      return {
        phase: state.phase,
        roundIndex: state.roundIndex,
        totalRounds: state.letters.length,
        letter,
        stopCallerNickname: state.stopCallerNickname,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isConnected: !state.disconnectedPlayerIds.includes(p.id),
          isRemoved: state.removedPlayerIds.includes(p.id),
          score: state.scores[p.id] ?? 0,
        })),
        submittedCount: activeConnected.filter((p) => state.submittedPlayerIds.includes(p.id))
          .length,
        approvedCount: activeConnected.filter((p) => state.approvedReviewPlayerIds.includes(p.id))
          .length,
        totalActiveCount: activeConnected.length,
        reviewEntries,
        revealResults: state.revealResults,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: NameCityGameState, playerId: string): NameCityGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      return {
        myEntries: state.entriesByPlayerId[playerId] ?? EMPTY_NAME_CITY_ENTRIES,
        hasSubmitted: state.submittedPlayerIds.includes(playerId),
        hasApprovedReview: state.approvedReviewPlayerIds.includes(playerId),
      };
    },

    isFinished(state: NameCityGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: NameCityGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const nameCityGame = createNameCityGame();
