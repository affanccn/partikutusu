import { describe, expect, it } from 'vitest';
import {
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY,
  advanceSoloRound,
  countValidPairs,
  createSeededRng,
  createSoloGameState,
  formatHigherLowerValue,
  getCorrectChoice,
  getTargetDifficultyThresholds,
  getValueRatio,
  isGuessCorrect,
  meetsCategorySeparation,
  selectInitialPair,
  selectNextRightItem,
  type HigherLowerCategoryMeta,
  type HigherLowerItem,
} from '@parti/shared';
import { HIGHER_LOWER_ALL_ITEMS } from '@parti/shared/higher-lower/all';
import { loadHigherLowerCategory } from '@parti/shared/higher-lower/loader';

const SAMPLE_ITEMS: HigherLowerItem[] = [
  { id: 'a', name: 'Öğe A', value: 10 },
  { id: 'b', name: 'Öğe B', value: 11 }, // ratio 1.1 -> a ile ayrım dışı
  { id: 'c', name: 'Öğe C', value: 25 },
  { id: 'd', name: 'Öğe D', value: 60 },
  { id: 'e', name: 'Öğe E', value: 150 },
  { id: 'f', name: 'Öğe F', value: 400 },
  { id: 'g', name: 'Öğe G', value: 1000 },
];

const SAMPLE_META: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'> = {
  minRatio: 1.25,
};

