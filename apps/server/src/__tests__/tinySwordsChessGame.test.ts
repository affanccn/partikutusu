import { DEFAULT_TINY_SWORDS_CHESS_SETTINGS, getLegalChessMoves } from '@parti/shared';
import { describe, expect, it } from 'vitest';
import { createTinySwordsChessGame } from '../games/tinySwordsChessGame';

const PLAYERS = [
  { id: 'p1', nickname: 'MaviKral', color: 'sky' as const },
  { id: 'p2', nickname: 'KirmiziKral', color: 'rose' as const },
];

describe('Tiny Swords Satranç (tiny-swords-chess)', () => {
  it('başlangıçta 20 geçerli hamle üretir ve Çoban Matı ile oyunu bitirir', () => {
    let clock = 10_000;
    const mod = createTinySwordsChessGame({ now: () => clock });
    let st = mod.createInitialState(PLAYERS, DEFAULT_TINY_SWORDS_CHESS_SETTINGS);

    expect(getLegalChessMoves(st.board, 0, st.castling, st.enPassantSq)).toHaveLength(20);

    // 1. e2-e4 (52->36), e7-e5 (12->28)
    const moves: Array<[string, number, number]> = [
      ['p1', 52, 36],
      ['p2', 12, 28],
      // 2. f1-c4 (61->34), b8-c6 (1->18)
      ['p1', 61, 34],
      ['p2', 1, 18],
      // 3. d1-h5 (59->31), g8-f6 (6->21)
      ['p1', 59, 31],
      ['p2', 6, 21],
      // 4. h5xf7# (31->13) Çoban Matı!
      ['p1', 31, 13],
    ];

    for (const [pid, from, to] of moves) {
      clock += 2_000;
      const res = mod.handleAction(st, pid, { type: 'MAKE_MOVE', from, to });
      expect(res.ok, `${pid} ${from}->${to}`).toBe(true);
      if (res.ok) st = res.state;
    }

    expect(st.phase).toBe('GAME_OVER');
    expect(st.endReason).toBe('checkmate');
    expect(st.winnerIds).toEqual(['p1']);
    expect(mod.isFinished(st)).toBe(true);
  });

  it('sıra dışı hamleyi reddeder ve çekilme (RESIGN) ile rakibi kazandırır', () => {
    const mod = createTinySwordsChessGame({ now: () => 5_000 });
    const st = mod.createInitialState(PLAYERS, DEFAULT_TINY_SWORDS_CHESS_SETTINGS);

    const wrongTurn = mod.handleAction(st, 'p2', { type: 'MAKE_MOVE', from: 12, to: 28 });
    expect(wrongTurn.ok).toBe(false);

    const resign = mod.handleAction(st, 'p1', { type: 'RESIGN' });
    expect(resign.ok).toBe(true);
    if (resign.ok) {
      expect(resign.state.phase).toBe('GAME_OVER');
      expect(resign.state.winnerIds).toEqual(['p2']);
    }
  });
});
