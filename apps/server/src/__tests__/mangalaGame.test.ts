import { describe, expect, it } from 'vitest';
import {
  MANGALA_TOTAL_STONES,
  applyMangalaMove,
  createInitialMangalaBoard,
  getLegalMangalaPits,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createMangalaGame } from '../games/mangalaGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Türk Mangalası — Saf Motor, Bilinen Konumlar ve Simülasyon Testleri', () => {
  it('çoklu taş hamlesi ilk taşı kendi kuyusuna bırakır ve hazineye düşerse ekstra tur verir', () => {
    const board = createInitialMangalaBoard();
    // 0. oyuncu kuyu 3 (4 taş): 3 -> 4 -> 5 -> 6 (hazine!) -> ekstra tur!
    const res = applyMangalaMove(board, 0, 3);
    expect(res.steps).toEqual([3, 4, 5, 6]);
    expect(res.board[3]).toBe(1);
    expect(res.board[4]).toBe(5);
    expect(res.board[5]).toBe(5);
    expect(res.board[6]).toBe(1);
    expect(res.extraTurn).toBe(true);
    expect(res.nextSeat).toBe(0);
    expect(res.board.reduce((a, b) => a + b, 0)).toBe(MANGALA_TOTAL_STONES);
  });

  it('tek taş hamlesi taşı bir sonraki kuyuya aktarır (kendi kuyusunda bırakmaz)', () => {
    const board = [0, 0, 1, 0, 0, 2, 20, 4, 4, 4, 4, 4, 5, 0];
    const res = applyMangalaMove(board, 0, 2);
    expect(res.steps).toEqual([3]);
    expect(res.board[2]).toBe(0);
    expect(res.board[3]).toBe(0); // Karşı kuyu (index 9 = 4 taş) dolu -> karşı alma!
    expect(res.captureKind).toBe('opposite');
    expect(res.capturedCount).toBe(5);
    expect(res.board[9]).toBe(0);
    expect(res.board[6]).toBe(25);
    expect(res.board.reduce((a, b) => a + b, 0)).toBe(MANGALA_TOTAL_STONES);
  });

  it('rakip kuyuya düşüp çift sayı yapınca tüm rakip kuyuyu alır', () => {
    // Seat 0 kuyu 5'te 3 taş -> 5, 6 (hazine), 7 (rakip kuyu: 3 -> 4 çift!)
    const board = [1, 1, 1, 1, 1, 3, 10, 3, 5, 5, 5, 5, 7, 0];
    const res = applyMangalaMove(board, 0, 5);
    expect(res.steps).toEqual([5, 6, 7]);
    expect(res.captureKind).toBe('even');
    expect(res.capturedCount).toBe(4);
    expect(res.board[7]).toBe(0);
    expect(res.board[6]).toBe(15); // 10 + 1 (geçerken) + 4 (çift alma)
    expect(res.board.reduce((a, b) => a + b, 0)).toBe(MANGALA_TOTAL_STONES);
  });

  it('bir tarafın tüm kuyuları boşalınca oyun biter ve rakibin kalan taşları ilk boşaltan oyuncunun hazinesine gider', () => {
    // Seat 0 sadece kuyu 5'te 1 taş -> hazine 6'ya gider -> seat 0 tarafı tamamen boşalır -> rakip kuyulardaki 12 taşı da seat 0 alır
    const board = [0, 0, 0, 0, 0, 1, 20, 2, 2, 2, 2, 2, 2, 15];
    const res = applyMangalaMove(board, 0, 5);
    expect(res.isGameOver).toBe(true);
    expect(res.board[6]).toBe(33); // 20 + 1 + 12 (seat 1 tarafında kalan taşlar)
    expect(res.board[13]).toBe(15);
    expect(res.board.reduce((a, b) => a + b, 0)).toBe(MANGALA_TOTAL_STONES);
  });

  it('2.000 rastgele Mangala oyunu simülasyonu: 0 kilitlenme ve her adımda 48 taş korunumu', () => {
    const rng = createSeededRng(2026);
    for (let sim = 0; sim < 2_000; sim += 1) {
      let board = createInitialMangalaBoard();
      let seat: 0 | 1 = 0;
      let over = false;
      let moves = 0;

      while (!over && moves < 500) {
        moves += 1;
        const legal = getLegalMangalaPits(board, seat);
        expect(legal.length).toBeGreaterThan(0);
        const pit = legal[Math.floor(rng() * legal.length)]!;
        const res = applyMangalaMove(board, seat, pit);
        board = res.board;
        seat = res.nextSeat;
        over = res.isGameOver;
        expect(board.reduce((a, b) => a + b, 0)).toBe(MANGALA_TOTAL_STONES);
      }

      expect(over).toBe(true);
      expect(board[6]! + board[13]!).toBe(MANGALA_TOTAL_STONES);
    }
  }, 25_000);

  it('RoomService: 3 kişilik odada tek oyun modunda 2 oyuncu seçimi, 3. oyuncu seyirci ve turnuva eşleşme programı', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(
      registry,
      loadConfig({ reconnectGraceMs: 5_000, emptyRoomTtlMs: 30_000 }),
    );

    const c = service.createRoom('Ada', 's1');
    const j2 = service.joinRoom(c.roomCode, 'Bora', 's2');
    const j3 = service.joinRoom(c.roomCode, 'Cem', 's3');
    service.setReady('s1', true);
    service.setReady('s2', true);
    service.setReady('s3', true);

    service.selectGame('s1', 'mangala');
    // Host s1 ve s3'ü maç oyuncusu seçer -> s2 seyirci olur
    service.startGame('s1', undefined, [c.playerId, j3.playerId]);

    expect(() => service.handleGameAction('s2', { type: 'SOW', pitIndex: 0 })).toThrowError(
      /izleyici/i,
    );
    // s1 geçerli hamle yapabilir
    expect(() => service.handleGameAction('s1', { type: 'SOW', pitIndex: 0 })).not.toThrow();

    // Lobiye dön ve 3 kişilik turnuvada mangala eşleşme programını (3 alt maç) doğrula
    service.returnToLobby('s1');
    service.setReady('s1', true);
    service.setReady('s2', true);
    service.setReady('s3', true);
    service.startTournament('s1', ['mangala', 'pisti', 'secret-counter']);
    service.continueTournament('s1');
    const pub = service.getPublicRoomState(c.roomCode)!;
    expect(pub.tournament?.activeSubMatch?.totalMatches).toBe(3);

    expect(j2.playerId).toBeTruthy();
    service.destroy();
  });

  it('MangalaGame modülü zaman aşımında otomatik geçerli hamle yapar ve sıralama üretir', () => {
    let now = 10_000;
    const game = createMangalaGame({ rng: createSeededRng(7), now: () => now });
    let state = game.createInitialState([
      { id: 'p1', nickname: 'Ali' },
      { id: 'p2', nickname: 'Veli' },
    ]);
    now += 31_000;
    state = game.onTick!(state, 31_000);
    expect(state.moveSeq).toBe(1);
    const standings = game.getFinalStandings(state);
    expect(standings.length).toBe(2);
  });
});
