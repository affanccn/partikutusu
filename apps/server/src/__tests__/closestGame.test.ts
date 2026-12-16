import { describe, expect, it } from 'vitest';
import {
  CLOSEST_GAME_ID,
  CLOSEST_GUESS_DURATION_MS,
  CLOSEST_QUESTIONS,
  CLOSEST_REVEAL_DURATION_MS,
  CLOSEST_TOTAL_ROUNDS,
  ERROR_CODES,
  type ClosestQuestion,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createClosestGame } from '../games/closestGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_QUESTIONS: ClosestQuestion[] = Array.from({ length: 6 }, (_, i) => ({
  id: `fq-${i + 1}`,
  question: `Soru ${i + 1}`,
  answer: 7373,
  unit: 'birim',
}));

describe('Kıl Payı (closest) birim testleri', () => {
  it('soru bankasında en az 40 soru bulunur', () => {
    expect(CLOSEST_QUESTIONS.length).toBeGreaterThanOrEqual(40);
  });

  it('tahmin, sayı doğrusu sıralaması, kendi tahminine oy verme ve +3/+2 puanlama çalışır', () => {
    let clock = 2_000_000;
    const game = createClosestGame({
      nextInt: (min) => min,
      now: () => clock,
      questions: FIXED_QUESTIONS,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    // GUESSING: p1=7370 (en yakın), p2=7500, p3=7200
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', value: 7370 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Gizlilik: gerçek cevap public/private state'lerde YOK
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('correctAnswer');
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('7373');
    expect(game.getPrivateState(state, 'p2')?.myGuess).toBeNull();

    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', value: 7500 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_GUESS', value: 7200 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('VOTING');
    const pubVote = game.getPublicState(state);
    expect(pubVote.slots.map((s) => s.value)).toEqual([7200, 7370, 7500]);
    expect(JSON.stringify(pubVote)).not.toContain('ownerIds');
    expect(JSON.stringify(pubVote)).not.toContain('7373');

    const slotClosest = pubVote.slots.find((s) => s.value === 7370)!;
    const slotFar = pubVote.slots.find((s) => s.value === 7500)!;

    // p1 kendi tahminine oy verir (+3 sahip + +2 oy = 5), p2 de 7370'e oy verir (+2), p3 7500'e (0)
    state = (
      game.handleAction(state, 'p1', { type: 'VOTE_SLOT', slotId: slotClosest.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'VOTE_SLOT', slotId: slotClosest.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'VOTE_SLOT', slotId: slotFar.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.reveal?.correctAnswer).toBe(7373);
    expect(state.scores.p1).toBe(5);
    expect(state.scores.p2).toBe(2);
    expect(state.scores.p3).toBe(0);

    // Kalan turları süre dolumu ile GAME_OVER'a taşı
    for (let r = 1; r < CLOSEST_TOTAL_ROUNDS; r += 1) {
      clock += CLOSEST_REVEAL_DURATION_MS;
      state = game.onTick!(state, CLOSEST_REVEAL_DURATION_MS);
      expect(state.phase).toBe('GUESSING');
      clock += CLOSEST_GUESS_DURATION_MS;
      state = game.onTick!(state, CLOSEST_GUESS_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += CLOSEST_REVEAL_DURATION_MS;
    state = game.onTick!(state, CLOSEST_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('aynı sayı tahminleri birleşir ve RoomService yetersiz oyuncu kontrolü çalışır', () => {
    const game = createClosestGame({ questions: FIXED_QUESTIONS });
    let state = game.createInitialState(makePlayers(2));
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', value: 100 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', value: 100 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.slots).toHaveLength(1);
    const slotId = state.slots[0]!.id;
    state = (
      game.handleAction(state, 'p1', { type: 'VOTE_SLOT', slotId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'VOTE_SLOT', slotId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.scores.p1).toBe(5);
    expect(state.scores.p2).toBe(5);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', CLOSEST_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });

  it('özel tur ve süre ayarları uygulanır', () => {
    const clock = 3_000_000;
    const game = createClosestGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const state = game.createInitialState(makePlayers(2), {
      roundCount: 4,
      guessDurationSeconds: 25,
      voteDurationSeconds: 20,
    });

    expect(game.getPublicState(state).totalRounds).toBe(4);
    expect(state.phaseEndsAt).toBe(clock + 25_000);
  });
});
