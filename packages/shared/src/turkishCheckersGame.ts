import { z } from 'zod';

export const TURKISH_CHECKERS_GAME_ID = 'turkish-checkers';
export const TURKISH_CHECKERS_MIN_PLAYERS = 2;
export const TURKISH_CHECKERS_MAX_PLAYERS = 2;

export interface CheckersPiece {
  readonly owner: 0 | 1;
  readonly isKing: boolean;
}

export type CheckersBoard = Array<CheckersPiece | null>;

export interface CheckersStepOption {
  readonly from: number;
  readonly to: number;
  readonly capturedSquare: number | null;
}

export interface CheckersActiveChain {
  readonly pieceSquare: number;
  readonly capturedSquares: readonly number[];
}

export const turkishCheckersSettingsSchema = z.object({
  turnDurationSeconds: z.union([z.literal(30), z.literal(45), z.literal(60)]).default(45),
});

export type TurkishCheckersSettings = z.infer<typeof turkishCheckersSettingsSchema>;
export const DEFAULT_TURKISH_CHECKERS_SETTINGS: TurkishCheckersSettings =
  turkishCheckersSettingsSchema.parse({});

export const turkishCheckersActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('MOVE_STEP'),
    from: z.number().int().min(0).max(63),
    to: z.number().int().min(0).max(63),
  }),
]);

export type TurkishCheckersAction = z.infer<typeof turkishCheckersActionSchema>;

export type TurkishCheckersPhase = 'PLAYING' | 'GAME_OVER';

