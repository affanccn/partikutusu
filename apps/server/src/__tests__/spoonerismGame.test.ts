import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPOONERISM_SETTINGS,
  ERROR_CODES,
  SPOONERISM_GAME_ID,
  SPOONERISM_ITEMS,
  SPOONERISM_REVEAL_DURATION_MS,
  SPOONERISM_SOLVE_DURATION_MS,
  SPOONERISM_TOTAL_ROUNDS,
  type GamePlayerInfo,
  type SpoonerismItem,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createSpoonerismGame } from '../games/spoonerismGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_ITEMS: SpoonerismItem[] = Array.from({ length: 8 }, (_, i) => ({
  id: `fs-${i + 1}`,
  scrambled: `Tarşaf Çakımı ${i + 1}`,
  answer: `Çarşaf Takımı ${i + 1}`,
  difficulty: 'medium',
}));

describe('Doğrusu Neydi (spoonerism) birim testleri', () => {
  it('bankada en az 70 ifade (kolay+orta+zor) bulunur', () => {
    expect(SPOONERISM_ITEMS.length).toBeGreaterThanOrEqual(70);
    expect(SPOONERISM_ITEMS.filter((i) => i.difficulty === 'easy').length).toBeGreaterThanOrEqual(
      20,
    );
    expect(SPOONERISM_ITEMS.filter((i) => i.difficulty === 'medium').length).toBeGreaterThanOrEqual(
      25,
    );
    expect(SPOONERISM_ITEMS.filter((i) => i.difficulty === 'hard').length).toBeGreaterThanOrEqual(
      25,
    );
  });

  it('geliş sırasıyla 5-4-3-2 puanlama, zorluk ayarı ve gizlilik çalışır', () => {
    let clock = 2_000_000;
    const game = createSpoonerismGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      items: FIXED_ITEMS,
    });
    let state = game.createInitialState(makePlayers(4), {
      ...DEFAULT_SPOONERISM_SETTINGS,
      difficulty: 'medium',
    });

    // Gizlilik: SOLVING aşamasında answer sızmaz
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('Çarşaf Takımı');
    expect(state.settings.difficulty).toBe('medium');

    // Yanlış tahmin puan vermez, deneme sayısını artırır
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', text: 'Yanlış Deneme' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(game.getPrivateState(state, 'p1')?.wrongAttempts).toBe(1);
    expect(game.getPrivateState(state, 'p1')?.hasSolved).toBe(false);

    // 4 oyuncu sırayla çözer -> 5, 4, 3, 2 puan ve REVEAL
    for (const pid of ['p1', 'p2', 'p3', 'p4']) {
      state = (
        game.handleAction(state, pid, { type: 'SUBMIT_GUESS', text: 'carsaf takimi 1' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(5);
    expect(state.scores.p2).toBe(4);
    expect(state.scores.p3).toBe(3);
    expect(state.scores.p4).toBe(2);

    for (let r = 1; r < SPOONERISM_TOTAL_ROUNDS; r += 1) {
      clock += SPOONERISM_REVEAL_DURATION_MS;
      state = game.onTick!(state, SPOONERISM_REVEAL_DURATION_MS);
      expect(state.phase).toBe('SOLVING');
      clock += SPOONERISM_SOLVE_DURATION_MS;
      state = game.onTick!(state, SPOONERISM_SOLVE_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += SPOONERISM_REVEAL_DURATION_MS;
    state = game.onTick!(state, SPOONERISM_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', SPOONERISM_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });

  it('zor seviye, özel tur/süre ayarı ve süre yarısında ipucu açılışı çalışır', () => {
    let clock = 5_000_000;
    const game = createSpoonerismGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    let state = game.createInitialState(makePlayers(2), {
      difficulty: 'hard',
      roundCount: 6,
      solveDurationSeconds: 50,
    });

    expect(game.getPublicState(state).totalRounds).toBe(6);
    expect(state.items.every((item) => item.difficulty === 'hard')).toBe(true);
    expect(game.getPublicState(state).hintRevealed).toBe(false);
    expect(game.getPublicState(state).hintPattern).toBeNull();

    // Süre yarısı (25 sn) geçince baş harf ipucu açılır
    clock += 25_000;
    state = game.onTick!(state, 25_000);
    const pubWithHint = game.getPublicState(state);
    expect(pubWithHint.hintRevealed).toBe(true);
    expect(pubWithHint.hintPattern).toBeTruthy();
  });
});
