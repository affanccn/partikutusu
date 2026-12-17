import { z } from 'zod';

export const MANGALA_GAME_ID = 'mangala';
export const MANGALA_MIN_PLAYERS = 2;
export const MANGALA_MAX_PLAYERS = 2;

export const MANGALA_PITS_PER_PLAYER = 6;
export const MANGALA_INITIAL_STONES_PER_PIT = 4;
export const MANGALA_TOTAL_STONES = 48;

export const mangalaSettingsSchema = z.object({
  turnDurationSeconds: z.union([z.literal(20), z.literal(30), z.literal(45)]).default(30),
});

export type MangalaSettings = z.infer<typeof mangalaSettingsSchema>;
export const DEFAULT_MANGALA_SETTINGS: MangalaSettings = mangalaSettingsSchema.parse({});

export const mangalaActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SOW'),
    /** Oyuncunun kendi tarafındaki kuyu indeksi: 0..5 */
    pitIndex: z.number().int().min(0).max(5),
  }),
]);

export type MangalaAction = z.infer<typeof mangalaActionSchema>;

export type MangalaPhase = 'PLAYING' | 'GAME_OVER';

export interface MangalaLastMove {
  id: number;
  seat: 0 | 1;
  playerId: string;
  nickname: string;
  startBoardIndex: number;
  /** Adım adım taşların bırakıldığı hücre indeksleri (0..13) */
  steps: number[];
  capturedCount: number;
  captureKind: 'none' | 'even' | 'opposite';
  extraTurn: boolean;
}

