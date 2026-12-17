import crypto from 'node:crypto';
import {
  ERROR_CODES,
  MAFIA_DAY_RESULT_MS,
  MAFIA_GAME_ID,
  MAFIA_MORNING_MS,
  MAFIA_ROLE_REVEAL_MS,
  buildStandingsFromScores,
  mafiaGameActionSchema,
  mafiaGameSettingsSchema,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type MafiaDayResult,
  type MafiaEventLogEntry,
  type MafiaGameAction,
  type MafiaGamePhase,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type MafiaGameSettings,
  type MafiaInvestigationEntry,
  type MafiaMorningSummary,
  type MafiaPublicPlayer,
  type MafiaRole,
  type MafiaTeam,
  type MafiaVoteEntry,
} from '@parti/shared';

export interface MafiaGameDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  now?: () => number;
}

export interface MafiaGameState {
  settings: MafiaGameSettings;
  phase: MafiaGamePhase;
  dayNumber: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  rolesByPlayerId: Record<string, MafiaRole>;
  deadPlayerIds: string[];
  disconnectedPlayerIds: string[];
  removedPlayerIds: string[];
  revealedRolesByPlayerId: Record<string, MafiaRole>;
  mafiaVotesByPlayerId: Record<string, string>;
  doctorProtectTargetId: string | null;
  lastProtectedPlayerId: string | null;
  investigations: MafiaInvestigationEntry[];
  nightReadyPlayerIds: string[];
  skipToVotePlayerIds: string[];
  dayVotesByVoterId: Record<string, string>;
  morningSummary: MafiaMorningSummary | null;
  dayResult: MafiaDayResult | null;
  winner: MafiaTeam | null;
  eventLog: MafiaEventLogEntry[];
  logSequence: number;
  statusMessage: string | null;
}

const defaultNextInt = (minInclusive: number, maxInclusive: number): number =>
  crypto.randomInt(minInclusive, maxInclusive + 1);

function shuffle<T>(items: readonly T[], nextInt: (min: number, max: number) => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = nextInt(0, i);
    const temp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = temp;
  }
  return copy;
}

const ROLE_LABELS: Record<MafiaRole, string> = {
  mafia: 'Mafya',
  doctor: 'Doktor',
  detective: 'Dedektif',
  villager: 'Kasaba Halkı',
};

export function createMafiaGame(
  deps: MafiaGameDeps = {},
): GameModule<
  MafiaGameState,
  MafiaGamePublicState,
  MafiaGamePrivateState,
  MafiaGameAction,
  MafiaGameSettings
