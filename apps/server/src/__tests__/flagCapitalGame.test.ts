import { describe, expect, it } from 'vitest';
import {
  FLAG_CAPITAL_COUNTRIES,
  calculateFlagCapitalScore,
  generateFlagCapitalQuestion,
} from '@parti/shared/flag-capital';
import { createFlagCapitalGame } from '../games/flagCapitalGame';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Bayrak ve Başkent (flag-capital) motor ve çok oyunculu testleri', () => {
  it('binlerce rastgele soru üretiminde kilitlenme/bozuk şık olmaz ve başkent sorularında null başkent gelmez', () => {
    const rng = createSeededRng(42);
    const types = [
      'mixed',
      'flag-to-country',
      'country-to-capital',
      'capital-to-country',
      'flag-to-capital',
    ] as const;
    const diffs = ['easy', 'medium', 'hard'] as const;
    const regions = ['dunya', 'avrupa', 'asya', 'afrika', 'amerika', 'okyanusya'] as const;

    for (let i = 0; i < 600; i += 1) {
      const q = generateFlagCapitalQuestion(FLAG_CAPITAL_COUNTRIES, {
        questionType: types[i % types.length]!,
        difficulty: diffs[i % diffs.length]!,
        region: regions[i % regions.length]!,
        rng,
      });

      expect(q.options.length).toBe(4);
      expect(new Set(q.options.map((o) => o.label)).size).toBe(4);
      expect(q.options.some((o) => o.id === q.correctOptionId)).toBe(true);
      if (q.questionType !== 'flag-to-country') {
        expect(q.capitalName).not.toBeNull();
      }
    }
  });

  it('hız bonusu hesaplaması: doğru cevap 10..15, yanlış 0 puan', () => {
    expect(calculateFlagCapitalScore(false, 10_000, 15_000)).toBe(0);
    expect(calculateFlagCapitalScore(true, 15_000, 15_000)).toBe(15);
    expect(calculateFlagCapitalScore(true, 0, 15_000)).toBe(10);
    expect(calculateFlagCapitalScore(true, 7_500, 15_000)).toBe(13);
  });

  it('çok oyunculu oyun: QUESTION fazında doğru cevap sızmaz, hız bonusu ve sıralama doğru hesaplanır', () => {
    let now = 100_000;
    const game = createFlagCapitalGame({ rng: createSeededRng(7), now: () => now });
    const players = [
      { id: 'p1', nickname: 'Ali' },
      { id: 'p2', nickname: 'Veli' },
      { id: 'p3', nickname: 'Ece' },
    ];

    let state = game.createInitialState(players, {
      questionType: 'flag-to-country',
      difficulty: 'hard',
      region: 'avrupa',
      roundCount: 10,
      turnDurationSeconds: 15,
    });

    // QUESTION fazında public & private state doğru cevabı SIZDIRMAMALI
    const pubBefore = game.getPublicState(state);
    expect(pubBefore.phase).toBe('QUESTION');
    expect(pubBefore.reveal).toBeNull();
    expect(JSON.stringify(pubBefore)).not.toContain(
      state.currentQuestion.correctOptionId + ',"isCorrect"',
    );
    const priv1 = game.getPrivateState(state, 'p1');
    expect(priv1).toEqual({ hasSubmitted: false, myOptionId: null });

    const correctId = state.currentQuestion.correctOptionId;
    const wrongId = state.currentQuestion.options.find((o) => o.id !== correctId)!.id;

    // p1 1 saniyede doğru, p2 10 saniyede doğru, p3 yanlış
    now += 1_000;
    const r1 = game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', optionId: correctId });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    now += 9_000;
    const r2 = game.handleAction(state, 'p2', { type: 'SUBMIT_ANSWER', optionId: correctId });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;

    now += 1_000;
    const r3 = game.handleAction(state, 'p3', { type: 'SUBMIT_ANSWER', optionId: wrongId });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    state = r3.state;

    // Herkes cevapladı -> REVEAL fazına geçilmeli
    const pubReveal = game.getPublicState(state);
    expect(pubReveal.phase).toBe('REVEAL');
    expect(pubReveal.reveal?.correctOptionId).toBe(correctId);

    const p1Score = pubReveal.players.find((p) => p.id === 'p1')!.score;
    const p2Score = pubReveal.players.find((p) => p.id === 'p2')!.score;
    const p3Score = pubReveal.players.find((p) => p.id === 'p3')!.score;
    expect(p1Score).toBeGreaterThan(p2Score);
    expect(p2Score).toBeGreaterThanOrEqual(10);
    expect(p3Score).toBe(0);

    // Kalan 9 turu zaman aşımıyla tamamla -> GAME_OVER
    for (let round = 1; round < 10; round += 1) {
      now += 5_000;
      state = game.onTick!(state, 5_000);
      expect(state.phase).toBe('QUESTION');
      now += 16_000;
      state = game.onTick!(state, 16_000);
      expect(state.phase).toBe('REVEAL');
    }
    now += 5_000;
    state = game.onTick!(state, 5_000);
    expect(game.isFinished(state)).toBe(true);

    const standings = game.getFinalStandings(state);
    expect(standings[0]?.playerId).toBe('p1');
    expect(standings[0]?.rank).toBe(1);
    expect(standings[1]?.playerId).toBe('p2');
    expect(standings[2]?.playerId).toBe('p3');
  });
});
