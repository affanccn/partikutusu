import { describe, expect, it } from 'vitest';
import {
  EMOJI_GUESS_DURATION_MS,
  EMOJI_GUESS_GAME_ID,
  EMOJI_GUESS_HINT_DELAY_MS,
  EMOJI_GUESS_REVEAL_DURATION_MS,
  EMOJI_GUESS_TOTAL_ROUNDS,
  EMOJI_PUZZLES,
  EMOJI_PUZZLE_CATEGORIES,
  ERROR_CODES,
  buildEmojiPattern,
  type EmojiPuzzle,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createEmojiGuessGame } from '../games/emojiGuessGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_PUZZLES: EmojiPuzzle[] = Array.from({ length: 8 }, (_, i) => ({
  id: `epf-${i + 1}`,
  emojis: '🦁👑🌅',
  category: 'Film',
  answer: 'Aslan Kral',
}));

describe('Emojice (emoji-guess) birim testleri', () => {
  it('bulmaca bankasında en az 80 bulmaca ve 8 kategori bulunur, kalıp oluşturucu çalışır', () => {
    expect(EMOJI_PUZZLES.length).toBeGreaterThanOrEqual(80);
    expect(EMOJI_PUZZLE_CATEGORIES).toHaveLength(8);
    for (const cat of EMOJI_PUZZLE_CATEGORIES) {
      expect(EMOJI_PUZZLES.filter((p) => p.category === cat).length).toBeGreaterThanOrEqual(10);
    }
    expect(buildEmojiPattern('Aslan Kral', false)).toBe('_ _ _ _ _ / _ _ _ _');
    expect(buildEmojiPattern('Aslan Kral', true)).toBe('A _ _ _ _ / K _ _ _');
  });

  it('15. sn ipucu açılışı, 5-4-3-2 puanlama ve gizlilik çalışır', () => {
    let clock = 2_000_000;
    const game = createEmojiGuessGame({
      nextInt: (min) => min,
      now: () => clock,
      puzzles: FIXED_PUZZLES,
    });
    let state = game.createInitialState(makePlayers(3));

    const pub0 = game.getPublicState(state);
    expect(pub0.hintRevealed).toBe(false);
    expect(pub0.pattern).toBe('_ _ _ _ _ / _ _ _ _');
    expect(JSON.stringify(pub0)).not.toContain('Aslan Kral');

    // 10. sn -> aynı referans döner
    clock += 10_000;
    expect(game.onTick!(state, 10_000)).toBe(state);

    // 15. sn -> ilk harfler açılır
    clock += EMOJI_GUESS_HINT_DELAY_MS - 10_000;
    state = game.onTick!(state, EMOJI_GUESS_HINT_DELAY_MS - 10_000);
    expect(state.hintRevealed).toBe(true);
    expect(game.getPublicState(state).pattern).toBe('A _ _ _ _ / K _ _ _');

    // 3 oyuncu çözer -> 5, 4, 3 puan
    for (const pid of ['p1', 'p2', 'p3']) {
      state = (
        game.handleAction(state, pid, { type: 'SUBMIT_GUESS', text: 'aslan kral' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(5);
    expect(state.scores.p2).toBe(4);
    expect(state.scores.p3).toBe(3);

    for (let r = 1; r < EMOJI_GUESS_TOTAL_ROUNDS; r += 1) {
      clock += EMOJI_GUESS_REVEAL_DURATION_MS;
      state = game.onTick!(state, EMOJI_GUESS_REVEAL_DURATION_MS);
      expect(state.phase).toBe('GUESSING');
      clock += EMOJI_GUESS_DURATION_MS;
      state = game.onTick!(state, EMOJI_GUESS_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += EMOJI_GUESS_REVEAL_DURATION_MS;
    state = game.onTick!(state, EMOJI_GUESS_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', EMOJI_GUESS_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });

  it('kategori filtresi ve özel tur/süre ayarı çalışır', () => {
    const clock = 4_000_000;
    const game = createEmojiGuessGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const state = game.createInitialState(makePlayers(2), {
      category: 'Yemek & Tatlı',
      roundCount: 6,
      guessDurationSeconds: 30,
    });

    expect(game.getPublicState(state).totalRounds).toBe(6);
    expect(state.puzzles.every((p) => p.category === 'Yemek & Tatlı')).toBe(true);
    expect(state.phaseEndsAt).toBe(clock + 30_000);
  });
});