> {
  const nextInt = deps.nextInt ?? defaultNextInt;
  const now = deps.now ?? (() => Date.now());

  const isAlive = (state: MafiaGameState, playerId: string): boolean =>
    state.players.some((p) => p.id === playerId) &&
    !state.deadPlayerIds.includes(playerId) &&
    !state.removedPlayerIds.includes(playerId);

  const getAlivePlayers = (state: MafiaGameState): GamePlayerInfo[] =>
    state.players.filter((p) => isAlive(state, p.id));

  const getAliveConnectedPlayers = (state: MafiaGameState): GamePlayerInfo[] =>
    state.players.filter(
      (p) => isAlive(state, p.id) && !state.disconnectedPlayerIds.includes(p.id),
    );

  const appendLog = (
    state: MafiaGameState,
    text: string,
  ): { eventLog: MafiaEventLogEntry[]; logSequence: number } => {
    const nextSeq = state.logSequence + 1;
    return {
      eventLog: [...state.eventLog, { id: `log_${nextSeq}`, text }],
      logSequence: nextSeq,
    };
  };

  const checkWinner = (state: MafiaGameState): MafiaTeam | null => {
    const alive = getAlivePlayers(state);
    let aliveMafia = 0;
    let aliveTown = 0;
    for (const p of alive) {
      if (state.rolesByPlayerId[p.id] === 'mafia') {
        aliveMafia += 1;
      } else {
        aliveTown += 1;
      }
    }

    if (aliveMafia === 0) {
      return 'town';
    }
    if (aliveMafia >= aliveTown) {
      return 'mafia';
    }
    return null;
  };

  const toGameOver = (
    state: MafiaGameState,
    winner: MafiaTeam,
    currentNow: number,
  ): MafiaGameState => {
    const message =
      winner === 'town'
        ? 'Tüm mafyalar elendi! Kasaba kazandı!'
        : 'Mafyalar kasabada çoğunluğu ele geçirdi! Mafya kazandı!';
    const logged = appendLog(state, message);
    return {
      ...state,
      phase: 'GAME_OVER',
      clockMs: currentNow,
      phaseEndsAt: null,
      winner,
      eventLog: logged.eventLog,
      logSequence: logged.logSequence,
      statusMessage: message,
    };
  };

  const resolveNight = (state: MafiaGameState, currentNow: number): MafiaGameState => {
    const aliveMafiaIds = new Set(
      getAliveConnectedPlayers(state)
        .filter((p) => state.rolesByPlayerId[p.id] === 'mafia')
        .map((p) => p.id),
    );

    const tally = new Map<string, number>();
    for (const [mafiaId, targetId] of Object.entries(state.mafiaVotesByPlayerId)) {
      if (!aliveMafiaIds.has(mafiaId)) {
        continue;
      }
      if (!isAlive(state, targetId) || state.rolesByPlayerId[targetId] === 'mafia') {
        continue;
      }
      tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
    }

    let chosenVictimId: string | null = null;
    if (tally.size > 0) {
      let maxVotes = 0;
      let topTargets: string[] = [];
      for (const [targetId, count] of tally.entries()) {
        if (count > maxVotes) {
          maxVotes = count;
          topTargets = [targetId];
        } else if (count === maxVotes) {
          topTargets.push(targetId);
        }
      }
      chosenVictimId =
        topTargets.length === 1 ? topTargets[0]! : topTargets[nextInt(0, topTargets.length - 1)]!;
    }

    const savedByDoctor = chosenVictimId !== null && chosenVictimId === state.doctorProtectTargetId;

    let nextDead = state.deadPlayerIds;
    let nextRevealed = state.revealedRolesByPlayerId;
    let morningSummary: MafiaMorningSummary;
    let logState = { eventLog: state.eventLog, logSequence: state.logSequence };

    if (chosenVictimId && !savedByDoctor) {
      const victimNickname =
        state.players.find((p) => p.id === chosenVictimId)?.nickname ?? 'Bir oyuncu';
      const victimRole = state.rolesByPlayerId[chosenVictimId]!;
      nextDead = [...state.deadPlayerIds, chosenVictimId];
      const revealedRole = state.settings.revealRoleOnDeath ? victimRole : null;
      if (revealedRole) {
        nextRevealed = {
          ...state.revealedRolesByPlayerId,
          [chosenVictimId]: revealedRole,
        };
      }
      const msg = `${victimNickname} gece öldürüldü.`;
      logState = appendLog(state, `Gece ${state.dayNumber}: ${msg}`);
      morningSummary = {
        killedPlayerId: chosenVictimId,
        killedNickname: victimNickname,
        revealedRole,
        message: revealedRole ? `${msg} Rolü: ${ROLE_LABELS[revealedRole]}.` : msg,
      };
    } else {
      const msg = 'Gece kimse ölmedi.';
      logState = appendLog(state, `Gece ${state.dayNumber}: ${msg}`);
      morningSummary = {
        killedPlayerId: null,
        killedNickname: null,
        revealedRole: null,
        message: msg,
      };
    }

    const updatedState: MafiaGameState = {
      ...state,
      phase: 'MORNING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + MAFIA_MORNING_MS,
      deadPlayerIds: nextDead,
      revealedRolesByPlayerId: nextRevealed,
      lastProtectedPlayerId: state.doctorProtectTargetId ?? null,
      doctorProtectTargetId: null,
      mafiaVotesByPlayerId: {},
      nightReadyPlayerIds: [],
      morningSummary,
      dayResult: null,
      eventLog: logState.eventLog,
      logSequence: logState.logSequence,
      statusMessage: morningSummary.message,
    };

    const winner = checkWinner(updatedState);
    if (winner) {
      return toGameOver(updatedState, winner, currentNow);
    }

    return updatedState;
  };

  const resolveDayVoting = (state: MafiaGameState, currentNow: number): MafiaGameState => {
    const aliveConnectedIds = new Set(getAliveConnectedPlayers(state).map((p) => p.id));
    const nicknameById = new Map(state.players.map((p) => [p.id, p.nickname]));
    const tally = new Map<string, number>();
    const voteEntries: MafiaVoteEntry[] = [];

    for (const [voterId, targetId] of Object.entries(state.dayVotesByVoterId)) {
      if (!aliveConnectedIds.has(voterId) || !isAlive(state, targetId)) {
        continue;
      }
      tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
      voteEntries.push({
        voterId,
        voterNickname: nicknameById.get(voterId) ?? 'Bilinmeyen',
        targetId,
        targetNickname: nicknameById.get(targetId) ?? 'Bilinmeyen',
      });
    }

    let highestVotes = 0;
    let topTargets: string[] = [];
    for (const [targetId, count] of tally.entries()) {
      if (count > highestVotes) {
        highestVotes = count;
        topTargets = [targetId];
      } else if (count === highestVotes) {
        topTargets.push(targetId);
      }
    }

    let nextDead = state.deadPlayerIds;
    let nextRevealed = state.revealedRolesByPlayerId;
    let dayResult: MafiaDayResult;
    let logState = { eventLog: state.eventLog, logSequence: state.logSequence };

    if (topTargets.length === 1 && highestVotes > 0) {
      const eliminatedId = topTargets[0]!;
      const eliminatedNickname = nicknameById.get(eliminatedId) ?? 'Bir oyuncu';
      const eliminatedRole = state.rolesByPlayerId[eliminatedId]!;
      nextDead = [...state.deadPlayerIds, eliminatedId];
      const revealedRole = state.settings.revealRoleOnDeath ? eliminatedRole : null;
      if (revealedRole) {
        nextRevealed = {
          ...state.revealedRolesByPlayerId,
          [eliminatedId]: revealedRole,
        };
      }
      const msg = `${eliminatedNickname} oylama sonucu kasabadan elendi.`;
      logState = appendLog(state, `Gün ${state.dayNumber}: ${msg}`);
      dayResult = {
        eliminatedPlayerId: eliminatedId,
        eliminatedNickname,
        revealedRole,
        message: revealedRole ? `${msg} Rolü: ${ROLE_LABELS[revealedRole]}.` : msg,
        votes: voteEntries,
      };
    } else {
      const msg =
        voteEntries.length === 0
          ? 'Hiç oy kullanılmadığı için kimse elenmedi.'
          : 'Oylamada beraberlik çıktığı için kimse elenmedi.';
      logState = appendLog(state, `Gün ${state.dayNumber}: ${msg}`);
      dayResult = {
        eliminatedPlayerId: null,
        eliminatedNickname: null,
        revealedRole: null,
        message: msg,
        votes: voteEntries,
      };
    }

    const updatedState: MafiaGameState = {
      ...state,
      phase: 'DAY_RESULT',
      clockMs: currentNow,
      phaseEndsAt: currentNow + MAFIA_DAY_RESULT_MS,
      deadPlayerIds: nextDead,
      revealedRolesByPlayerId: nextRevealed,
      dayVotesByVoterId: {},
      skipToVotePlayerIds: [],
      dayResult,
      eventLog: logState.eventLog,
      logSequence: logState.logSequence,
      statusMessage: dayResult.message,
    };

    const winner = checkWinner(updatedState);
    if (winner) {
      return toGameOver(updatedState, winner, currentNow);
    }

    return updatedState;
  };

  const startNightPhase = (
    state: MafiaGameState,
    nextDayNumber: number,
    currentNow: number,
  ): MafiaGameState => ({
    ...state,
    phase: 'NIGHT',
    dayNumber: nextDayNumber,
    clockMs: currentNow,
    phaseEndsAt: currentNow + state.settings.nightDurationSeconds * 1_000,
    mafiaVotesByPlayerId: {},
    doctorProtectTargetId: null,
    nightReadyPlayerIds: [],
    skipToVotePlayerIds: [],
    dayVotesByVoterId: {},
    morningSummary: null,
    dayResult: null,
    statusMessage: 'Gece oldu, kasaba uyuyor...',
  });

  const startVotingPhase = (
    state: MafiaGameState,
    currentNow: number,
    statusMessage: string,
  ): MafiaGameState => ({
    ...state,
    phase: 'VOTING',
    clockMs: currentNow,
    phaseEndsAt: currentNow + state.settings.votingDurationSeconds * 1_000,
    skipToVotePlayerIds: [],
    dayVotesByVoterId: {},
    statusMessage,
  });

  const checkSkipMajority = (state: MafiaGameState, currentNow: number): MafiaGameState => {
    if (state.phase !== 'DISCUSSION') {
      return state;
    }
    const aliveConnected = getAliveConnectedPlayers(state);
    if (aliveConnected.length === 0) {
      return state;
    }
    const aliveSet = new Set(aliveConnected.map((p) => p.id));
    const validSkips = state.skipToVotePlayerIds.filter((id) => aliveSet.has(id));
    const required = Math.floor(aliveConnected.length / 2) + 1;
    if (validSkips.length >= required) {
      return startVotingPhase(
        state,
        currentNow,
        'Çoğunluk oylamaya geçmek istedi, oylama başladı!',
      );
    }
    return state;
  };

  const checkEarlyNightComplete = (state: MafiaGameState, currentNow: number): MafiaGameState => {
    if (state.phase !== 'NIGHT') {
      return state;
    }
    const aliveConnected = getAliveConnectedPlayers(state);
    if (
      aliveConnected.length > 0 &&
      aliveConnected.every((p) => state.nightReadyPlayerIds.includes(p.id))
    ) {
      return resolveNight(state, currentNow);
    }
    return state;
  };

  const checkEarlyDayVoteComplete = (state: MafiaGameState, currentNow: number): MafiaGameState => {
    if (state.phase !== 'VOTING') {
      return state;
    }
    const aliveConnected = getAliveConnectedPlayers(state);
    if (
      aliveConnected.length > 0 &&
      aliveConnected.every((p) =>
        Object.prototype.hasOwnProperty.call(state.dayVotesByVoterId, p.id),
      )
    ) {
      return resolveDayVoting(state, currentNow);
    }
    return state;
  };

  return {
    id: MAFIA_GAME_ID,
    name: 'Mafya / Kasaba',
    description:
      'Geceleri mafya hedef seçer, doktor korur, dedektif araştırır; gündüzleri kasaba şüphelileri oylar!',
    minPlayers: 5,
    maxPlayers: 12,
    minPlayersToContinue: 3,
    actionSchema: mafiaGameActionSchema,
    settingsSchema: mafiaGameSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      settings?: Partial<MafiaGameSettings>,
    ): MafiaGameState {
      const resolvedSettings = mafiaGameSettingsSchema.parse(settings ?? {});
      const mafiaCount = players.length <= 6 ? 1 : players.length <= 9 ? 2 : 3;
      const shuffled = shuffle(players, nextInt);

      const rolesByPlayerId: Record<string, MafiaRole> = {};
      for (let i = 0; i < shuffled.length; i += 1) {
        const player = shuffled[i]!;
        if (i < mafiaCount) {
          rolesByPlayerId[player.id] = 'mafia';
        } else if (resolvedSettings.enableSpecialRoles && i === mafiaCount) {
          rolesByPlayerId[player.id] = 'doctor';
        } else if (resolvedSettings.enableSpecialRoles && i === mafiaCount + 1) {
          rolesByPlayerId[player.id] = 'detective';
        } else {
          rolesByPlayerId[player.id] = 'villager';
        }
      }

      const currentNow = now();
      return {
        settings: resolvedSettings,
        phase: 'ROLE_REVEAL',
        dayNumber: 1,
        clockMs: currentNow,
        phaseEndsAt: currentNow + MAFIA_ROLE_REVEAL_MS,
        players,
        rolesByPlayerId,
        deadPlayerIds: [],
        disconnectedPlayerIds: [],
        removedPlayerIds: [],
        revealedRolesByPlayerId: {},
        mafiaVotesByPlayerId: {},
        doctorProtectTargetId: null,
        lastProtectedPlayerId: null,
        investigations: [],
        nightReadyPlayerIds: [],
        skipToVotePlayerIds: [],
        dayVotesByVoterId: {},
        morningSummary: null,
        dayResult: null,
        winner: null,
        eventLog: [],
        logSequence: 0,
        statusMessage: 'Roller dağıtıldı! Rol kartına basılı tutarak rolünü gizlice gör.',
      };
    },

    onTick(state: MafiaGameState, dtMs: number): MafiaGameState {
      if (state.phaseEndsAt === null || state.phase === 'GAME_OVER') {
        return state;
      }

      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }

      switch (state.phase) {
        case 'ROLE_REVEAL': {
          return startNightPhase(state, 1, effectiveNow);
        }

        case 'NIGHT': {
          return resolveNight(state, effectiveNow);
        }

        case 'MORNING': {
          return {
            ...state,
            phase: 'DISCUSSION',
            clockMs: effectiveNow,
            phaseEndsAt: effectiveNow + state.settings.discussionDurationSeconds * 1_000,
            skipToVotePlayerIds: [],
            statusMessage: 'Tartışma başladı! Şüphelileri konuşun.',
          };
        }

        case 'DISCUSSION': {
          return startVotingPhase(state, effectiveNow, 'Tartışma süresi doldu, oylama başladı!');
        }

        case 'VOTING': {
          return resolveDayVoting(state, effectiveNow);
        }

        case 'DAY_RESULT': {
          return startNightPhase(state, state.dayNumber + 1, effectiveNow);
        }
      }
    },

    handleAction(
      state: MafiaGameState,
      playerId: string,
      action: MafiaGameAction,
    ): GameActionResult<MafiaGameState> {
      const currentNow = Math.max(state.clockMs, now());

      if (!isAlive(state, playerId) || state.disconnectedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Hayatta ve oyunda olmadan hamle yapamazsın.',
        };
      }

      const role = state.rolesByPlayerId[playerId]!;

      switch (action.type) {
        case 'NIGHT_KILL_VOTE': {
          if (state.phase !== 'NIGHT') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kurban seçimi yalnızca gece yapılabilir.',
            };
          }
          if (role !== 'mafia') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu eylem yalnızca mafya oyuncuları içindir.',
            };
          }
          if (
            !isAlive(state, action.targetPlayerId) ||
            state.rolesByPlayerId[action.targetPlayerId] === 'mafia'
          ) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Geçersiz hedef seçimi.',
            };
          }

          const nextReady = state.nightReadyPlayerIds.includes(playerId)
            ? state.nightReadyPlayerIds
            : [...state.nightReadyPlayerIds, playerId];

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            mafiaVotesByPlayerId: {
              ...state.mafiaVotesByPlayerId,
              [playerId]: action.targetPlayerId,
            },
            nightReadyPlayerIds: nextReady,
          };

          return {
            ok: true,
            state: checkEarlyNightComplete(nextState, currentNow),
          };
        }

        case 'NIGHT_PROTECT': {
          if (state.phase !== 'NIGHT') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Koruma yalnızca gece yapılabilir.',
            };
          }
          if (role !== 'doctor') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu eylem yalnızca doktor içindir.',
            };
          }
          if (!isAlive(state, action.targetPlayerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca hayattaki bir oyuncuyu koruyabilirsin.',
            };
          }
          if (state.lastProtectedPlayerId === action.targetPlayerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Art arda iki gece aynı oyuncuyu koruyamazsın.',
            };
          }

          const nextReady = state.nightReadyPlayerIds.includes(playerId)
            ? state.nightReadyPlayerIds
            : [...state.nightReadyPlayerIds, playerId];

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            doctorProtectTargetId: action.targetPlayerId,
            nightReadyPlayerIds: nextReady,
          };

          return {
            ok: true,
            state: checkEarlyNightComplete(nextState, currentNow),
          };
        }

        case 'NIGHT_INVESTIGATE': {
          if (state.phase !== 'NIGHT') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Araştırma yalnızca gece yapılabilir.',
            };
          }
          if (role !== 'detective') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu eylem yalnızca dedektif içindir.',
            };
          }
          if (state.nightReadyPlayerIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu gece araştırma hakkını zaten kullandın.',
            };
          }
          if (action.targetPlayerId === playerId || !isAlive(state, action.targetPlayerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Araştırmak için kendin dışında hayattaki bir oyuncu seçmelisin.',
            };
          }

          const targetNickname =
            state.players.find((p) => p.id === action.targetPlayerId)?.nickname ?? 'Oyuncu';
          const result: 'mafia' | 'innocent' =
            state.rolesByPlayerId[action.targetPlayerId] === 'mafia' ? 'mafia' : 'innocent';

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            investigations: [
              ...state.investigations,
              {
                nightNumber: state.dayNumber,
                targetId: action.targetPlayerId,
                targetNickname,
                result,
              },
            ],
            nightReadyPlayerIds: [...state.nightReadyPlayerIds, playerId],
          };

          return {
            ok: true,
            state: checkEarlyNightComplete(nextState, currentNow),
          };
        }

        case 'NIGHT_SLEEP': {
          if (state.phase !== 'NIGHT') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu eylem yalnızca gece yapılabilir.',
            };
          }
          if (role !== 'villager') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu eylem yalnızca özel görevi olmayan oyuncular içindir.',
            };
          }

          const nextReady = state.nightReadyPlayerIds.includes(playerId)
            ? state.nightReadyPlayerIds
            : [...state.nightReadyPlayerIds, playerId];

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            nightReadyPlayerIds: nextReady,
          };

          return {
            ok: true,
            state: checkEarlyNightComplete(nextState, currentNow),
          };
        }

        case 'SKIP_TO_VOTE': {
          if (state.phase !== 'DISCUSSION') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Oylamaya geçiş isteği yalnızca tartışma aşamasında yapılabilir.',
            };
          }

          const nextSkips = state.skipToVotePlayerIds.includes(playerId)
            ? state.skipToVotePlayerIds
            : [...state.skipToVotePlayerIds, playerId];

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            skipToVotePlayerIds: nextSkips,
          };

          return {
            ok: true,
            state: checkSkipMajority(nextState, currentNow),
          };
        }

        case 'CAST_VOTE': {
          if (state.phase !== 'VOTING') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an oylama aşamasında değiliz.',
            };
          }
          if (action.targetPlayerId === playerId) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Kendine oy veremezsin.',
            };
          }
          if (!isAlive(state, action.targetPlayerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Yalnızca hayattaki bir oyuncuya oy verebilirsin.',
            };
          }

          const nextState: MafiaGameState = {
            ...state,
            clockMs: currentNow,
            dayVotesByVoterId: {
              ...state.dayVotesByVoterId,
              [playerId]: action.targetPlayerId,
            },
          };

          return {
            ok: true,
            state: checkEarlyDayVoteComplete(nextState, currentNow),
          };
        }
      }
    },

    onPlayerLeave(state: MafiaGameState, playerId: string, permanent = false): MafiaGameState {
      const currentNow = Math.max(state.clockMs, now());

      if (!permanent) {
        if (
          state.disconnectedPlayerIds.includes(playerId) ||
          state.removedPlayerIds.includes(playerId)
        ) {
          return state;
        }

        const nextDayVotes = { ...state.dayVotesByVoterId };
        delete nextDayVotes[playerId];

        let nextState: MafiaGameState = {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: [...state.disconnectedPlayerIds, playerId],
          skipToVotePlayerIds: state.skipToVotePlayerIds.filter((id) => id !== playerId),
          dayVotesByVoterId: nextDayVotes,
        };

        nextState = checkEarlyNightComplete(nextState, currentNow);
        nextState = checkSkipMajority(nextState, currentNow);
        nextState = checkEarlyDayVoteComplete(nextState, currentNow);
        return nextState;
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }

      const nextDayVotes: Record<string, string> = {};
      for (const [voterId, targetId] of Object.entries(state.dayVotesByVoterId)) {
        if (voterId !== playerId && targetId !== playerId) {
          nextDayVotes[voterId] = targetId;
        }
      }

      const removedMafiaVoterIds: string[] = [];
      const nextMafiaVotes: Record<string, string> = {};
      for (const [mafiaId, targetId] of Object.entries(state.mafiaVotesByPlayerId)) {
        if (mafiaId === playerId) continue;
        if (targetId === playerId) {
          removedMafiaVoterIds.push(mafiaId);
          continue;
        }
        nextMafiaVotes[mafiaId] = targetId;
      }

      let nextDoctorProtectTargetId = state.doctorProtectTargetId;
      let clearedDoctorReadyId: string | null = null;
      if (state.rolesByPlayerId[playerId] === 'doctor') {
        nextDoctorProtectTargetId = null;
      } else if (state.doctorProtectTargetId === playerId) {
        nextDoctorProtectTargetId = null;
        clearedDoctorReadyId =
          Object.entries(state.rolesByPlayerId).find(([, r]) => r === 'doctor')?.[0] ?? null;
      }

      const clearedNightIds = new Set<string>([playerId, ...removedMafiaVoterIds]);
      if (clearedDoctorReadyId) {
        clearedNightIds.add(clearedDoctorReadyId);
      }

      let nextState: MafiaGameState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: [...state.removedPlayerIds, playerId],
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
        skipToVotePlayerIds: state.skipToVotePlayerIds.filter((id) => id !== playerId),
        nightReadyPlayerIds: state.nightReadyPlayerIds.filter((id) => !clearedNightIds.has(id)),
        mafiaVotesByPlayerId: nextMafiaVotes,
        doctorProtectTargetId: nextDoctorProtectTargetId,
        dayVotesByVoterId: nextDayVotes,
      };

      const wasAlive = !state.deadPlayerIds.includes(playerId) && state.phase !== 'GAME_OVER';
      if (wasAlive) {
        const nickname = state.players.find((p) => p.id === playerId)?.nickname ?? 'Bir oyuncu';
        const role = state.rolesByPlayerId[playerId]!;
        const revealedRole = state.settings.revealRoleOnDeath ? role : null;
        const nextRevealed = revealedRole
          ? { ...nextState.revealedRolesByPlayerId, [playerId]: revealedRole }
          : nextState.revealedRolesByPlayerId;
        const msg = `${nickname} oyundan ayrıldığı için elendi.`;
        const logged = appendLog(nextState, msg);

        nextState = {
          ...nextState,
          deadPlayerIds: [...nextState.deadPlayerIds, playerId],
          revealedRolesByPlayerId: nextRevealed,
          eventLog: logged.eventLog,
          logSequence: logged.logSequence,
          statusMessage: revealedRole ? `${msg} Rolü: ${ROLE_LABELS[revealedRole]}.` : msg,
        };

        const winner = checkWinner(nextState);
        if (winner) {
          return toGameOver(nextState, winner, currentNow);
        }
      }

      nextState = checkEarlyNightComplete(nextState, currentNow);
      nextState = checkSkipMajority(nextState, currentNow);
      nextState = checkEarlyDayVoteComplete(nextState, currentNow);
      return nextState;
    },

    onPlayerReturn(state: MafiaGameState, playerId: string): MafiaGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        clockMs: Math.max(state.clockMs, now()),
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: MafiaGameState): MafiaGamePublicState {
      const publicPlayers: MafiaPublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isAlive: isAlive(state, p.id),
        isConnected:
          !state.disconnectedPlayerIds.includes(p.id) && !state.removedPlayerIds.includes(p.id),
        isRemoved: state.removedPlayerIds.includes(p.id),
        revealedRole: state.revealedRolesByPlayerId[p.id] ?? null,
      }));

      const aliveConnected = getAliveConnectedPlayers(state);
      const aliveConnectedSet = new Set(aliveConnected.map((p) => p.id));

      const nightReadyCount = state.nightReadyPlayerIds.filter((id) =>
        aliveConnectedSet.has(id),
      ).length;
      const skipVoteCount = state.skipToVotePlayerIds.filter((id) =>
        aliveConnectedSet.has(id),
      ).length;
      const skipVoteRequired =
        aliveConnected.length > 0 ? Math.floor(aliveConnected.length / 2) + 1 : 0;
      const dayVotedCount = Object.keys(state.dayVotesByVoterId).filter((id) =>
        aliveConnectedSet.has(id),
      ).length;

      return {
        phase: state.phase,
        dayNumber: state.dayNumber,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        players: publicPlayers,
        nightReadyCount,
        nightTotalCount: aliveConnected.length,
        skipVoteCount,
        skipVoteRequired,
        dayVotedCount,
        dayTotalVoters: aliveConnected.length,
        morningSummary: state.phase === 'MORNING' ? state.morningSummary : null,
        dayResult: state.phase === 'DAY_RESULT' ? state.dayResult : null,
        winner: state.phase === 'GAME_OVER' ? state.winner : null,
        allRolesByPlayerId: state.phase === 'GAME_OVER' ? { ...state.rolesByPlayerId } : null,
        eventLog: state.eventLog,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: MafiaGameState, playerId: string): MafiaGamePrivateState | null {
      const role = state.rolesByPlayerId[playerId];
      if (!role) {
        return null;
      }

      const playerAlive = isAlive(state, playerId);
      const isMafia = role === 'mafia';
      const fellowMafiaIds = isMafia
        ? Object.entries(state.rolesByPlayerId)
            .filter(([id, r]) => r === 'mafia' && id !== playerId)
            .map(([id]) => id)
        : [];

      let myNightTargetId: string | null = null;
      if (state.phase === 'NIGHT' && playerAlive) {
        if (role === 'mafia') {
          myNightTargetId = state.mafiaVotesByPlayerId[playerId] ?? null;
        } else if (role === 'doctor') {
          myNightTargetId = state.doctorProtectTargetId;
        } else if (role === 'detective') {
          const currentNightInv = state.investigations.find(
            (inv) => inv.nightNumber === state.dayNumber,
          );
          myNightTargetId = currentNightInv?.targetId ?? null;
        }
      }

      return {
        role,
        isAlive: playerAlive,
        fellowMafiaIds,
        mafiaVotesByPlayerId:
          isMafia && playerAlive && state.phase === 'NIGHT'
            ? { ...state.mafiaVotesByPlayerId }
            : {},
        myNightTargetId,
        hasSubmittedNightAction: state.nightReadyPlayerIds.includes(playerId),
        lastProtectedPlayerId: role === 'doctor' ? state.lastProtectedPlayerId : null,
        investigations: role === 'detective' ? [...state.investigations] : [],
        hasRequestedSkipVote: state.skipToVotePlayerIds.includes(playerId),
        myDayVoteTargetId: state.dayVotesByVoterId[playerId] ?? null,
      };
    },

    isFinished(state: MafiaGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: MafiaGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => {
          const role = state.rolesByPlayerId[p.id];
          const isMafia = role === 'mafia';
          const won =
            state.winner === 'mafia' ? isMafia : state.winner === 'town' ? !isMafia : false;
          return {
            playerId: p.id,
            score: won ? 1 : 0,
          };
        }),
      );
    },
  };
}

export const mafiaGame = createMafiaGame();
