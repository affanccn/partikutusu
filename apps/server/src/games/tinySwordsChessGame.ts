import {
  DEFAULT_TINY_SWORDS_CHESS_SETTINGS,
  ERROR_CODES,
  INITIAL_CHESS_CASTLING,
  TINY_SWORDS_CHESS_GAME_ID,
  TINY_SWORDS_CHESS_MAX_PLAYERS,
  TINY_SWORDS_CHESS_MIN_PLAYERS,
  applyChessMove,
  createInitialChessBoard,
  getLegalChessMoves,
  tinySwordsChessActionSchema,
  tinySwordsChessSettingsSchema,
  type ChessCastlingRights,
  type ChessPiece,
  type ChessPieceKind,
  type ChessSeat,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type TinySwordsChessAction,
  type TinySwordsChessLastMovePublic,
  type TinySwordsChessMoveRecord,
  type TinySwordsChessPhase,
  type TinySwordsChessPrivateState,
  type TinySwordsChessPublicState,
  type TinySwordsChessSettings,
} from '@parti/shared';

export interface TinySwordsChessModuleDeps {
  now?: () => number;
}

interface ChessPlayerInternal {
  id: string;
  nickname: string;
  seat: ChessSeat;
  isConnected: boolean;
  remainingMs: number;
  capturedPieces: ChessPieceKind[];
}

export interface TinySwordsChessGameState {
  phase: TinySwordsChessPhase;
  settings: TinySwordsChessSettings;
  board: Array<ChessPiece | null>;
  currentSeat: ChessSeat;
  castling: ChessCastlingRights;
  enPassantSq: number | null;
  halfMoveClock: number;
  inCheckSeat: ChessSeat | null;
  lastMove: TinySwordsChessLastMovePublic | null;
  moveHistory: TinySwordsChessMoveRecord[];
  moveCount: number;
  players: [ChessPlayerInternal, ChessPlayerInternal];
  turnStartedAtMs: number;
  /** Üç kez tekrar kuralı için görülen pozisyonlar */
  positionCounts: Record<string, number>;
  winnerIds: string[];
  isDraw: boolean;
  endReason: TinySwordsChessPublicState['endReason'];
  statusMessage: string | null;
}

export function createTinySwordsChessGame(
  deps: TinySwordsChessModuleDeps = {},
): GameModule<
  TinySwordsChessGameState,
  TinySwordsChessPublicState,
  TinySwordsChessPrivateState,
  TinySwordsChessAction,
  TinySwordsChessSettings
