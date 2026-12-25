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

  const setup = () => {
    const time = { now: 10_000 };
    const mod = createTinySwordsChessGame({ now: () => time.now });
    const st = mod.createInitialState(PLAYERS, DEFAULT_TINY_SWORDS_CHESS_SETTINGS);
    return { time, mod, st, clockMs: st.players[0].remainingMs };
  };

  it('aynı pozisyon üç kez tekrarlanınca berabere biter', () => {
    const { mod, st: initial } = setup();
    let st = initial;
    // Atlar iki kez çıkıp geri döner
    const cycle: Array<[string, number, number]> = [
      ['p1', 62, 45],
      ['p2', 6, 21],
      ['p1', 45, 62],
      ['p2', 21, 6],
    ];

    for (const [pid, from, to] of [...cycle, ...cycle]) {
      expect(st.phase).toBe('PLAYING');
      const res = mod.handleAction(st, pid, { type: 'MAKE_MOVE', from, to });
      expect(res.ok, `${pid} ${from}->${to}`).toBe(true);
      if (res.ok) st = res.state;
    }

    expect(st.phase).toBe('GAME_OVER');
    expect(st.isDraw).toBe(true);
    expect(st.endReason).toBe('draw_rule');
  });

  it('süre dolunca rakip kazanır ve saat sıfırlanır (tick ve aksiyon)', () => {
    const { time, mod, st, clockMs } = setup();
    time.now += clockMs + 1;

    const ticked = mod.onTick!(st, 1000);
    const acted = mod.handleAction(st, 'p1', { type: 'MAKE_MOVE', from: 52, to: 36 });
    expect(acted.ok).toBe(true);

    for (const end of [ticked, ...(acted.ok ? [acted.state] : [])]) {
      expect(end.endReason).toBe('timeout');
      expect(end.winnerIds).toEqual(['p2']);
      expect(end.players[0].remainingMs).toBe(0);
    }
  });

  it('süre dolduğunda rakipte yalnızca şah varsa berabere sayar', () => {
    const { time, mod, st, clockMs } = setup();
    // Mavi'nin tüm taşları, Kırmızı'nın ise yalnızca şahı tahtada
    const board = st.board.map((p) => (p && p.seat === 1 && p.kind !== 'k' ? null : p));
    time.now += clockMs + 1;

    const end = mod.onTick!({ ...st, board }, 1000);
    expect(end.isDraw).toBe(true);
    expect(end.winnerIds).toEqual([]);
  });

  it('çekilme ve kalıcı ayrılmada geçen süreyi saatten düşer', () => {
    const { time, mod, st, clockMs } = setup();
    time.now += 7_000;

    const resign = mod.handleAction(st, 'p2', { type: 'RESIGN' });
    expect(resign.ok).toBe(true);
    if (resign.ok) {
      expect(resign.state.players[0].remainingMs).toBe(clockMs - 7_000);
      expect(resign.state.players[1].remainingMs).toBe(clockMs);
    }

    const left = mod.onPlayerLeave!(st, 'p2', true);
    expect(left.winnerIds).toEqual(['p1']);
    expect(left.players[0].remainingMs).toBe(clockMs - 7_000);
  });
});