export interface MangalaPublicPlayer {
  id: string;
  nickname: string;
  seat: 0 | 1;
  score: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface MangalaPublicState {
  phase: MangalaPhase;
  /**
   * 14 hücrelik tahta dizisi:
   * - 0..5: 0. oyuncunun kuyuları (soldan sağa)
   * - 6: 0. oyuncunun hazinesi
   * - 7..12: 1. oyuncunun kuyuları (saat yönünün tersinde ilerler)
   * - 13: 1. oyuncunun hazinesi
   */
  board: number[];
  currentSeat: 0 | 1;
  currentTurnPlayerId: string;
  currentTurnNickname: string;
  legalLocalPits: number[];
  lastMove: MangalaLastMove | null;
  players: MangalaPublicPlayer[];
  phaseEndsAt: number | null;
  serverNow: number;
  winnerIds: string[];
  statusMessage: string | null;
}

export interface MangalaPrivateState {
  mySeat: 0 | 1 | null;
  isMyTurn: boolean;
}

// ==================== SAF (PURE) TÜRK MANGALASI MOTORU ====================

export function createInitialMangalaBoard(): number[] {
  return [
    4,
    4,
    4,
    4,
    4,
    4,
    0, // Seat 0 kuyuları (0..5) + hazine (6)
    4,
    4,
    4,
    4,
    4,
    4,
    0, // Seat 1 kuyuları (7..12) + hazine (13)
  ];
}

export function getMangalaStoreIndex(seat: 0 | 1): number {
  return seat === 0 ? 6 : 13;
}

export function getMangalaOpponentStoreIndex(seat: 0 | 1): number {
  return seat === 0 ? 13 : 6;
}

export function localPitToBoardIndex(seat: 0 | 1, localPit: number): number {
  return seat === 0 ? localPit : 7 + localPit;
}

export function isOwnPit(seat: 0 | 1, boardIndex: number): boolean {
  return seat === 0 ? boardIndex >= 0 && boardIndex <= 5 : boardIndex >= 7 && boardIndex <= 12;
}

export function isOpponentPit(seat: 0 | 1, boardIndex: number): boolean {
  return seat === 0 ? boardIndex >= 7 && boardIndex <= 12 : boardIndex >= 0 && boardIndex <= 5;
}

export function getOppositePitIndex(boardIndex: number): number {
  return 12 - boardIndex;
}

export function getLegalMangalaPits(board: readonly number[], seat: 0 | 1): number[] {
  const legal: number[] = [];
  for (let local = 0; local < MANGALA_PITS_PER_PLAYER; local += 1) {
    const idx = localPitToBoardIndex(seat, local);
    if ((board[idx] ?? 0) > 0) {
      legal.push(local);
    }
  }
  return legal;
}

export interface MangalaMoveResult {
  board: number[];
  nextSeat: 0 | 1;
  extraTurn: boolean;
  steps: number[];
  capturedCount: number;
  captureKind: 'none' | 'even' | 'opposite';
  isGameOver: boolean;
}

/**
 * Türk Mangalası hamlesini saf olarak uygular:
 * 1) Tek taş varsa bir sonraki hücreye aktarılır; birden fazla taş varsa ilk taş kendi kuyusunda kalır,
 *    kalanlar saat yönünün tersinde (rakibin hazinesi atlanarak) tek tek dağıtılır.
 * 2) Son taş kendi hazinesine düşerse ekstra tur kazanılır.
 * 3) Son taş rakip kuyuya düşüp kuyudaki taş sayısını çift yaparsa o kuyu tamamen alınır.
 * 4) Son taş kendi boş kuyusuna düşerse (ve karşısındaki rakip kuyu doluysa) iki kuyudaki taşlar alınır.
 * 5) Bir tarafın tüm kuyuları boşalınca oyun biter; kalan taşlar bulunduğu tarafın sahibinin hazinesine gider.
 */
export function applyMangalaMove(
  prevBoard: readonly number[],
  seat: 0 | 1,
  localPit: number,
): MangalaMoveResult {
  const board = [...prevBoard];
  const startIdx = localPitToBoardIndex(seat, localPit);
  const stones = board[startIdx] ?? 0;
  if (stones <= 0) {
    return {
      board,
      nextSeat: seat,
      extraTurn: false,
      steps: [],
      capturedCount: 0,
      captureKind: 'none',
      isGameOver: false,
    };
  }

  const ownStore = getMangalaStoreIndex(seat);
  const oppStore = getMangalaOpponentStoreIndex(seat);
  const steps: number[] = [];

  board[startIdx] = 0;
  let cursor = startIdx;
  let remaining = stones;

  if (stones === 1) {
    // Tek taş bir sonraki hücreye gider
    cursor = (cursor + 1) % 14;
    if (cursor === oppStore) {
      cursor = (cursor + 1) % 14;
    }
    board[cursor] = (board[cursor] ?? 0) + 1;
    steps.push(cursor);
    remaining = 0;
  } else {
    // Birden fazla taş: ilk taş başlangıç kuyusuna bırakılır
    board[startIdx] = 1;
    steps.push(startIdx);
    remaining -= 1;

    while (remaining > 0) {
      cursor = (cursor + 1) % 14;
      if (cursor === oppStore) {
        continue;
      }
      board[cursor] = (board[cursor] ?? 0) + 1;
      steps.push(cursor);
      remaining -= 1;
    }
  }

  const lastIdx = cursor;
  let extraTurn = false;
  let capturedCount = 0;
  let captureKind: 'none' | 'even' | 'opposite' = 'none';

  if (lastIdx === ownStore) {
    extraTurn = true;
  } else if (isOpponentPit(seat, lastIdx)) {
    const countHere = board[lastIdx] ?? 0;
    if (countHere > 0 && countHere % 2 === 0) {
      capturedCount = countHere;
      captureKind = 'even';
      board[ownStore] = (board[ownStore] ?? 0) + countHere;
      board[lastIdx] = 0;
    }
  } else if (isOwnPit(seat, lastIdx)) {
    const countHere = board[lastIdx] ?? 0;
    const oppIdx = getOppositePitIndex(lastIdx);
    const oppCount = board[oppIdx] ?? 0;
    if (countHere === 1 && oppCount > 0) {
      capturedCount = oppCount + 1;
      captureKind = 'opposite';
      board[ownStore] = (board[ownStore] ?? 0) + capturedCount;
      board[lastIdx] = 0;
      board[oppIdx] = 0;
    }
  }

  // Bir tarafın tüm kuyuları boşaldıysa oyun biter; Türk Mangalası Kural #4: kuyularını ilk boşaltan oyuncu rakibin kalan tüm taşlarını alır
  const seat0SideSum = board[0]! + board[1]! + board[2]! + board[3]! + board[4]! + board[5]!;
  const seat1SideSum = board[7]! + board[8]! + board[9]! + board[10]! + board[11]! + board[12]!;

  let isGameOver = false;
  if (seat0SideSum === 0 || seat1SideSum === 0) {
    isGameOver = true;
    if (seat0SideSum === 0) {
      board[6] = (board[6] ?? 0) + seat1SideSum;
    } else {
      board[13] = (board[13] ?? 0) + seat0SideSum;
    }
    for (let i = 0; i <= 5; i += 1) board[i] = 0;
    for (let i = 7; i <= 12; i += 1) board[i] = 0;
  }

  const nextSeat: 0 | 1 = isGameOver ? seat : extraTurn ? seat : seat === 0 ? 1 : 0;

  return {
    board,
    nextSeat,
    extraTurn: !isGameOver && extraTurn,
    steps,
    capturedCount,
    captureKind,
    isGameOver,
  };
}