export interface TurkishCheckersPublicPlayer {
  id: string;
  nickname: string;
  seat: 0 | 1;
  pieceCount: number;
  kingCount: number;
  score: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface TurkishCheckersPublicState {
  phase: TurkishCheckersPhase;
  board: Array<CheckersPiece | null>;
  currentSeat: 0 | 1;
  currentTurnPlayerId: string;
  currentTurnNickname: string;
  mustCapture: boolean;
  activeChain: CheckersActiveChain | null;
  legalSteps: CheckersStepOption[];
  lastMoveFrom: number | null;
  lastMoveTo: number | null;
  quietPlies: number;
  players: TurkishCheckersPublicPlayer[];
  phaseEndsAt: number | null;
  serverNow: number;
  winnerIds: string[];
  isDraw: boolean;
  statusMessage: string | null;
}

export interface TurkishCheckersPrivateState {
  mySeat: 0 | 1 | null;
  isMyTurn: boolean;
}

// ==================== SAF (PURE) TÜRK DAMASI MOTORU ====================

export function sqToRowCol(sq: number): [number, number] {
  return [Math.floor(sq / 8), sq % 8];
}

export function rowColToSq(row: number, col: number): number {
  return row * 8 + col;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

/**
 * Standart 8×8 Türk Daması başlangıç konumu:
 * - Seat 1 (üst, aşağı ilerler): 1. ve 2. satırlar (16 taş)
 * - Seat 0 (alt, yukarı ilerler): 5. ve 6. satırlar (16 taş)
 */
export function createInitialCheckersBoard(): CheckersBoard {
  const board: CheckersBoard = Array.from({ length: 64 }, () => null);
  for (let col = 0; col < 8; col += 1) {
    board[rowColToSq(1, col)] = { owner: 1, isKing: false };
    board[rowColToSq(2, col)] = { owner: 1, isKing: false };
    board[rowColToSq(5, col)] = { owner: 0, isKing: false };
    board[rowColToSq(6, col)] = { owner: 0, isKing: false };
  }
  return board;
}

const ALL_ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function getManCaptureDirs(owner: 0 | 1): ReadonlyArray<readonly [number, number]> {
  const forward = owner === 0 ? -1 : 1;
  return [
    [forward, 0],
    [0, -1],
    [0, 1],
  ];
}

interface CaptureSequence {
  steps: CheckersStepOption[];
  capturedCount: number;
}

function findSingleCapturesFrom(
  board: ReadonlyArray<CheckersPiece | null>,
  fromSq: number,
  piece: CheckersPiece,
  alreadyCaptured: ReadonlySet<number>,
): CheckersStepOption[] {
  const [r, c] = sqToRowCol(fromSq);
  const results: CheckersStepOption[] = [];

  if (!piece.isKing) {
    for (const [dr, dc] of getManCaptureDirs(piece.owner)) {
      const midR = r + dr;
      const midC = c + dc;
      const landR = r + 2 * dr;
      const landC = c + 2 * dc;
      if (!inBounds(landR, landC)) continue;
      const midSq = rowColToSq(midR, midC);
      const landSq = rowColToSq(landR, landC);
      const midPiece = board[midSq];
      if (
        midPiece &&
        midPiece.owner !== piece.owner &&
        !alreadyCaptured.has(midSq) &&
        board[landSq] === null
      ) {
        results.push({ from: fromSq, to: landSq, capturedSquare: midSq });
      }
    }
    return results;
  }

  // Dama (Şah): dikey/yatay 4 yönde ilk rakip taşın üstünden atlayıp ardındaki boş karelere inebilir
  for (const [dr, dc] of ALL_ORTHO_DIRS) {
    let curR = r + dr;
    let curC = c + dc;
    while (inBounds(curR, curC)) {
      const curSq = rowColToSq(curR, curC);
      const occupant = board[curSq];
      if (!occupant) {
        curR += dr;
        curC += dc;
        continue;
      }
      // Kendi taşı veya daha önce üzerinden atlanmış taş -> bu yönde atlama durur
      if (occupant.owner === piece.owner || alreadyCaptured.has(curSq)) {
        break;
      }
      // İlk kez karşılaşılan rakip taş: arkasındaki tüm boş karelere inebilir
      let landR = curR + dr;
      let landC = curC + dc;
      while (inBounds(landR, landC)) {
        const landSq = rowColToSq(landR, landC);
        if (board[landSq] !== null) {
          break;
        }
        results.push({ from: fromSq, to: landSq, capturedSquare: curSq });
        landR += dr;
        landC += dc;
      }
      break;
    }
  }

  return results;
}

function searchMaxCaptureSequences(
  board: ReadonlyArray<CheckersPiece | null>,
  fromSq: number,
  piece: CheckersPiece,
  alreadyCaptured: ReadonlySet<number>,
): CaptureSequence[] {
  const immediate = findSingleCapturesFrom(board, fromSq, piece, alreadyCaptured);
  if (immediate.length === 0) {
    return [];
  }

  let bestLen = 0;
  let bestSeqs: CaptureSequence[] = [];

  for (const step of immediate) {
    const nextBoard = [...board];
    nextBoard[fromSq] = null;
    nextBoard[step.to] = piece;
    // Alınan taş hamle bitene kadar tahtada kalır, ancak tekrar atlanamaz
    const nextCaptured = new Set(alreadyCaptured);
    if (step.capturedSquare !== null) {
      nextCaptured.add(step.capturedSquare);
    }

    const subSeqs = searchMaxCaptureSequences(nextBoard, step.to, piece, nextCaptured);
    const expanded: CaptureSequence[] =
      subSeqs.length === 0
        ? [{ steps: [step], capturedCount: 1 }]
        : subSeqs.map((sub) => ({
            steps: [step, ...sub.steps],
            capturedCount: 1 + sub.capturedCount,
          }));

    for (const seq of expanded) {
      if (seq.capturedCount > bestLen) {
        bestLen = seq.capturedCount;
        bestSeqs = [seq];
      } else if (seq.capturedCount === bestLen) {
        bestSeqs.push(seq);
      }
    }
  }

  return bestSeqs;
}

function findQuietMovesForPiece(
  board: ReadonlyArray<CheckersPiece | null>,
  fromSq: number,
  piece: CheckersPiece,
): CheckersStepOption[] {
  const [r, c] = sqToRowCol(fromSq);
  const moves: CheckersStepOption[] = [];

  if (!piece.isKing) {
    for (const [dr, dc] of getManCaptureDirs(piece.owner)) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc)) {
        const toSq = rowColToSq(nr, nc);
        if (board[toSq] === null) {
          moves.push({ from: fromSq, to: toSq, capturedSquare: null });
        }
      }
    }
    return moves;
  }

  for (const [dr, dc] of ALL_ORTHO_DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const toSq = rowColToSq(nr, nc);
      if (board[toSq] !== null) break;
      moves.push({ from: fromSq, to: toSq, capturedSquare: null });
      nr += dr;
      nc += dc;
    }
  }
  return moves;
}

