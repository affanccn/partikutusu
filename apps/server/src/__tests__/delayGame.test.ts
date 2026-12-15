import { describe, expect, it } from 'vitest';
import {
  DELAY_DURATION_MS,
  DELAY_GAME_ID,
  DELAY_QUESTIONS,
  ERROR_CODES,
  type DelayQuestion,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDelayGame } from '../games/delayGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_QUESTIONS: DelayQuestion[] = [
  { id: 'd1', question: 'Soru 1', acceptedAnswers: ['elma'] },
  { id: 'd2', question: 'Soru 2', acceptedAnswers: ['ankara', 'baskent'] },
  { id: 'd3', question: 'Soru 3', acceptedAnswers: ['5', 'beş'] },
];

describe('Rötar (delay) birim testleri', () => {
  it('soru bankasında en az 80 kolay soru bulunur', () => {
    expect(DELAY_QUESTIONS.length).toBeGreaterThanOrEqual(80);
  });

  it('ilk soru boş geçilir, bir önceki sorunun cevabı Türkçe normalizasyonla puanlanır ve 60 sn sonunda biter', () => {
    let clock = 2_000_000;
    const game = createDelayGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      questions: FIXED_QUESTIONS,
    });
    let state = game.createInitialState(makePlayers(2));

    // Gizlilik: acceptedAnswers public/private state'lerde asla görünmez
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('elma');
    expect(JSON.stringify(game.getPrivateState(state, 'p1'))).not.toContain('elma');

    // İlk soruya cevap yazılamaz
    expect(game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', text: 'elma' }).ok).toBe(false);

    // İlk soru boş geçilir -> idx=1'e ilerler (ekranda Soru 2 var ama oyuncu Soru 1'i cevaplar)
    state = (
      game.handleAction(state, 'p1', { type: 'ADVANCE_FIRST' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(game.getPrivateState(state, 'p1')?.currentQuestionIndex).toBe(1);

    // İlk sorunun cevabını Türkçe büyük/küçük farkıyla yaz -> doğru (+1)
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', text: 'ELMA!' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(game.getPrivateState(state, 'p1')?.correctCount).toBe(1);
    expect(game.getPrivateState(state, 'p1')?.lastFeedback).toBe('correct');

    // İkinci sorunun (Soru 2) cevabı yanlış -> wrongCount +1, soru yine ilerler
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', text: 'yanlış' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(game.getPrivateState(state, 'p1')?.wrongCount).toBe(1);
    expect(game.getPrivateState(state, 'p1')?.lastFeedback).toBe('wrong');

    expect(game.onTick!(state, 500)).toBe(state);
    clock += DELAY_DURATION_MS;
    state = game.onTick!(state, DELAY_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', DELAY_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