describe('HigherLower pure engine & data', () => {
  it('calculates value ratios and category separation accurately', () => {
    expect(getValueRatio(10, 25)).toBeCloseTo(2.5);
    expect(getValueRatio(25, 10)).toBeCloseTo(2.5);
    expect(meetsCategorySeparation(10, 10, SAMPLE_META)).toBe(false);
    expect(meetsCategorySeparation(10, 11, SAMPLE_META)).toBe(false);
    expect(meetsCategorySeparation(10, 13, SAMPLE_META)).toBe(true);
    expect(meetsCategorySeparation(2000, 2002, { minRatio: 1, minDiff: 4 })).toBe(false);
    expect(meetsCategorySeparation(2000, 2005, { minRatio: 1, minDiff: 4 })).toBe(true);
  });

  it('never picks equal values or violates minRatio across 200 rounds', () => {
    const rng = createSeededRng(42);
    let state = createSoloGameState('sample', SAMPLE_ITEMS, SAMPLE_META, 'three-lives', rng);
    expect(state).not.toBeNull();
    if (!state) return;

    for (let round = 0; round < 200; round += 1) {
      expect(state.leftItem.id).not.toBe(state.rightItem.id);
      expect(state.leftItem.value).not.toBe(state.rightItem.value);
      expect(
        meetsCategorySeparation(state.leftItem.value, state.rightItem.value, SAMPLE_META),
      ).toBe(true);
      const correct = getCorrectChoice(state.leftItem.value, state.rightItem.value);
      expect(isGuessCorrect(state.leftItem.value, state.rightItem.value, correct)).toBe(true);
      state = advanceSoloRound(state, correct, SAMPLE_ITEMS, SAMPLE_META, rng);
      expect(state.isGameOver).toBe(false);
    }
    expect(state.streak).toBe(200);
  });

  it('produces deterministic pairs with the same seed', () => {
    const first = selectInitialPair(SAMPLE_ITEMS, SAMPLE_META, createSeededRng(999));
    const second = selectInitialPair(SAMPLE_ITEMS, SAMPLE_META, createSeededRng(999));
    expect(first).toEqual(second);
  });

  it('tightens difficulty thresholds as streak rises', () => {
    const early = getTargetDifficultyThresholds(0, { minRatio: 1.25 });
    const mid = getTargetDifficultyThresholds(5, { minRatio: 1.25 });
    const late = getTargetDifficultyThresholds(15, { minRatio: 1.25 });
    expect(early.targetRatio).toBeGreaterThan(mid.targetRatio);
    expect(mid.targetRatio).toBeGreaterThanOrEqual(late.targetRatio);
    expect(late.targetRatio).toBeCloseTo(1.25);
  });

  it('avoids immediate repeats until pool exhausts and recycles cleanly', () => {
    const rng = createSeededRng(7);
    const items: HigherLowerItem[] = [
      { id: 'i1', name: '1', value: 10 },
      { id: 'i2', name: '2', value: 30 },
      { id: 'i3', name: '3', value: 90 },
      { id: 'i4', name: '4', value: 270 },
    ];
    let left = items[0]!;
    let used = [left.id];
    let recent = [left.id];
    const seen = new Set<string>([left.id]);

    for (let step = 0; step < 3; step += 1) {
      const next = selectNextRightItem(items, left, SAMPLE_META, used, recent, step, rng);
      expect(next).not.toBeNull();
      if (!next) return;
      expect(seen.has(next.item.id)).toBe(false);
      seen.add(next.item.id);
      left = next.item;
      used = next.usedIds;
      recent = next.recentIds;
    }
    expect(seen.size).toBe(4);

    // 4. adımda havuz tükenince güvenli şekilde geri dönüşüm yapılır
    const recycled = selectNextRightItem(items, left, SAMPLE_META, used, recent, 4, rng);
    expect(recycled).not.toBeNull();
    expect(recycled?.item.id).not.toBe(left.id);
  });

  it('handles empty, single-item, or all-equal categories gracefully', () => {
    expect(selectInitialPair([], SAMPLE_META)).toBeNull();
    expect(selectInitialPair([SAMPLE_ITEMS[0]!], SAMPLE_META)).toBeNull();
    expect(
      selectInitialPair(
        [
          { id: 'x', name: 'X', value: 50 },
          { id: 'y', name: 'Y', value: 50 },
        ],
        SAMPLE_META,
      ),
    ).toBeNull();
  });

  it('ends classic solo game on first wrong guess and keeps 3-lives game alive until 0 lives', () => {
    const rng = createSeededRng(123);
    const classic = createSoloGameState('sample', SAMPLE_ITEMS, SAMPLE_META, 'classic', rng)!;
    const wrongClassic =
      getCorrectChoice(classic.leftItem.value, classic.rightItem.value) === 'higher'
        ? 'lower'
        : 'higher';
    const afterClassicWrong = advanceSoloRound(
      classic,
      wrongClassic,
      SAMPLE_ITEMS,
      SAMPLE_META,
      rng,
    );
    expect(afterClassicWrong.isGameOver).toBe(true);
    expect(afterClassicWrong.lives).toBe(0);

    let threeLives = createSoloGameState('sample', SAMPLE_ITEMS, SAMPLE_META, 'three-lives', rng)!;
    expect(threeLives.lives).toBe(3);
    for (let miss = 1; miss <= 2; miss += 1) {
      const wrong =
        getCorrectChoice(threeLives.leftItem.value, threeLives.rightItem.value) === 'higher'
          ? 'lower'
          : 'higher';
      threeLives = advanceSoloRound(threeLives, wrong, SAMPLE_ITEMS, SAMPLE_META, rng);
      expect(threeLives.lives).toBe(3 - miss);
      expect(threeLives.isGameOver).toBe(false);
    }
    const finalWrong =
      getCorrectChoice(threeLives.leftItem.value, threeLives.rightItem.value) === 'higher'
        ? 'lower'
        : 'higher';
    threeLives = advanceSoloRound(threeLives, finalWrong, SAMPLE_ITEMS, SAMPLE_META, rng);
    expect(threeLives.lives).toBe(0);
    expect(threeLives.isGameOver).toBe(true);
  });

  it('formats Turkish values properly across all format styles', () => {
    expect(formatHigherLowerValue(1_440_000_000, { formatStyle: 'compact', unit: 'kişi' })).toBe(
      '1,44 milyar kişi',
    );
    expect(formatHigherLowerValue(85_700_000, { formatStyle: 'compact', unit: 'kişi' })).toBe(
      '85,7 milyon kişi',
    );
    expect(formatHigherLowerValue(8_849, { formatStyle: 'integer', unit: 'm' })).toBe('8.849 m');
    expect(formatHigherLowerValue(1994, { formatStyle: 'year', unit: '' })).toBe('1994');
    expect(formatHigherLowerValue(9.3, { formatStyle: 'imdb', unit: '' })).toBe('9,3 / 10');
    expect(formatHigherLowerValue(354, { formatStyle: 'duration-sec', unit: '' })).toBe(
      '5 dk 54 sn',
    );
    expect(formatHigherLowerValue(2_923, { formatStyle: 'currency-millions-usd', unit: '' })).toBe(
      '$2,92 milyar',
    );
    expect(formatHigherLowerValue(85_000, { formatStyle: 'currency-usd', unit: '' })).toBe(
      '$85.000',
    );
  });

  it('validates all 44 categories and supports dynamic per-category loading', async () => {
    expect(HIGHER_LOWER_CATEGORIES_META.length).toBeGreaterThanOrEqual(40);
    for (const meta of HIGHER_LOWER_CATEGORIES_META) {
      const items = HIGHER_LOWER_ALL_ITEMS[meta.id];
      expect(items, `Eksik kategori: ${meta.id}`).toBeDefined();
      expect(items!.length).toBe(meta.itemCount);
      expect(items!.length).toBeGreaterThanOrEqual(HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY);
      expect(countValidPairs(items!, meta)).toBeGreaterThanOrEqual(50);
    }

    const loaded = await loadHigherLowerCategory('turkiye-il-nufusu');
    expect(loaded).not.toBeNull();
    expect(loaded?.meta.id).toBe('turkiye-il-nufusu');
    expect(loaded?.items.length).toBeGreaterThanOrEqual(35);

    const missing = await loadHigherLowerCategory('olmayan-kategori');
    expect(missing).toBeNull();
  });
});