/**
 * Verilen konumda (ve varsa devam eden zincirde) yasal bir sonraki adımları üretir.
 * Alma varsa ZORUNLUDUR ve yalnızca maksimum taşı alan dizilerin ilk adımları döndürülür.
 */
export function getLegalCheckersSteps(
  board: ReadonlyArray<CheckersPiece | null>,
  seat: 0 | 1,
  activeChain: CheckersActiveChain | null = null,
): { mustCapture: boolean; steps: CheckersStepOption[] } {
  if (activeChain) {
    const piece = board[activeChain.pieceSquare];
    if (!piece || piece.owner !== seat) {
      return { mustCapture: false, steps: [] };
    }
    const already = new Set(activeChain.capturedSquares);
    const seqs = searchMaxCaptureSequences(board, activeChain.pieceSquare, piece, already);
    const dedup = new Map<string, CheckersStepOption>();
    for (const seq of seqs) {
      const first = seq.steps[0]!;
      dedup.set(`${first.from}-${first.to}`, first);
    }
    return { mustCapture: dedup.size > 0, steps: Array.from(dedup.values()) };
  }

  let globalMax = 0;
  let bestFirstSteps: CheckersStepOption[] = [];

  for (let sq = 0; sq < 64; sq += 1) {
    const piece = board[sq];
    if (!piece || piece.owner !== seat) continue;
    const seqs = searchMaxCaptureSequences(board, sq, piece, new Set());
    for (const seq of seqs) {
      if (seq.capturedCount > globalMax) {
        globalMax = seq.capturedCount;
        bestFirstSteps = [seq.steps[0]!];
      } else if (seq.capturedCount === globalMax) {
        bestFirstSteps.push(seq.steps[0]!);
      }
    }
  }

  if (globalMax > 0) {
    const dedup = new Map<string, CheckersStepOption>();
    for (const step of bestFirstSteps) {
      dedup.set(`${step.from}-${step.to}`, step);
    }
    return { mustCapture: true, steps: Array.from(dedup.values()) };
  }

  const quiet: CheckersStepOption[] = [];
  for (let sq = 0; sq < 64; sq += 1) {
    const piece = board[sq];
    if (!piece || piece.owner !== seat) continue;
    quiet.push(...findQuietMovesForPiece(board, sq, piece));
  }
  return { mustCapture: false, steps: quiet };
}

export function countCheckersPieces(
  board: ReadonlyArray<CheckersPiece | null>,
  seat: 0 | 1,
): { total: number; kings: number } {
  let total = 0;
  let kings = 0;
  for (const p of board) {
    if (p && p.owner === seat) {
      total += 1;
      if (p.isKing) kings += 1;
    }
  }
  return { total, kings };
}

export interface CheckersStepResult {
  board: CheckersBoard;
  nextSeat: 0 | 1;
  activeChain: CheckersActiveChain | null;
  turnEnded: boolean;
  promoted: boolean;
  capturedCountTotal: number;
  quietPlies: number;
  winnerSeat: 0 | 1 | null;
  isDraw: boolean;
  drawReason: string | null;
}

