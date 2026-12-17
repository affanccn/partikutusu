import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  PARTY_PACK_MAX_PLAYERS,
  SORT_DURATION_MS,
  SORT_GAME_ID,
  SORT_REVEAL_DURATION_MS,
  SORT_SETS,
  SORT_TOTAL_ROUNDS,
  type GamePlayerInfo,
  type SortSet,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createSortGame, scoreSortOrder } from '../games/sortGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_SETS: SortSet[] = Array.from({ length: 5 }, (_, s) => ({
  id: `fs-${s + 1}`,
  criteria: `Ölçüt ${s + 1}`,
  items: [
    { id: `i1-${s}`, label: 'Birinci', sortValue: 10, displayValue: '10' },
    { id: `i2-${s}`, label: 'İkinci', sortValue: 20, displayValue: '20' },
    { id: `i3-${s}`, label: 'Üçüncü', sortValue: 30, displayValue: '30' },
    { id: `i4-${s}`, label: 'Dördüncü', sortValue: 40, displayValue: '40' },
    { id: `i5-${s}`, label: 'Beşinci', sortValue: 50, displayValue: '50' },
  ],
}));

describe('Sırala (sort) birim testleri', () => {
  it('bankada en az 30 set bulunur ve yer + ardışık ikili + kusursuz puan hesabı doğrudur', () => {
    expect(SORT_SETS.length).toBeGreaterThanOrEqual(30);
    for (const s of SORT_SETS) {
      for (let i = 0; i < 4; i += 1) {
        expect(s.items[i]!.sortValue).toBeLessThan(s.items[i + 1]!.sortValue);
      }
    }

    const correct = ['a', 'b', 'c', 'd', 'e'];
    expect(scoreSortOrder(['a', 'b', 'c', 'd', 'e'], correct)).toEqual({
      exactMatches: 5,
      adjacentPairs: 4,
      perfectBonus: 3,
      pointsAwarded: 12,
    });
    // Yalnızca b-c ve d-e yan yana; yer tutmayan kaydırma
    expect(scoreSortOrder(['e', 'b', 'c', 'd', 'a'], correct)).toEqual({
      exactMatches: 3, // b, c, d yerlerinde
      adjacentPairs: 2, // (b,c), (c,d)
      perfectBonus: 0,
      pointsAwarded: 5,
    });
  });

  it('gizlilik, 5 tur akışı ve RoomService oyuncu sınırları çalışır', () => {
    let clock = 2_000_000;
    const game = createSortGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      sets: FIXED_SETS,
    });
    let state = game.createInitialState(makePlayers(2));

    // Gizlilik: SORTING aşamasında publicState'te displayValue / sortValue ve tahmin edilebilir ID YOK
    const pub = game.getPublicState(state);
    expect(pub.reveal).toBeNull();
    expect(JSON.stringify(pub)).not.toContain('sortValue');
    expect(JSON.stringify(pub)).not.toContain('displayValue');
    expect(pub.items.every((item) => item.id.startsWith('si-'))).toBe(true);
    expect(game.onTick!(state, 500)).toBe(state);

    const correctOrder = FIXED_SETS[0]!.items.map(
      (orig) => pub.items.find((pi) => pi.label === orig.label)!.id,
    );
    const wrongOrder = [...correctOrder].reverse();

    state = (
      game.handleAction(state, 'p1', { type: 'LOCK_ORDER', orderedIds: correctOrder }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    // p2'nin private state'inde p1 sırası görünmez
    expect(game.getPrivateState(state, 'p2')?.myOrder).toBeNull();

    state = (
      game.handleAction(state, 'p2', { type: 'LOCK_ORDER', orderedIds: wrongOrder }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(12);
    expect(state.scores.p2).toBe(1); // sadece ortadaki eleman (idx 2) yerinde

    for (let r = 1; r < SORT_TOTAL_ROUNDS; r += 1) {
      clock += SORT_REVEAL_DURATION_MS;
      state = game.onTick!(state, SORT_REVEAL_DURATION_MS);
      expect(state.phase).toBe('SORTING');
      clock += SORT_DURATION_MS;
      state = game.onTick!(state, SORT_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += SORT_REVEAL_DURATION_MS;
    state = game.onTick!(state, SORT_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', SORT_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    for (let i = 2; i <= PARTY_PACK_MAX_PLAYERS + 1; i += 1) {
      const joined = service.joinRoom(p1.roomCode, `O${i}`, `s${i}`);
      service.setReady(`s${i}`, true);
      void joined;
    }
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.TOO_MANY_PLAYERS }),
    );
    service.destroy();
  });

  it('özel tur sayısı ve sıralama süresi ayarları uygulanır', () => {
    const clock = 3_000_000;
    const game = createSortGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const state = game.createInitialState(makePlayers(2), {
      roundCount: 3,
      sortDurationSeconds: 45,
    });

    expect(game.getPublicState(state).totalRounds).toBe(3);
    expect(state.sets).toHaveLength(3);
    expect(state.phaseEndsAt).toBe(clock + 45_000);
  });
});
