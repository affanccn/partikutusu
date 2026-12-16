import {
  ERROR_CODES,
  EYEBALL_DOT_PREVIEW_MS,
  EYEBALL_GAME_ID,
  EYEBALL_MAX_PLAYERS,
  EYEBALL_MIN_PLAYERS,
  EYEBALL_MIN_PLAYERS_TO_CONTINUE,
  EYEBALL_REVEAL_DURATION_MS,
  eyeballGameActionSchema,
  eyeballSettingsSchema,
  type EyeballChallengeKind,
  type EyeballGameAction,
  type EyeballGamePhase,
  type EyeballGamePrivateState,
  type EyeballGamePublicState,
  type EyeballPoint,
  type EyeballPublicPlayer,
  type EyeballPublicPrompt,
  type EyeballRevealEntry,
  type EyeballRevealSolution,
  type EyeballRoundReveal,
  type EyeballSettings,
  type EyeballSubmission,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  buildStandingsFromScores,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  resolveNextInt,
  resolveNow,
  shuffleWith,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface EyeballGameDeps extends PartyPackDeps {
  forcedKinds?: readonly EyeballChallengeKind[];
}

interface EyeballInternalChallenge {
  prompt: EyeballPublicPrompt;
  solution: EyeballRevealSolution;
}

export interface EyeballGameState {
  settings: EyeballSettings;
  phase: EyeballGamePhase;
  roundIndex: number;
  challenges: EyeballInternalChallenge[];
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  scores: Record<string, number>;
  submissionsByPlayerId: Record<string, EyeballSubmission>;
  reveal: EyeballRoundReveal | null;
  statusMessage: string | null;
}

const ALL_KINDS: readonly EyeballChallengeKind[] = [
  'ANGLE',
  'MIDPOINT',
  'CIRCLE',
  'COUNT_DOTS',
  'BALL_LANDING',
];

function buildChallenge(
  kind: EyeballChallengeKind,
  nextInt: (min: number, max: number) => number,
  currentNow: number,
): EyeballInternalChallenge {
  switch (kind) {
    case 'ANGLE': {
      const targetAngleDeg = nextInt(22, 152);
      const baseAngleDeg = nextInt(-22, 22);
      return {
        prompt: { kind: 'ANGLE', targetAngleDeg, baseAngleDeg },
        solution: { kind: 'ANGLE', targetAngleDeg, baseAngleDeg },
      };
    }

    case 'MIDPOINT': {
      const ax = nextInt(120, 290);
      const ay = nextInt(130, 470);
      const bx = nextInt(710, 880);
      const by = nextInt(130, 470);
      return {
        prompt: { kind: 'MIDPOINT', ax, ay, bx, by },
        solution: { kind: 'MIDPOINT', mx: (ax + bx) / 2, my: (ay + by) / 2 },
      };
    }

    case 'CIRCLE': {
      const cx = 500 + nextInt(-65, 65);
      const cy = 320 + nextInt(-35, 35);
      const targetRadius = nextInt(90, 155);
      return {
        prompt: { kind: 'CIRCLE', cx, cy, targetRadius },
        solution: { kind: 'CIRCLE', cx, cy, targetRadius },
      };
    }

    case 'COUNT_DOTS': {
      const exactCount = nextInt(14, 38);
      const dots: EyeballPoint[] = [];
      let attempts = 0;
      while (dots.length < exactCount && attempts < 2000) {
        attempts += 1;
        const x = nextInt(90, 910);
        const y = nextInt(95, 505);
        const tooClose = dots.some((d) => (d.x - x) ** 2 + (d.y - y) ** 2 < 44 ** 2);
        if (!tooClose) {
          dots.push({ x, y });
        }
      }
      return {
        prompt: {
          kind: 'COUNT_DOTS',
          dots,
          hideDotsAt: currentNow + EYEBALL_DOT_PREVIEW_MS,
        },
        solution: { kind: 'COUNT_DOTS', exactCount: dots.length },
      };
    }

    case 'BALL_LANDING': {
      const startX = nextInt(70, 140);
      const startY = nextInt(270, 400);
      const groundY = 510;
      const targetX = nextInt(560, 900);
      const peakLift = nextInt(130, 240);
      const peakY = Math.min(startY - 70, groundY - peakLift - 90);
      const peakX = startX + (targetX - startX) * (0.36 + nextInt(0, 12) / 100);

      // Parabolic curve passing through (startX, startY), (peakX, peakY) with zero slope near peakX, and (targetX, groundY)
      const totalSteps = 25;
      const fullPoints: EyeballPoint[] = [];
      for (let i = 0; i <= totalSteps; i += 1) {
        const t = i / totalSteps;
        const x = startX + (targetX - startX) * t;
        const tPeak = (peakX - startX) / (targetX - startX);
        // Smooth quadratic parabola through (0, startY), (tPeak, peakY), (1, groundY)
        const l0 = ((t - tPeak) * (t - 1)) / ((0 - tPeak) * (0 - 1));
        const l1 = ((t - 0) * (t - 1)) / ((tPeak - 0) * (tPeak - 1));
        const l2 = ((t - 0) * (t - tPeak)) / ((1 - 0) * (1 - tPeak));
        const y = startY * l0 + peakY * l1 + groundY * l2;
        fullPoints.push({ x: Math.round(x), y: Math.round(y) });
      }
      const visiblePoints = fullPoints.slice(0, 11);
      return {
        prompt: {
          kind: 'BALL_LANDING',
          startX,
          startY,
          groundY,
          visiblePoints,
        },
        solution: {
          kind: 'BALL_LANDING',
          targetX,
          groundY,
          fullPoints,
        },
      };
    }
  }
}

export function scoreEyeballSubmission(
  submission: EyeballSubmission,
  solution: EyeballRevealSolution,
): { points: number; errorLabel: string } {
  if (submission.kind !== solution.kind) {
    return { points: 0, errorLabel: 'Uyumsuz gönderim' };
  }

  switch (solution.kind) {
    case 'ANGLE': {
      const sub = submission as Extract<EyeballSubmission, { kind: 'ANGLE' }>;
      const diff = Math.round(Math.abs(sub.angleDeg - solution.targetAngleDeg) * 10) / 10;
      const points = Math.max(0, Math.round(1000 - diff * 28));
      return { points, errorLabel: `${diff}° fark` };
    }

    case 'MIDPOINT': {
      const sub = submission as Extract<EyeballSubmission, { kind: 'MIDPOINT' }>;
      const dist = Math.hypot(sub.x - solution.mx, sub.y - solution.my);
      const points = Math.max(0, Math.round(1000 * Math.exp(-dist / 55)));
      return { points, errorLabel: `${Math.round(dist)} px sapma` };
    }

    case 'CIRCLE': {
      const sub = submission as Extract<EyeballSubmission, { kind: 'CIRCLE' }>;
      const radii = sub.points.map((pt) => Math.hypot(pt.x - solution.cx, pt.y - solution.cy));
      const meanR = radii.reduce((sum, r) => sum + r, 0) / radii.length;
      const meanErr =
        radii.reduce((sum, r) => sum + Math.abs(r - solution.targetRadius), 0) / radii.length;
      const variance = radii.reduce((sum, r) => sum + (r - meanR) ** 2, 0) / radii.length;
      const stdDev = Math.sqrt(variance);

      const sectors = new Set<number>();
      for (const pt of sub.points) {
        const angle = Math.atan2(pt.y - solution.cy, pt.x - solution.cx);
        const normalized = angle < 0 ? angle + Math.PI * 2 : angle;
        sectors.add(Math.floor((normalized / (Math.PI * 2)) * 12) % 12);
      }

      const radialFactor = Math.exp(-meanErr / 28);
      const roundnessFactor = Math.exp(-(stdDev / Math.max(20, solution.targetRadius)) * 3.2);
      const coverageFactor = Math.min(1, sectors.size / 9);
      const points = Math.max(
        0,
        Math.round(1000 * radialFactor * roundnessFactor * coverageFactor),
      );
      return {
        points,
        errorLabel: `${Math.round(meanErr)} px yarıçap sapması`,
      };
    }

    case 'COUNT_DOTS': {
      const sub = submission as Extract<EyeballSubmission, { kind: 'COUNT_DOTS' }>;
      const diff = Math.abs(sub.count - solution.exactCount);
      const relErr = diff / Math.max(1, solution.exactCount);
      const points = Math.max(0, Math.round(1000 * Math.exp(-relErr * 3.8)));
      return { points, errorLabel: `${diff} nokta fark (${sub.count})` };
    }

    case 'BALL_LANDING': {
      const sub = submission as Extract<EyeballSubmission, { kind: 'BALL_LANDING' }>;
      const dx = Math.abs(sub.x - solution.targetX);
      const points = Math.max(0, Math.round(1000 * Math.exp(-dx / 65)));
      return { points, errorLabel: `${Math.round(dx)} px fark` };
    }
  }
}

export function createEyeballGame(
  deps: EyeballGameDeps = {},
): GameModule<
  EyeballGameState,
  EyeballGamePublicState,
  EyeballGamePrivateState,
  EyeballGameAction,
  EyeballSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const pickChallengeOrder = (count: number): EyeballChallengeKind[] => {
    if (deps.forcedKinds && deps.forcedKinds.length > 0) {
      return Array.from(
        { length: count },
        (_, i) => deps.forcedKinds![i % deps.forcedKinds!.length]!,
      );
    }
    const result: EyeballChallengeKind[] = [];
    while (result.length < count) {
      result.push(...shuffleWith(ALL_KINDS, nextInt));
    }
    return result.slice(0, count);
  };

  const finalizeRound = (state: EyeballGameState, currentNow: number): EyeballGameState => {
    const current = state.challenges[state.roundIndex]!;
    const rawEntries: Array<{
      playerId: string;
      nickname: string;
      submission: EyeballSubmission;
      pointsAwarded: number;
      errorLabel: string;
    }> = [];

    for (const player of state.players) {
      if (state.removedPlayerIds.includes(player.id)) {
        continue;
      }
      const sub = state.submissionsByPlayerId[player.id];
      if (!sub) {
        continue;
      }
      const scored = scoreEyeballSubmission(sub, current.solution);
      rawEntries.push({
        playerId: player.id,
        nickname: getNickname(state.players, player.id),
        submission: sub,
        pointsAwarded: scored.points,
        errorLabel: scored.errorLabel,
      });
    }

    const bestScore =
      rawEntries.length > 0 ? Math.max(...rawEntries.map((entry) => entry.pointsAwarded)) : -1;

    const nextScores = { ...state.scores };
    const entries: EyeballRevealEntry[] = rawEntries
      .map((entry) => {
        nextScores[entry.playerId] = (nextScores[entry.playerId] ?? 0) + entry.pointsAwarded;
        return {
          ...entry,
          isBest: bestScore >= 0 && entry.pointsAwarded === bestScore,
        };
      })
      .sort((a, b) => b.pointsAwarded - a.pointsAwarded);

    return {
      ...state,
      phase: 'REVEAL',
      clockMs: currentNow,
      phaseEndsAt: currentNow + EYEBALL_REVEAL_DURATION_MS,
      scores: nextScores,
      reveal: {
        solution: current.solution,
        entries,
      },
      statusMessage:
        entries.length > 0
          ? `En keskin göz: ${entries[0]!.nickname} (+${entries[0]!.pointsAwarded} puan)`
          : 'Bu turda kimse tahmin göndermedi.',
    };
  };

  const advanceRoundOrFinish = (state: EyeballGameState, currentNow: number): EyeballGameState => {
    const nextIndex = state.roundIndex + 1;
    if (nextIndex >= state.challenges.length) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Göz Kararı tamamlandı!',
      };
    }

    const nextChallenge = state.challenges[nextIndex]!;
    const updatedChallenge: EyeballInternalChallenge =
      nextChallenge.prompt.kind === 'COUNT_DOTS'
        ? {
            ...nextChallenge,
            prompt: {
              ...nextChallenge.prompt,
              hideDotsAt: currentNow + EYEBALL_DOT_PREVIEW_MS,
            },
          }
        : nextChallenge;

    const nextChallenges = state.challenges.map((ch, idx) =>
      idx === nextIndex ? updatedChallenge : ch,
    );

    return {
      ...state,
      phase: 'PLAYING',
      roundIndex: nextIndex,
      challenges: nextChallenges,
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.roundDurationSeconds * 1_000,
      submissionsByPlayerId: {},
      reveal: null,
      statusMessage: null,
    };
  };

  const checkEarlyFinalize = (state: EyeballGameState, currentNow: number): EyeballGameState => {
    if (state.phase !== 'PLAYING') {
      return state;
    }
    const active = getConnectedActivePlayers(state);
    if (
      active.length > 0 &&
      active.every((p) => Object.prototype.hasOwnProperty.call(state.submissionsByPlayerId, p.id))
    ) {
      return finalizeRound(state, currentNow);
    }
    return state;
  };

  const mapActionToSubmission = (action: EyeballGameAction): EyeballSubmission | null => {
    switch (action.type) {
      case 'SUBMIT_ANGLE':
        return { kind: 'ANGLE', angleDeg: action.angleDeg };
      case 'SUBMIT_MIDPOINT':
        return { kind: 'MIDPOINT', x: action.x, y: action.y };
      case 'SUBMIT_CIRCLE':
        return { kind: 'CIRCLE', points: action.points };
      case 'SUBMIT_COUNT':
        return { kind: 'COUNT_DOTS', count: action.count };
      case 'SUBMIT_LANDING':
        return { kind: 'BALL_LANDING', x: action.x };
      case 'NEXT_ROUND':
        return null;
    }
  };

  return {
    id: EYEBALL_GAME_ID,
    name: 'Göz Kararı',
    description:
      'Cetvel yok, gönye yok: açı yap, ortasını bul, daire çiz, nokta say, topun düşeceği yeri bul!',
    minPlayers: EYEBALL_MIN_PLAYERS,
    maxPlayers: EYEBALL_MAX_PLAYERS,
    minPlayersToContinue: EYEBALL_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: eyeballGameActionSchema,
    settingsSchema: eyeballSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<EyeballSettings>,
    ): EyeballGameState {
      const settings = eyeballSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const kinds = pickChallengeOrder(settings.roundCount);
      const challenges = kinds.map((k) => buildChallenge(k, nextInt, currentNow));
      const scores: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
      }

      return {
        settings,
        phase: 'PLAYING',
        roundIndex: 0,
        challenges,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.roundDurationSeconds * 1_000,
        players,
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        scores,
        submissionsByPlayerId: {},
        reveal: null,
        statusMessage: null,
      };
    },

    onTick(state: EyeballGameState, dtMs: number): EyeballGameState {
      if (state.phaseEndsAt === null || state.phase === 'GAME_OVER') {
        return state;
      }
      const effectiveNow = Math.max(now(), state.clockMs + dtMs);
      if (effectiveNow < state.phaseEndsAt) {
        return state;
      }
      if (state.phase === 'PLAYING') {
        return finalizeRound(state, effectiveNow);
      }
      return advanceRoundOrFinish(state, effectiveNow);
    },

    handleAction(
      state: EyeballGameState,
      playerId: string,
      action: EyeballGameAction,
      context?: GameActionContext,
    ): GameActionResult<EyeballGameState> {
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

      if (action.type === 'NEXT_ROUND') {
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

      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Tahmin yalnızca tur aktifken gönderilebilir.',
        };
      }

      if (Object.prototype.hasOwnProperty.call(state.submissionsByPlayerId, playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu turdaki tahminini zaten kilitledin.',
        };
      }

      const submission = mapActionToSubmission(action);
      const current = state.challenges[state.roundIndex]!;
      if (!submission || submission.kind !== current.prompt.kind) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu hamle mevcut görev türüyle uyuşmuyor.',
        };
      }

      const nextState: EyeballGameState = {
        ...state,
        clockMs: currentNow,
        submissionsByPlayerId: {
          ...state.submissionsByPlayerId,
          [playerId]: submission,
        },
      };
      return {
        ok: true,
        state: checkEarlyFinalize(nextState, currentNow),
      };
    },

    onPlayerLeave(state: EyeballGameState, playerId: string, permanent = false): EyeballGameState {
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

    onPlayerReturn(state: EyeballGameState, playerId: string): EyeballGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        clockMs: Math.max(state.clockMs, now()),
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: EyeballGameState): EyeballGamePublicState {
      const current = state.challenges[state.roundIndex]!;
      const active = getConnectedActivePlayers(state);
      const activeIds = new Set(active.map((p) => p.id));
      const submittedCount = Object.keys(state.submissionsByPlayerId).filter((id) =>
        activeIds.has(id),
      ).length;

      const publicPlayers: EyeballPublicPlayer[] = state.players.map((p) => ({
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
        totalRounds: state.challenges.length,
        prompt: current.prompt,
        submittedCount,
        totalActiveCount: active.length,
        reveal: state.phase === 'PLAYING' ? null : state.reveal,
        players: publicPlayers,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: now(),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: EyeballGameState, playerId: string): EyeballGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const sub = state.submissionsByPlayerId[playerId] ?? null;
      return {
        hasSubmitted: sub !== null,
        mySubmission: sub,
      };
    },

    isFinished(state: EyeballGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: EyeballGameState) {
      return buildStandingsFromScores(
        state.players.map((p) => ({ playerId: p.id, score: state.scores[p.id] ?? 0 })),
      );
    },
  };
}

export const eyeballGame = createEyeballGame();