export function applyCheckersStep(
  prevBoard: ReadonlyArray<CheckersPiece | null>,
  seat: 0 | 1,
  activeChain: CheckersActiveChain | null,
  fromSq: number,
  toSq: number,
  prevQuietPlies: number,
): CheckersStepResult | null {
  const { steps } = getLegalCheckersSteps(prevBoard, seat, activeChain);
  const matched = steps.find((s) => s.from === fromSq && s.to === toSq);
  if (!matched) {
    return null;
  }

  const movingPiece = prevBoard[fromSq];
  if (!movingPiece) return null;

  const board: CheckersBoard = [...prevBoard];
  board[fromSq] = null;
  board[toSq] = movingPiece;

  const capturedList = [
    ...(activeChain ? activeChain.capturedSquares : []),
    ...(matched.capturedSquare !== null ? [matched.capturedSquare] : []),
  ];

  // Eğer bu adım bir alma adımıysa, zincirin devam edip etmediğini kontrol et
  if (matched.capturedSquare !== null) {
    const nextChain: CheckersActiveChain = {
      pieceSquare: toSq,
      capturedSquares: capturedList,
    };
    const continuation = getLegalCheckersSteps(board, seat, nextChain);
    if (continuation.steps.length > 0) {
      return {
        board,
        nextSeat: seat,
        activeChain: nextChain,
        turnEnded: false,
        promoted: false,
        capturedCountTotal: 0,
        quietPlies: 0,
        winnerSeat: null,
        isDraw: false,
        drawReason: null,
      };
    }

    // Zincir tamamlandı -> alınan tüm taşlar şimdi tahtadan kalkar!
    for (const capSq of capturedList) {
      board[capSq] = null;
    }
  }

  // Terfi kontrolü (hamle sonunda son sıraya ulaşan taş Dama olur)
  const [landRow] = sqToRowCol(toSq);
  const promotionRow = seat === 0 ? 0 : 7;
  let promoted = false;
  if (!movingPiece.isKing && landRow === promotionRow) {
    board[toSq] = { owner: seat, isKing: true };
    promoted = true;
  }

  // 50 hamle (100 yarı hamle) kuralı: alma veya normal taş ilerletmesi sayacı sıfırlar
  const [fromRow] = sqToRowCol(fromSq);
  const pawnAdvanced = !movingPiece.isKing && landRow !== fromRow;
  const nextQuietPlies =
    capturedList.length > 0 || pawnAdvanced ? 0 : prevQuietPlies + 1;

  const nextSeat: 0 | 1 = seat === 0 ? 1 : 0;

  // Bitiş & beraberlik kontrolleri
  const oppCounts = countCheckersPieces(board, nextSeat);
  const ownCounts = countCheckersPieces(board, seat);

  if (oppCounts.total === 0) {
    return {
      board,
      nextSeat,
      activeChain: null,
      turnEnded: true,
      promoted,
      capturedCountTotal: capturedList.length,
      quietPlies: nextQuietPlies,
      winnerSeat: seat,
      isDraw: false,
      drawReason: null,
    };
  }

  const oppLegal = getLegalCheckersSteps(board, nextSeat, null);
  if (oppLegal.steps.length === 0) {
    return {
      board,
      nextSeat,
      activeChain: null,
      turnEnded: true,
      promoted,
      capturedCountTotal: capturedList.length,
      quietPlies: nextQuietPlies,
      winnerSeat: seat,
      isDraw: false,
      drawReason: null,
    };
  }

  // Yetersiz materyal: her iki tarafta yalnızca 1'er Dama kaldıysa beraberlik
  if (
    ownCounts.total === 1 &&
    ownCounts.kings === 1 &&
    oppCounts.total === 1 &&
    oppCounts.kings === 1
  ) {
    return {
      board,
      nextSeat,
      activeChain: null,
      turnEnded: true,
      promoted,
      capturedCountTotal: capturedList.length,
      quietPlies: nextQuietPlies,
      winnerSeat: null,
      isDraw: true,
      drawReason: 'Her iki tarafta yalnızca birer Dama kaldığı için oyun berabere bitti.',
    };
  }

  // 50 hamle kuralı (100 yarı hamle boyunca alma veya taş ilerletme yoksa beraberlik)
  if (nextQuietPlies >= 100) {
    return {
      board,
      nextSeat,
      activeChain: null,
      turnEnded: true,
      promoted,
      capturedCountTotal: capturedList.length,
      quietPlies: nextQuietPlies,
      winnerSeat: null,
      isDraw: true,
      drawReason: '50 hamle boyunca alma veya taş ilerletme olmadığı için oyun berabere bitti.',
    };
  }

  return {
    board,
    nextSeat,
    activeChain: null,
    turnEnded: true,
    promoted,
    capturedCountTotal: capturedList.length,
    quietPlies: nextQuietPlies,
    winnerSeat: null,
    isDraw: false,
    drawReason: null,
  };
}
