import {
  DEFAULT_TURKISH_CHECKERS_SETTINGS,
  ERROR_CODES,
  TURKISH_CHECKERS_GAME_ID,
  TURKISH_CHECKERS_MAX_PLAYERS,
  TURKISH_CHECKERS_MIN_PLAYERS,
  applyCheckersStep,
  countCheckersPieces,
  createInitialCheckersBoard,
  getLegalCheckersSteps,
  turkishCheckersActionSchema,
  turkishCheckersSettingsSchema,
  type CheckersActiveChain,
  type CheckersBoard,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type TurkishCheckersAction,
  type TurkishCheckersPhase,
  type TurkishCheckersPrivateState,
  type TurkishCheckersPublicState,
  type TurkishCheckersSettings,
} from '@parti/shared';

export interface TurkishCheckersModuleDeps {
  rng?: () => number;
  now?: () => number;
}

interface CheckersPlayerInternal {
  id: string;
  nickname: string;
  seat: 0 | 1;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface TurkishCheckersGameState {
  phase: TurkishCheckersPhase;
  settings: TurkishCheckersSettings;
  board: CheckersBoard;
  currentSeat: 0 | 1;
  activeChain: CheckersActiveChain | null;
  lastMoveFrom: number | null;
  lastMoveTo: number | null;
  quietPlies: number;
  players: [CheckersPlayerInternal, CheckersPlayerInternal];
  phaseEndsAt: number | null;
  winnerIds: string[];
  isDraw: boolean;
  statusMessage: string | null;
}

export function createTurkishCheckersGame(
  deps: TurkishCheckersModuleDeps = {},
): GameModule<
  TurkishCheckersGameState,
  TurkishCheckersPublicState,
  TurkishCheckersPrivateState,
  TurkishCheckersAction,
  TurkishCheckersSettings
> {
  const rng = deps.rng ?? Math.random;
  const nowFn = deps.now ?? Date.now;

  function applyStepToState(
    state: TurkishCheckersGameState,
    fromSq: number,
    toSq: number,
    now: number,
  ): TurkishCheckersGameState | null {
    const res = applyCheckersStep(
      state.board,
      state.currentSeat,
      state.activeChain,
      fromSq,
      toSq,
      state.quietPlies,
    );
    if (!res) return null;

    const actor = state.players[state.currentSeat];
    if (res.winnerSeat !== null) {
      const winner = state.players[res.winnerSeat];
      return {
        ...state,
        phase: 'GAME_OVER',
        board: res.board,
        activeChain: null,
        lastMoveFrom: fromSq,
        lastMoveTo: toSq,
        quietPlies: res.quietPlies,
        phaseEndsAt: null,
        winnerIds: [winner.id],
        isDraw: false,
        statusMessage: `${winner.nickname} Türk Daması maçını kazandı!`,
      };
    }

    if (res.isDraw) {
      return {
        ...state,
        phase: 'GAME_OVER',
        board: res.board,
        activeChain: null,
        lastMoveFrom: fromSq,
        lastMoveTo: toSq,
        quietPlies: res.quietPlies,
        phaseEndsAt: null,
        winnerIds: [state.players[0].id, state.players[1].id],
        isDraw: true,
        statusMessage: res.drawReason ?? 'Oyun berabere bitti.',
      };
    }

    const nextPlayer = state.players[res.nextSeat];
    let msg = `Sıra: ${nextPlayer.nickname}`;
    if (!res.turnEnded) {
      msg = `${actor.nickname} zincirleme almaya devam ediyor!`;
    } else if (res.promoted) {
      msg = `${actor.nickname} Dama yaptı! Sıra: ${nextPlayer.nickname}`;
    } else if (res.capturedCountTotal > 0) {
      msg = `${actor.nickname} ${res.capturedCountTotal} taş aldı! Sıra: ${nextPlayer.nickname}`;
    }

    return {
      ...state,
      board: res.board,
      currentSeat: res.nextSeat,
      activeChain: res.activeChain,
      lastMoveFrom: fromSq,
      lastMoveTo: toSq,
      quietPlies: res.quietPlies,
      phaseEndsAt: res.turnEnded
        ? now + state.settings.turnDurationSeconds * 1_000
        : state.phaseEndsAt,
      statusMessage: msg,
    };
  }

  return {
    id: TURKISH_CHECKERS_GAME_ID,
    name: 'Türk Daması',
    description:
      'Klasik 8×8 Türk Daması! Zorunlu ve en çok taş alma kuralı, zincirleme atlama ve uçan Dama.',
    minPlayers: TURKISH_CHECKERS_MIN_PLAYERS,
    maxPlayers: TURKISH_CHECKERS_MAX_PLAYERS,
    minPlayersToContinue: TURKISH_CHECKERS_MIN_PLAYERS,
    matchFormat: 'two-player-match',
    actionSchema: turkishCheckersActionSchema,
    settingsSchema: turkishCheckersSettingsSchema,

    createInitialState(
      players: readonly GamePlayerInfo[],
      rawSettings?: TurkishCheckersSettings,
    ): TurkishCheckersGameState {
      const settings: TurkishCheckersSettings = rawSettings
        ? turkishCheckersSettingsSchema.parse(rawSettings)
        : DEFAULT_TURKISH_CHECKERS_SETTINGS;
      const now = nowFn();
      const p0 = players[0]!;
      const p1 = players[1] ?? players[0]!;
      return {
        phase: 'PLAYING',
        settings,
        board: createInitialCheckersBoard(),
        currentSeat: 0,
        activeChain: null,
        lastMoveFrom: null,
        lastMoveTo: null,
        quietPlies: 0,
        players: [
          { id: p0.id, nickname: p0.nickname, seat: 0, isConnected: true, isRemoved: false },
          { id: p1.id, nickname: p1.nickname, seat: 1, isConnected: true, isRemoved: false },
        ],
        phaseEndsAt: now + settings.turnDurationSeconds * 1_000,
        winnerIds: [],
        isDraw: false,
        statusMessage: `Maç başladı! İlk hamle: ${p0.nickname}`,
      };
    },

    handleAction(state, playerId, action) {
      if (state.phase !== 'PLAYING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun sona erdi.',
        };
      }
      const actor = state.players[state.currentSeat];
      if (actor.id !== playerId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sıra henüz sende değil.',
        };
      }

      if (action.type === 'MOVE_STEP') {
        const next = applyStepToState(state, action.from, action.to, nowFn());
        if (!next) {
          const { mustCapture } = getLegalCheckersSteps(
            state.board,
            state.currentSeat,
            state.activeChain,
          );
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: mustCapture
              ? 'Alma zorunlu! En çok taş alan hamleyi oynamalısın.'
              : 'Geçersiz Dama hamlesi.',
          };
        }
        return { ok: true, state: next };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz hamle.',
      };
    },

    onTick(state) {
      if (state.phase !== 'PLAYING' || state.phaseEndsAt === null) {
        return state;
      }
      const now = nowFn();
      if (now < state.phaseEndsAt) {
        return state;
      }

      // Süre dolunca rastgele yasal bir tam hamle (gerekirse çoklu atlamayı tamamlayarak) oyna
      let cur = state;
      const startSeat = cur.currentSeat;
      let guard = 0;
      while (cur.phase === 'PLAYING' && cur.currentSeat === startSeat && guard < 20) {
        guard += 1;
        const { steps } = getLegalCheckersSteps(cur.board, cur.currentSeat, cur.activeChain);
        if (steps.length === 0) break;
        const picked = steps[Math.floor(rng() * steps.length)] ?? steps[0]!;
        const next = applyStepToState(cur, picked.from, picked.to, now);
        if (!next) break;
        cur = next;
      }
      return cur;
    },

    onPlayerLeave(state, playerId, permanent = false) {
      if (state.phase === 'GAME_OVER') return state;
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx === -1) return state;

      const nextPlayers = [...state.players] as [CheckersPlayerInternal, CheckersPlayerInternal];
      nextPlayers[idx] = {
        ...nextPlayers[idx]!,
        isConnected: false,
        isRemoved: permanent ? true : nextPlayers[idx]!.isRemoved,
      };

      if (permanent) {
        const other = nextPlayers[idx === 0 ? 1 : 0];
        return {
          ...state,
          phase: 'GAME_OVER',
          players: nextPlayers,
          phaseEndsAt: null,
          winnerIds: [other.id],
          isDraw: false,
          statusMessage: `${nextPlayers[idx]!.nickname} ayrıldı; ${other.nickname} hükmen kazandı!`,
        };
      }

      return { ...state, players: nextPlayers };
    },

    onPlayerReturn(state, playerId) {
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx === -1 || state.players[idx]!.isConnected || state.players[idx]!.isRemoved) {
        return state;
      }
      const nextPlayers = [...state.players] as [CheckersPlayerInternal, CheckersPlayerInternal];
      nextPlayers[idx] = { ...nextPlayers[idx]!, isConnected: true };
      return { ...state, players: nextPlayers };
    },

    getPublicState(state): TurkishCheckersPublicState {
      const actor = state.players[state.currentSeat];
      const { mustCapture, steps } =
        state.phase === 'PLAYING'
          ? getLegalCheckersSteps(state.board, state.currentSeat, state.activeChain)
          : { mustCapture: false, steps: [] };

      return {
        phase: state.phase,
        board: state.board.map((c) => (c ? { ...c } : null)),
        currentSeat: state.currentSeat,
        currentTurnPlayerId: actor.id,
        currentTurnNickname: actor.nickname,
        mustCapture,
        activeChain: state.activeChain,
        legalSteps: steps,
        lastMoveFrom: state.lastMoveFrom,
        lastMoveTo: state.lastMoveTo,
        quietPlies: state.quietPlies,
        players: state.players.map((p) => {
          const counts = countCheckersPieces(state.board, p.seat);
          return {
            id: p.id,
            nickname: p.nickname,
            seat: p.seat,
            pieceCount: counts.total,
            kingCount: counts.kings,
            score: counts.total,
            isConnected: p.isConnected,
            isRemoved: p.isRemoved,
          };
        }),
        phaseEndsAt: state.phaseEndsAt,
        serverNow: nowFn(),
        winnerIds: state.winnerIds,
        isDraw: state.isDraw,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state, playerId): TurkishCheckersPrivateState {
      const me = state.players.find((p) => p.id === playerId);
      const mySeat = me ? me.seat : null;
      return {
        mySeat,
        isMyTurn: state.phase === 'PLAYING' && mySeat === state.currentSeat,
      };
    },

    isFinished(state): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state): GameFinalStanding[] {
      if (state.isDraw || state.winnerIds.length === 2) {
        return state.players.map((p) => ({ playerId: p.id, rank: 1 }));
      }
      if (state.winnerIds.length === 1) {
        const winId = state.winnerIds[0]!;
        return state.players.map((p) => ({
          playerId: p.id,
          rank: p.id === winId ? 1 : 2,
        }));
      }
      const c0 = countCheckersPieces(state.board, 0).total;
      const c1 = countCheckersPieces(state.board, 1).total;
      if (c0 === c1) {
        return state.players.map((p) => ({ playerId: p.id, rank: 1 }));
      }
      return state.players.map((p) => ({
        playerId: p.id,
        rank: (p.seat === 0 && c0 > c1) || (p.seat === 1 && c1 > c0) ? 1 : 2,
      }));
    },
  };
}

export const turkishCheckersGame = createTurkishCheckersGame();
