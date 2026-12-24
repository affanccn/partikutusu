import { z } from 'zod';

export const TINY_SWORDS_CHESS_GAME_ID = 'tiny-swords-chess';
export const TINY_SWORDS_CHESS_MIN_PLAYERS = 2;
export const TINY_SWORDS_CHESS_MAX_PLAYERS = 2;

export type ChessSeat = 0 | 1; // 0 = Mavi Krallık (Beyaz, ilk hamle), 1 = Kırmızı Krallık (Siyah)
export type ChessPieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessPromotionKind = 'q' | 'r' | 'b' | 'n';

export interface ChessPiece {
  readonly kind: ChessPieceKind;
  readonly seat: ChessSeat;
}

export type ChessBoard = ReadonlyArray<ChessPiece | null>; // 64 kare (0 = a8 .. 63 = h1)

export interface ChessCastlingRights {
  readonly whiteKing: boolean;
  readonly whiteQueen: boolean;
  readonly blackKing: boolean;
  readonly blackQueen: boolean;
}

export interface ChessMove {
  readonly from: number;
  readonly to: number;
  readonly promotion?: ChessPromotionKind;
  readonly isCapture?: boolean;
  readonly isEnPassant?: boolean;
  readonly isCastle?: 'king' | 'queen';
}

export const tinySwordsChessSettingsSchema = z.object({
  clockMinutes: z.union([z.literal(5), z.literal(10), z.literal(15)]).default(10),
});
export type TinySwordsChessSettings = z.infer<typeof tinySwordsChessSettingsSchema>;
export const DEFAULT_TINY_SWORDS_CHESS_SETTINGS: TinySwordsChessSettings = {
  clockMinutes: 10,
};

export const tinySwordsChessActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('MAKE_MOVE'),
    from: z.number().int().min(0).max(63),
    to: z.number().int().min(0).max(63),
    promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
  }),
  z.object({
    type: z.literal('RESIGN'),
  }),
]);
export type TinySwordsChessAction = z.infer<typeof tinySwordsChessActionSchema>;

export type TinySwordsChessPhase = 'PLAYING' | 'GAME_OVER';

export interface TinySwordsChessPlayerPublic {
  id: string;
  nickname: string;
  seat: ChessSeat;
  factionColor: 'blue' | 'red';
  isConnected: boolean;
  remainingMs: number;
  capturedPieces: ChessPieceKind[];
}

export interface TinySwordsChessLastMovePublic {
  seq: number;
  from: number;
  to: number;
  piece: ChessPiece;
  captured: ChessPiece | null;
  promotedTo: ChessPromotionKind | null;
  isCastle: 'king' | 'queen' | null;
}

export interface TinySwordsChessMoveRecord {
  seq: number;
  seat: ChessSeat;
  piece: ChessPieceKind;
  from: number;
  to: number;
  captured: ChessPieceKind | null;
  promotedTo: ChessPromotionKind | null;
  isCastle: 'king' | 'queen' | null;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface TinySwordsChessPublicState {
  phase: TinySwordsChessPhase;
  settings: TinySwordsChessSettings;
  board: Array<ChessPiece | null>;
  currentSeat: ChessSeat;
  inCheckSeat: ChessSeat | null;
  lastMove: TinySwordsChessLastMovePublic | null;
  moveHistory: TinySwordsChessMoveRecord[];
  moveCount: number;
  players: [TinySwordsChessPlayerPublic, TinySwordsChessPlayerPublic];
  serverNowMs: number;
  winnerIds: string[];
  isDraw: boolean;
  endReason: 'checkmate' | 'stalemate' | 'timeout' | 'resign' | 'draw_rule' | 'disconnect' | null;
  statusMessage: string | null;
}

export function squareToAlgebraic(sq: number): string {
  const file = String.fromCharCode(97 + (sq % 8));
  const rank = 8 - Math.floor(sq / 8);
  return `${file}${rank}`;
}

export interface TinySwordsChessPrivateState {
  mySeat: ChessSeat;
  legalMoves: Array<{ from: number; to: number; isCapture: boolean; needsPromotion: boolean }>;
}

export function createInitialChessBoard(): Array<ChessPiece | null> {
  const b: Array<ChessPiece | null> = new Array<ChessPiece | null>(64).fill(null);
  const backRank: readonly ChessPieceKind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c += 1) {
    b[c] = { kind: backRank[c]!, seat: 1 };
    b[8 + c] = { kind: 'p', seat: 1 };
    b[48 + c] = { kind: 'p', seat: 0 };
    b[56 + c] = { kind: backRank[c]!, seat: 0 };
  }
  return b;
}