> {
  const nowFn = deps.now ?? Date.now;

  function liveRemainingMs(state: TinySwordsChessGameState, seat: ChessSeat, now: number): number {
    const p = state.players[seat];
    if (state.phase !== 'PLAYING' || state.currentSeat !== seat) return p.remainingMs;
    const elapsed = Math.max(0, now - state.turnStartedAtMs);
    return Math.max(0, p.remainingMs - elapsed);
  }

  function positionKey(
    board: Array<ChessPiece | null>,
    seat: ChessSeat,
    castling: ChessCastlingRights,
    enPassantSq: number | null,
  ): string {
    // Geçerken alma karesi yalnızca gerçekten alınabiliyorsa pozisyonu değiştirir
    const canEnPassant =
      enPassantSq !== null &&
      getLegalChessMoves(board, seat, castling, enPassantSq).some(
        (m) => m.to === enPassantSq && board[m.from]?.kind === 'p',
      );
    const squares = board.map((p) => (p ? `${p.seat}${p.kind}` : '.')).join(',');
    return `${squares}|${seat}|${JSON.stringify(castling)}|${canEnPassant ? enPassantSq : '-'}`;
  }

  /** Sıradaki oyuncunun geçen süresini saatinden düşer. */
  function settledPlayers(
    state: TinySwordsChessGameState,
    now: number,
  ): [ChessPlayerInternal, ChessPlayerInternal] {
    return [
      { ...state.players[0], remainingMs: liveRemainingMs(state, 0, now) },
      { ...state.players[1], remainingMs: liveRemainingMs(state, 1, now) },
    ];
  }

  function finishByTimeout(state: TinySwordsChessGameState): TinySwordsChessGameState {
    const loser = state.currentSeat;
    const opp = state.players[loser === 0 ? 1 : 0];
    const players: [ChessPlayerInternal, ChessPlayerInternal] = [
      { ...state.players[0] },
      { ...state.players[1] },
    ];
    players[loser].remainingMs = 0;
    const draw = !state.board.some((p) => p && p.seat === opp.seat && p.kind !== 'k');
    return {
      ...state,
      phase: 'GAME_OVER',
      players,
      winnerIds: draw ? [] : [opp.id],
      isDraw: draw,
      endReason: 'timeout',
      statusMessage: draw
        ? 'Süre doldu, rakipte yalnızca şah var. Berabere!'
        : `Süre doldu! ${opp.nickname} kazandı!`,
    };
  }

  return {
    id: TINY_SWORDS_CHESS_GAME_ID,
    name: 'Tiny Swords Satranç',
    description:
      'Tiny Swords şövalyeleri, okçuları ve kaleleriyle 2 kişilik canlı ortaçağ satrancı!',
    minPlayers: TINY_SWORDS_CHESS_MIN_PLAYERS,
    maxPlayers: TINY_SWORDS_CHESS_MAX_PLAYERS,
    settingsSchema: tinySwordsChessSettingsSchema,
    actionSchema: tinySwordsChessActionSchema,

    createInitialState(
      players: GamePlayerInfo[],
      settings: TinySwordsChessSettings,
    ): TinySwordsChessGameState {
      const now = nowFn();
      const safeSettings: TinySwordsChessSettings = {
        clockMinutes: settings?.clockMinutes ?? DEFAULT_TINY_SWORDS_CHESS_SETTINGS.clockMinutes,
      };
      const clockMs = safeSettings.clockMinutes * 60_000;
      const p0 = players[0]!;
      const p1 = players[1]!;
      const board = createInitialChessBoard();
      return {
        phase: 'PLAYING',
        settings: safeSettings,
        board,
        positionCounts: { [positionKey(board, 0, INITIAL_CHESS_CASTLING, null)]: 1 },
        currentSeat: 0,
        castling: INITIAL_CHESS_CASTLING,
        enPassantSq: null,
        halfMoveClock: 0,
        inCheckSeat: null,
        lastMove: null,
        moveHistory: [],
        moveCount: 0,
        players: [
          {
            id: p0.id,
            nickname: p0.nickname,
            seat: 0,
            isConnected: true,
            remainingMs: clockMs,
            capturedPieces: [],
          },
          {
            id: p1.id,
            nickname: p1.nickname,
            seat: 1,
            isConnected: true,
            remainingMs: clockMs,
            capturedPieces: [],
          },
        ],
        turnStartedAtMs: now,
        winnerIds: [],
        isDraw: false,
        endReason: null,
        statusMessage: 'Mavi Krallık başlar!',
      };
    },

    handleAction(state, playerId, action) {
      if (state.phase !== 'PLAYING') {
        return { ok: false, code: ERROR_CODES.INVALID_ACTION, message: 'Oyun sona erdi.' };
      }
      const seatIdx = state.players.findIndex((p) => p.id === playerId);
      if (seatIdx < 0) {
        return { ok: false, code: ERROR_CODES.UNAUTHORIZED, message: 'Bu masada oyuncu değilsin.' };
      }
      const seat = seatIdx as ChessSeat;
      const now = nowFn();
      // Süresi çoktan dolmuş bir oyun başka bir aksiyonla sonuçlandırılmaz
      if (liveRemainingMs(state, state.currentSeat, now) <= 0) {
        return { ok: true, state: finishByTimeout(state) };
      }

      if (action.type === 'RESIGN') {
        const opp = state.players[seat === 0 ? 1 : 0];
        const actor = state.players[seat];
        return {
          ok: true,
          state: {
            ...state,
            phase: 'GAME_OVER',
            players: settledPlayers(state, now),
            winnerIds: [opp.id],
            isDraw: false,
            endReason: 'resign',
            statusMessage: `${actor.nickname} çekildi — ${opp.nickname} kazandı!`,
          },
        };
      }

      if (seat !== state.currentSeat) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Hamle sırası sende değil.',
        };
      }

      const rem = liveRemainingMs(state, seat, now);

      const res = applyChessMove({
        board: state.board,
        seat,
        castling: state.castling,
        enPassantSq: state.enPassantSq,
        halfMoveClock: state.halfMoveClock,
        from: action.from,
        to: action.to,
        promotion: action.promotion,
      });
      if (!res) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Geçersiz satranç hamlesi.',
        };
      }

      const nextPlayers: [ChessPlayerInternal, ChessPlayerInternal] = [
        { ...state.players[0], capturedPieces: [...state.players[0].capturedPieces] },
        { ...state.players[1], capturedPieces: [...state.players[1].capturedPieces] },
      ];
      nextPlayers[seat].remainingMs = rem;
      if (res.captured) {
        nextPlayers[seat].capturedPieces.push(res.captured.kind);
      }

      const actor = nextPlayers[seat];
      const opp = nextPlayers[res.nextSeat];

      let phase: TinySwordsChessPhase = 'PLAYING';
      let winnerIds: string[] = [];
      let isDraw = false;
      let endReason: TinySwordsChessPublicState['endReason'] = null;
      let statusMessage: string | null =
        res.inCheckSeat !== null ? `${opp.nickname} Şah altında!` : null;

      if (res.outcome === 'checkmate') {
        phase = 'GAME_OVER';
        winnerIds = [actor.id];
        endReason = 'checkmate';
        statusMessage = `Şah Mat! ${actor.nickname} kazandı!`;
      } else if (res.outcome === 'stalemate') {
        phase = 'GAME_OVER';
        isDraw = true;
        endReason = 'stalemate';
        statusMessage = 'Pat! Oyun berabere bitti.';
      } else if (res.outcome === 'draw_rule') {
        phase = 'GAME_OVER';
        isDraw = true;
        endReason = 'draw_rule';
        statusMessage = 'Yetersiz taş veya 50 hamle kuralı — Berabere!';
      }

      // Piyon hamlesi ve alma geri döndürülemez: geçmiş pozisyonlar sıfırlanır
      const positionCounts: Record<string, number> =
        res.halfMoveClock === 0 ? {} : { ...state.positionCounts };
      const key = positionKey(res.board, res.nextSeat, res.castling, res.enPassantSq);
      positionCounts[key] = (positionCounts[key] ?? 0) + 1;
      if (phase === 'PLAYING' && positionCounts[key]! >= 3) {
        phase = 'GAME_OVER';
        isDraw = true;
        endReason = 'draw_rule';
        statusMessage = 'Aynı pozisyon üç kez tekrarlandı. Berabere!';
      }

      return {
        ok: true,
        state: {
          ...state,
          positionCounts,
          phase,
          board: res.board,
          currentSeat: res.nextSeat,
          castling: res.castling,
          enPassantSq: res.enPassantSq,
          halfMoveClock: res.halfMoveClock,
          inCheckSeat: res.inCheckSeat,
          lastMove: {
            seq: state.moveCount + 1,
            from: action.from,
            to: action.to,
            piece: res.movedPiece,
            captured: res.captured,
            promotedTo: res.promotedTo,
            isCastle: res.isCastle,
          },
          moveHistory: [
            ...state.moveHistory,
            {
              seq: state.moveCount + 1,
              seat,
              piece: res.movedPiece.kind,
              from: action.from,
              to: action.to,
              captured: res.captured?.kind ?? null,
              promotedTo: res.promotedTo,
              isCastle: res.isCastle,
              isCheck: res.inCheckSeat !== null,
              isCheckmate: res.outcome === 'checkmate',
            },
          ],
          moveCount: state.moveCount + 1,
          players: nextPlayers,
          turnStartedAtMs: now,
          winnerIds,
          isDraw,
          endReason,
          statusMessage,
        },
      };
    },

    onTick(state) {
      if (state.phase !== 'PLAYING') return state;
      if (liveRemainingMs(state, state.currentSeat, nowFn()) > 0) return state;
      return finishByTimeout(state);
    },

    onPlayerLeave(state, playerId, permanent = false) {
      if (state.phase === 'GAME_OVER') return state;
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx < 0) return state;
      const nextPlayers: [ChessPlayerInternal, ChessPlayerInternal] = [
        idx === 0 ? { ...state.players[0], isConnected: false } : state.players[0],
        idx === 1 ? { ...state.players[1], isConnected: false } : state.players[1],
      ];
      if (permanent) {
        const settled = settledPlayers({ ...state, players: nextPlayers }, nowFn());
        const opp = nextPlayers[idx === 0 ? 1 : 0];
        return {
          ...state,
          phase: 'GAME_OVER',
          players: settled,
          winnerIds: [opp.id],
          isDraw: false,
          endReason: 'disconnect',
          statusMessage: `${nextPlayers[idx]!.nickname} ayrıldı — ${opp.nickname} kazandı!`,
        };
      }
      return { ...state, players: nextPlayers };
    },

    onPlayerReturn(state, playerId) {
      const nextPlayers: [ChessPlayerInternal, ChessPlayerInternal] = [
        state.players[0].id === playerId
          ? { ...state.players[0], isConnected: true }
          : state.players[0],
        state.players[1].id === playerId
          ? { ...state.players[1], isConnected: true }
          : state.players[1],
      ];
      return { ...state, players: nextPlayers };
    },

    getPublicState(state) {
      const now = nowFn();
      return {
        phase: state.phase,
        settings: state.settings,
        board: state.board,
        currentSeat: state.currentSeat,
        inCheckSeat: state.inCheckSeat,
        lastMove: state.lastMove,
        moveHistory: state.moveHistory,
        moveCount: state.moveCount,
        players: [
          {
            id: state.players[0].id,
            nickname: state.players[0].nickname,
            seat: 0,
            factionColor: 'blue',
            isConnected: state.players[0].isConnected,
            remainingMs: liveRemainingMs(state, 0, now),
            capturedPieces: state.players[0].capturedPieces,
          },
          {
            id: state.players[1].id,
            nickname: state.players[1].nickname,
            seat: 1,
            factionColor: 'red',
            isConnected: state.players[1].isConnected,
            remainingMs: liveRemainingMs(state, 1, now),
            capturedPieces: state.players[1].capturedPieces,
          },
        ],
        serverNowMs: now,
        winnerIds: state.winnerIds,
        isDraw: state.isDraw,
        endReason: state.endReason,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state, playerId) {
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx < 0) return null;
      const mySeat = idx as ChessSeat;
      if (state.phase !== 'PLAYING' || state.currentSeat !== mySeat) {
        return { mySeat, legalMoves: [] };
      }
      const moves = getLegalChessMoves(state.board, mySeat, state.castling, state.enPassantSq);
      // Aynı (from, to) için terfi seçeneklerini tekilleştir
      const seen = new Set<string>();
      const compact: TinySwordsChessPrivateState['legalMoves'] = [];
      for (const m of moves) {
        const key = `${m.from}-${m.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        compact.push({
          from: m.from,
          to: m.to,
          isCapture: Boolean(m.isCapture),
          needsPromotion: Boolean(m.promotion),
        });
      }
      return { mySeat, legalMoves: compact };
    },

    isFinished(state) {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state): GameFinalStanding[] {
      if (state.isDraw || state.winnerIds.length !== 1) {
        return state.players.map((p) => ({ playerId: p.id, rank: 1 }));
      }
      const winId = state.winnerIds[0]!;
      return state.players.map((p) => ({
        playerId: p.id,
        rank: p.id === winId ? 1 : 2,
      }));
    },
  };
}

export const tinySwordsChessGame = createTinySwordsChessGame();
