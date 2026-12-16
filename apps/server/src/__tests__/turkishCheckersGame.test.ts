import { describe, expect, it } from 'vitest';
import {
  applyCheckersStep,
  countCheckersPieces,
  createInitialCheckersBoard,
  getLegalCheckersSteps,
  rowColToSq,
  type CheckersBoard,
} from '@parti/shared';
import { createTurkishCheckersGame } from '../games/turkishCheckersGame';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function emptyBoard(): CheckersBoard {
  return Array.from({ length: 64 }, () => null);
}

describe('Türk Daması — Saf Motor, Bilinen Konumlar ve Simülasyon Testleri', () => {
  it('başlangıçta her oyuncunun 16 taşı vardır ve sadece ileri/yana 1 kare hamleler üretilir', () => {
    const board = createInitialCheckersBoard();
    expect(countCheckersPieces(board, 0)).toEqual({ total: 16, kings: 0 });
    expect(countCheckersPieces(board, 1)).toEqual({ total: 16, kings: 0 });

    const legal0 = getLegalCheckersSteps(board, 0, null);
    expect(legal0.mustCapture).toBe(false);
    // 5. satırdaki 8 taşın her biri 4. satıra 1 ileri gidebilir (yana dolu, 6. satır bloke)
    expect(legal0.steps.length).toBe(8);
  });

  it('zorunlu alma ve çoğunluk kuralı: 2 taş alan zincir varken 1 taş alan atlama reddedilir', () => {
    const board = emptyBoard();
    // Taş A (5,1): ileri tek alma (4,1) -> (3,1) [1 taş]
    board[rowColToSq(5, 1)] = { owner: 0, isKing: false };
    board[rowColToSq(4, 1)] = { owner: 1, isKing: false };

    // Taş B (5,5): ileri (4,5)->(3,5) sonra yana (3,4)->(3,3) [2 taşlık zincir!]
    board[rowColToSq(5, 5)] = { owner: 0, isKing: false };
    board[rowColToSq(4, 5)] = { owner: 1, isKing: false };
    board[rowColToSq(3, 4)] = { owner: 1, isKing: false };

    const legal = getLegalCheckersSteps(board, 0, null);
    expect(legal.mustCapture).toBe(true);
    // Yalnızca 2 taşlık zinciri başlatan (5,5) -> (3,5) yasal olmalı!
    expect(legal.steps).toEqual([
      {
        from: rowColToSq(5, 5),
        to: rowColToSq(3, 5),
        capturedSquare: rowColToSq(4, 5),
      },
    ]);

    // 1 taşlık atlama reddedilmeli
    const rejected = applyCheckersStep(board, 0, null, rowColToSq(5, 1), rowColToSq(3, 1), 0);
    expect(rejected).toBeNull();

    // 1. adım oynanır -> zincir devam eder ve (4,5) henüz tahtadan kalkmaz!
    const step1 = applyCheckersStep(board, 0, null, rowColToSq(5, 5), rowColToSq(3, 5), 0)!;
    expect(step1.turnEnded).toBe(false);
    expect(step1.activeChain?.pieceSquare).toBe(rowColToSq(3, 5));
    expect(step1.board[rowColToSq(4, 5)]).not.toBeNull();

    // 2. adım oynanır -> zincir biter ve iki alınan taş da tahtadan kalkar!
    const step2 = applyCheckersStep(
      step1.board,
      0,
      step1.activeChain,
      rowColToSq(3, 5),
      rowColToSq(3, 3),
      0,
    )!;
    expect(step2.turnEnded).toBe(true);
    expect(step2.capturedCountTotal).toBe(2);
    expect(step2.board[rowColToSq(4, 5)]).toBeNull();
    expect(step2.board[rowColToSq(3, 4)]).toBeNull();
  });

  it('Dama terfisi, uçan Dama alması ve 1v1 Dama yetersiz materyal beraberliği çalışır', () => {
    const board = emptyBoard();
    // Seat 0 taşı (1,2)'den (0,2)'ye ilerleyip Dama olur; Seat 1'in (7,7)'de 1 Daması var -> 1v1 Dama beraberlik!
    board[rowColToSq(1, 2)] = { owner: 0, isKing: false };
    board[rowColToSq(7, 7)] = { owner: 1, isKing: true };

    const res = applyCheckersStep(board, 0, null, rowColToSq(1, 2), rowColToSq(0, 2), 0)!;
    expect(res.promoted).toBe(true);
    expect(res.board[rowColToSq(0, 2)]?.isKing).toBe(true);
    expect(res.isDraw).toBe(true);

    // Uçan Dama: arada boşluk varken (0,0)'dan (0,4)'teki rakibin üstünden (0,5), (0,6), (0,7)'ye inebilir
    const flyBoard = emptyBoard();
    flyBoard[rowColToSq(0, 0)] = { owner: 0, isKing: true };
    flyBoard[rowColToSq(0, 4)] = { owner: 1, isKing: false };
    flyBoard[rowColToSq(7, 7)] = { owner: 1, isKing: false };
    const flyLegal = getLegalCheckersSteps(flyBoard, 0, null);
    expect(flyLegal.mustCapture).toBe(true);
    expect(flyLegal.steps.map((s) => s.to).sort((a, b) => a - b)).toEqual([
      rowColToSq(0, 5),
      rowColToSq(0, 6),
      rowColToSq(0, 7),
    ]);
  });

  it('50 hamle (100 yarı hamle) kuralı beraberlik üretir', () => {
    const board = emptyBoard();
    board[rowColToSq(0, 0)] = { owner: 0, isKing: true };
    board[rowColToSq(7, 7)] = { owner: 1, isKing: true };
    board[rowColToSq(7, 6)] = { owner: 1, isKing: false };

    const res = applyCheckersStep(board, 0, null, rowColToSq(0, 0), rowColToSq(0, 1), 99)!;
    expect(res.isDraw).toBe(true);
    expect(res.quietPlies).toBe(100);
  });

  it('400 rastgele Türk Daması oyunu simülasyonu: 0 kilitlenme, kurallara uygun bitiş ve sıralama', () => {
    const rng = createSeededRng(1923);
    for (let sim = 0; sim < 400; sim += 1) {
      let now = 10_000;
      const game = createTurkishCheckersGame({ rng, now: () => now });
      let state = game.createInitialState([
        { id: 'p1', nickname: 'Ali' },
        { id: 'p2', nickname: 'Veli' },
      ]);

      let steps = 0;
      while (!game.isFinished(state) && steps < 600) {
        steps += 1;
        const pub = game.getPublicState(state);
        expect(pub.legalSteps.length).toBeGreaterThan(0);
        if (steps % 41 === 0) {
          now += 46_000;
          state = game.onTick!(state, 46_000);
        } else {
          const picked = pub.legalSteps[Math.floor(rng() * pub.legalSteps.length)]!;
          const res = game.handleAction(state, pub.currentTurnPlayerId, {
            type: 'MOVE_STEP',
            from: picked.from,
            to: picked.to,
          });
          expect(res.ok).toBe(true);
          if (res.ok) state = res.state;
        }
      }

      expect(game.isFinished(state)).toBe(true);
      const standings = game.getFinalStandings(state);
      expect(standings.length).toBe(2);
    }
  }, 25_000);
});