export const INITIAL_CHESS_CASTLING: ChessCastlingRights = {
  whiteKing: true,
  whiteQueen: true,
  blackKing: true,
  blackQueen: true,
};

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function findKingSquare(board: ChessBoard, seat: ChessSeat): number {
  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (p && p.seat === seat && p.kind === 'k') return i;
  }
  return -1;
}

export function isSquareAttackedBy(
  board: ChessBoard,
  sq: number,
  attackerSeat: ChessSeat,
): boolean {
  const tr = Math.floor(sq / 8);
  const tc = sq % 8;

  // Piyon saldırısı
  const pawnFromRow = attackerSeat === 0 ? tr + 1 : tr - 1;
  if (pawnFromRow >= 0 && pawnFromRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc;
      if (pc >= 0 && pc < 8) {
        const p = board[pawnFromRow * 8 + pc];
        if (p && p.seat === attackerSeat && p.kind === 'p') return true;
      }
    }
  }

  // At saldırısı
  const knightDeltas = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ] as const;
  for (const [dr, dc] of knightDeltas) {
    const r = tr + dr;
    const c = tc + dc;
    if (inBounds(r, c)) {
      const p = board[r * 8 + c];
      if (p && p.seat === attackerSeat && p.kind === 'n') return true;
    }
  }

  // Şah saldırısı
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = tr + dr;
      const c = tc + dc;
      if (inBounds(r, c)) {
        const p = board[r * 8 + c];
        if (p && p.seat === attackerSeat && p.kind === 'k') return true;
      }
    }
  }

  // Düz hat (Kale / Vezir)
  const orthoDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  for (const [dr, dc] of orthoDirs) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.seat === attackerSeat && (p.kind === 'r' || p.kind === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Çapraz hat (Fil / Vezir)
  const diagDirs = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const;
  for (const [dr, dc] of diagDirs) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.seat === attackerSeat && (p.kind === 'b' || p.kind === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isSeatInCheck(board: ChessBoard, seat: ChessSeat): boolean {
  const kingSq = findKingSquare(board, seat);
  if (kingSq < 0) return false;
  return isSquareAttackedBy(board, kingSq, seat === 0 ? 1 : 0);
}

function applyRawMove(
  board: ChessBoard,
  move: ChessMove,
): { nextBoard: Array<ChessPiece | null>; captured: ChessPiece | null } {
  const next = [...board];
  const piece = next[move.from]!;
  let captured: ChessPiece | null = next[move.to] ?? null;

  next[move.from] = null;
  if (move.isEnPassant) {
    const capSq = Math.floor(move.from / 8) * 8 + (move.to % 8);
    captured = next[capSq] ?? null;
    next[capSq] = null;
  }

  const placedKind: ChessPieceKind = move.promotion ?? piece.kind;
  next[move.to] = { kind: placedKind, seat: piece.seat };

  if (move.isCastle === 'king') {
    const row = piece.seat === 0 ? 7 : 0;
    next[row * 8 + 7] = null;
    next[row * 8 + 5] = { kind: 'r', seat: piece.seat };
  } else if (move.isCastle === 'queen') {
    const row = piece.seat === 0 ? 7 : 0;
    next[row * 8 + 0] = null;
    next[row * 8 + 3] = { kind: 'r', seat: piece.seat };
  }

  return { nextBoard: next, captured };
}

export function getLegalChessMoves(
  board: ChessBoard,
  seat: ChessSeat,
  castling: ChessCastlingRights,
  enPassantSq: number | null,
): ChessMove[] {
  const opp: ChessSeat = seat === 0 ? 1 : 0;
  const pseudo: ChessMove[] = [];

  for (let sq = 0; sq < 64; sq += 1) {
    const p = board[sq];
    if (!p || p.seat !== seat) continue;
    const r = Math.floor(sq / 8);
    const c = sq % 8;

    if (p.kind === 'p') {
      const dir = seat === 0 ? -1 : 1;
      const startRow = seat === 0 ? 6 : 1;
      const promoRow = seat === 0 ? 0 : 7;
      const r1 = r + dir;
      if (inBounds(r1, c) && !board[r1 * 8 + c]) {
        const to = r1 * 8 + c;
        if (r1 === promoRow) {
          for (const pr of ['q', 'r', 'b', 'n'] as const) {
            pseudo.push({ from: sq, to, promotion: pr, isCapture: false });
          }
        } else {
          pseudo.push({ from: sq, to, isCapture: false });
          const r2 = r + dir * 2;
          if (r === startRow && inBounds(r2, c) && !board[r2 * 8 + c]) {
            pseudo.push({ from: sq, to: r2 * 8 + c, isCapture: false });
          }
        }
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (!inBounds(r1, nc)) continue;
        const to = r1 * 8 + nc;
        const target = board[to];
        if (target && target.seat === opp) {
          if (r1 === promoRow) {
            for (const pr of ['q', 'r', 'b', 'n'] as const) {
              pseudo.push({ from: sq, to, promotion: pr, isCapture: true });
            }
          } else {
            pseudo.push({ from: sq, to, isCapture: true });
          }
        } else if (enPassantSq !== null && to === enPassantSq) {
          pseudo.push({ from: sq, to, isCapture: true, isEnPassant: true });
        }
      }
    } else if (p.kind === 'n') {
      for (const [dr, dc] of [
        [-2, -1],
        [-2, 1],
        [-1, -2],
        [-1, 2],
        [1, -2],
        [1, 2],
        [2, -1],
        [2, 1],
      ] as const) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const to = nr * 8 + nc;
        const target = board[to];
        if (!target || target.seat === opp) {
          pseudo.push({ from: sq, to, isCapture: Boolean(target) });
        }
      }
    } else if (p.kind === 'b' || p.kind === 'r' || p.kind === 'q') {
      const dirs: Array<readonly [number, number]> = [];
      if (p.kind === 'b' || p.kind === 'q') {
        dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      }
      if (p.kind === 'r' || p.kind === 'q') {
        dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      }
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const to = nr * 8 + nc;
          const target = board[to];
          if (!target) {
            pseudo.push({ from: sq, to, isCapture: false });
          } else {
            if (target.seat === opp) pseudo.push({ from: sq, to, isCapture: true });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (p.kind === 'k') {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const to = nr * 8 + nc;
          const target = board[to];
          if (!target || target.seat === opp) {
            pseudo.push({ from: sq, to, isCapture: Boolean(target) });
          }
        }
      }
      // Rok (Castling)
      const homeRow = seat === 0 ? 7 : 0;
      if (r === homeRow && c === 4 && !isSquareAttackedBy(board, sq, opp)) {
        const canKing = seat === 0 ? castling.whiteKing : castling.blackKing;
        const canQueen = seat === 0 ? castling.whiteQueen : castling.blackQueen;
        if (
          canKing &&
          !board[homeRow * 8 + 5] &&
          !board[homeRow * 8 + 6] &&
          board[homeRow * 8 + 7]?.kind === 'r' &&
          board[homeRow * 8 + 7]?.seat === seat &&
          !isSquareAttackedBy(board, homeRow * 8 + 5, opp) &&
          !isSquareAttackedBy(board, homeRow * 8 + 6, opp)
        ) {
          pseudo.push({ from: sq, to: homeRow * 8 + 6, isCastle: 'king', isCapture: false });
        }
        if (
          canQueen &&
          !board[homeRow * 8 + 1] &&
          !board[homeRow * 8 + 2] &&
          !board[homeRow * 8 + 3] &&
          board[homeRow * 8 + 0]?.kind === 'r' &&
          board[homeRow * 8 + 0]?.seat === seat &&
          !isSquareAttackedBy(board, homeRow * 8 + 3, opp) &&
          !isSquareAttackedBy(board, homeRow * 8 + 2, opp)
        ) {
          pseudo.push({ from: sq, to: homeRow * 8 + 2, isCastle: 'queen', isCapture: false });
        }
      }
    }
  }

  return pseudo.filter((m) => {
    const { nextBoard } = applyRawMove(board, m);
    return !isSeatInCheck(nextBoard, seat);
  });
}

export function isInsufficientChessMaterial(board: ChessBoard): boolean {
  const minors: ChessPieceKind[] = [];
  for (const p of board) {
    if (!p || p.kind === 'k') continue;
    if (p.kind === 'p' || p.kind === 'r' || p.kind === 'q') return false;
    minors.push(p.kind);
  }
  return minors.length <= 1;
}

export function applyChessMove(params: {
  board: ChessBoard;
  seat: ChessSeat;
  castling: ChessCastlingRights;
  enPassantSq: number | null;
  halfMoveClock: number;
  from: number;
  to: number;
  promotion?: ChessPromotionKind;
}): {
  board: Array<ChessPiece | null>;
  castling: ChessCastlingRights;
  enPassantSq: number | null;
  halfMoveClock: number;
  movedPiece: ChessPiece;
  captured: ChessPiece | null;
  promotedTo: ChessPromotionKind | null;
  isCastle: 'king' | 'queen' | null;
  nextSeat: ChessSeat;
  inCheckSeat: ChessSeat | null;
  outcome: 'ongoing' | 'checkmate' | 'stalemate' | 'draw_rule';
} | null {
  const legal = getLegalChessMoves(params.board, params.seat, params.castling, params.enPassantSq);
  const chosen = legal.find(
    (m) =>
      m.from === params.from &&
      m.to === params.to &&
      (m.promotion ? m.promotion === (params.promotion ?? 'q') : true),
  );
  if (!chosen) return null;

  const movedPiece = params.board[chosen.from]!;
  const { nextBoard, captured } = applyRawMove(params.board, chosen);

  const nextCastling: ChessCastlingRights = {
    whiteKing:
      params.castling.whiteKing && chosen.from !== 60 && chosen.from !== 63 && chosen.to !== 63,
    whiteQueen:
      params.castling.whiteQueen && chosen.from !== 60 && chosen.from !== 56 && chosen.to !== 56,
    blackKing:
      params.castling.blackKing && chosen.from !== 4 && chosen.from !== 7 && chosen.to !== 7,
    blackQueen:
      params.castling.blackQueen && chosen.from !== 4 && chosen.from !== 0 && chosen.to !== 0,
  };

  let nextEnPassant: number | null = null;
  if (movedPiece.kind === 'p' && Math.abs(chosen.to - chosen.from) === 16) {
    nextEnPassant = (chosen.from + chosen.to) / 2;
  }

  const nextHalfMove = movedPiece.kind === 'p' || captured ? 0 : params.halfMoveClock + 1;
  const nextSeat: ChessSeat = params.seat === 0 ? 1 : 0;
  const oppInCheck = isSeatInCheck(nextBoard, nextSeat);
  const oppLegal = getLegalChessMoves(nextBoard, nextSeat, nextCastling, nextEnPassant);

  let outcome: 'ongoing' | 'checkmate' | 'stalemate' | 'draw_rule' = 'ongoing';
  if (oppLegal.length === 0) {
    outcome = oppInCheck ? 'checkmate' : 'stalemate';
  } else if (nextHalfMove >= 100 || isInsufficientChessMaterial(nextBoard)) {
    outcome = 'draw_rule';
  }

  return {
    board: nextBoard,
    castling: nextCastling,
    enPassantSq: nextEnPassant,
    halfMoveClock: nextHalfMove,
    movedPiece,
    captured,
    promotedTo: chosen.promotion ?? null,
    isCastle: chosen.isCastle ?? null,
    nextSeat,
    inCheckSeat: oppInCheck ? nextSeat : null,
    outcome,
  };
}
