import {
  DEFAULT_MANGALA_SETTINGS,
  ERROR_CODES,
  MANGALA_GAME_ID,
  MANGALA_MAX_PLAYERS,
  MANGALA_MIN_PLAYERS,
  applyMangalaMove,
  buildStandingsFromScores,
  createInitialMangalaBoard,
  getLegalMangalaPits,
  localPitToBoardIndex,
  mangalaActionSchema,
  mangalaSettingsSchema,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type MangalaAction,
  type MangalaLastMove,
  type MangalaPhase,
  type MangalaPrivateState,
  type MangalaPublicState,
  type MangalaSettings,
} from '@parti/shared';

export interface MangalaModuleDeps {
  rng?: () => number;
  now?: () => number;
}

interface MangalaPlayerInternal {
  id: string;
  nickname: string;
  seat: 0 | 1;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface MangalaGameState {
  phase: MangalaPhase;
  settings: MangalaSettings;
  board: number[];
  currentSeat: 0 | 1;
  moveSeq: number;
  lastMove: MangalaLastMove | null;
  players: [MangalaPlayerInternal, MangalaPlayerInternal];
  phaseEndsAt: number | null;
  winnerIds: string[];
  forfeitWinnerId: string | null;
  statusMessage: string | null;
}

function getSeatScore(board: readonly number[], seat: 0 | 1): number {
  return seat === 0 ? (board[6] ?? 0) : (board[13] ?? 0);
}

export function createMangalaGame(
  deps: MangalaModuleDeps = {},
): GameModule<
  MangalaGameState,
  MangalaPublicState,
  MangalaPrivateState,
  MangalaAction,
  MangalaSettings
> {
  const rng = deps.rng ?? Math.random;
  const nowFn = deps.now ?? Date.now;

  function applySeatMove(
    state: MangalaGameState,
    localPit: number,
    now: number,
  ): MangalaGameState {
    const actor = state.players[state.currentSeat];
    const res = applyMangalaMove(state.board, state.currentSeat, localPit);
    const nextMoveSeq = state.moveSeq + 1;
    const lastMove: MangalaLastMove = {
      id: nextMoveSeq,
      seat: state.currentSeat,
      playerId: actor.id,
      nickname: actor.nickname,
      startBoardIndex: localPitToBoardIndex(state.currentSeat, localPit),
      steps: res.steps,
      capturedCount: res.capturedCount,
      captureKind: res.captureKind,
      extraTurn: res.extraTurn,
    };

    if (res.isGameOver) {
      const s0 = getSeatScore(res.board, 0);
      const s1 = getSeatScore(res.board, 1);
      const winnerIds =
        s0 > s1
          ? [state.players[0].id]
          : s1 > s0
            ? [state.players[1].id]
            : [state.players[0].id, state.players[1].id];
      const msg =
        s0 === s1
          ? `Berabere! (${s0} – ${s1})`
          : `${s0 > s1 ? state.players[0].nickname : state.players[1].nickname} kazandı! (${s0} – ${s1})`;
      return {
        ...state,
        phase: 'GAME_OVER',
        board: res.board,
        moveSeq: nextMoveSeq,
        lastMove,
        phaseEndsAt: null,
        winnerIds,
        statusMessage: msg,
      };
    }

    const nextPlayer = state.players[res.nextSeat];
    const statusParts: string[] = [];
    if (res.captureKind === 'even') {
      statusParts.push(`${actor.nickname} çift yaparak ${res.capturedCount} taş aldı!`);
    } else if (res.captureKind === 'opposite') {
      statusParts.push(`${actor.nickname} karşı kuyuyu toplayıp ${res.capturedCount} taş aldı!`);
    }
    if (res.extraTurn) {
      statusParts.push(`${actor.nickname} hazinesine denk getirdi, tekrar oynuyor!`);
    } else if (statusParts.length === 0) {
      statusParts.push(`Sıra: ${nextPlayer.nickname}`);
    }

    return {
      ...state,
      board: res.board,
      currentSeat: res.nextSeat,
      moveSeq: nextMoveSeq,
      lastMove,
      phaseEndsAt: now + state.settings.turnDurationSeconds * 1_000,
      statusMessage: statusParts.join(' '),
    };
  }

  return {
    id: MANGALA_GAME_ID,
    name: 'Mangala',
    description:
      'Geleneksel 2 kişilik Türk Mangalası! Taşları dağıt, çiftle veya karşı kuyuyu yakala, hazineni doldur.',
    minPlayers: MANGALA_MIN_PLAYERS,
    maxPlayers: MANGALA_MAX_PLAYERS,
    minPlayersToContinue: MANGALA_MIN_PLAYERS,
    matchFormat: 'two-player-match',
    actionSchema: mangalaActionSchema,
    settingsSchema: mangalaSettingsSchema,

    createInitialState(
      players: readonly GamePlayerInfo[],
      rawSettings?: MangalaSettings,
    ): MangalaGameState {
      const settings: MangalaSettings = rawSettings
        ? mangalaSettingsSchema.parse(rawSettings)
        : DEFAULT_MANGALA_SETTINGS;
      const now = nowFn();
      const p0 = players[0]!;
      const p1 = players[1] ?? players[0]!;
      const seatPlayers: [MangalaPlayerInternal, MangalaPlayerInternal] = [
        { id: p0.id, nickname: p0.nickname, seat: 0, isConnected: true, isRemoved: false },
        { id: p1.id, nickname: p1.nickname, seat: 1, isConnected: true, isRemoved: false },
      ];

      return {
        phase: 'PLAYING',
        settings,
        board: createInitialMangalaBoard(),
        currentSeat: 0,
        moveSeq: 0,
        lastMove: null,
        players: seatPlayers,
        phaseEndsAt: now + settings.turnDurationSeconds * 1_000,
        winnerIds: [],
        forfeitWinnerId: null,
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

      const activePlayer = state.players[state.currentSeat];
      if (activePlayer.id !== playerId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Sıra henüz sende değil.',
        };
      }

      if (action.type === 'SOW') {
        const legal = getLegalMangalaPits(state.board, state.currentSeat);
        if (!legal.includes(action.pitIndex)) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Boş bir kuyudan hamle yapılamaz.',
          };
        }
        return {
          ok: true,
          state: applySeatMove(state, action.pitIndex, nowFn()),
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz Mangala hamlesi.',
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
      const legal = getLegalMangalaPits(state.board, state.currentSeat);
      if (legal.length === 0) {
        return state;
      }
      const autoPit = legal[Math.floor(rng() * legal.length)] ?? legal[0]!;
      return applySeatMove(state, autoPit, now);
    },

    onPlayerLeave(state, playerId, permanent = false) {
      if (state.phase === 'GAME_OVER') return state;
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx === -1) return state;

      const nextPlayers = [...state.players] as [MangalaPlayerInternal, MangalaPlayerInternal];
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
          forfeitWinnerId: other.id,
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
      const nextPlayers = [...state.players] as [MangalaPlayerInternal, MangalaPlayerInternal];
      nextPlayers[idx] = { ...nextPlayers[idx]!, isConnected: true };
      return { ...state, players: nextPlayers };
    },

    getPublicState(state): MangalaPublicState {
      const activePlayer = state.players[state.currentSeat];
      return {
        phase: state.phase,
        board: [...state.board],
        currentSeat: state.currentSeat,
        currentTurnPlayerId: activePlayer.id,
        currentTurnNickname: activePlayer.nickname,
        legalLocalPits:
          state.phase === 'PLAYING' ? getLegalMangalaPits(state.board, state.currentSeat) : [],
        lastMove: state.lastMove,
        players: state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          seat: p.seat,
          score: getSeatScore(state.board, p.seat),
          isConnected: p.isConnected,
          isRemoved: p.isRemoved,
        })),
        phaseEndsAt: state.phaseEndsAt,
        serverNow: nowFn(),
        winnerIds: state.winnerIds,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state, playerId): MangalaPrivateState {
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
      if (state.forfeitWinnerId) {
        return state.players.map((p) => ({
          playerId: p.id,
          rank: p.id === state.forfeitWinnerId ? 1 : 2,
        }));
      }
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: getSeatScore(state.board, p.seat),
        })),
      );
    },
  };
}

export const mangalaGame = createMangalaGame();
