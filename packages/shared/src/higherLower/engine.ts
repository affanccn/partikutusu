import type { HigherLowerCategoryMeta, HigherLowerChoice, HigherLowerItem } from './types';

export interface HigherLowerDifficultyStep {
  readonly minStreak: number;
  readonly ratioMultiplier: number;
  readonly floorRatio: number;
  readonly diffMultiplier: number;
}

export const DEFAULT_DIFFICULTY_CURVE: readonly HigherLowerDifficultyStep[] = [
  { minStreak: 0, ratioMultiplier: 2.2, floorRatio: 3.0, diffMultiplier: 3.0 },
  { minStreak: 3, ratioMultiplier: 1.5, floorRatio: 2.0, diffMultiplier: 2.0 },
  { minStreak: 7, ratioMultiplier: 1.2, floorRatio: 1.5, diffMultiplier: 1.4 },
  { minStreak: 12, ratioMultiplier: 1.0, floorRatio: 1.0, diffMultiplier: 1.0 },
];

export interface PairSelectionConfig {
  readonly difficultyCurve?: readonly HigherLowerDifficultyStep[];
  readonly recentWindowSize?: number;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getValueRatio(a: number, b: number): number {
  if (a <= 0 || b <= 0) {
    return 1;
  }
  return Math.max(a, b) / Math.min(a, b);
}

export function meetsCategorySeparation(
  a: number,
  b: number,
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
): boolean {
  if (a === b) {
    return false;
  }
  const ratio = getValueRatio(a, b);
  if (meta.minRatio > 1 && ratio < meta.minRatio) {
    return false;
  }
  if (meta.minDiff !== undefined && meta.minDiff > 0 && Math.abs(a - b) < meta.minDiff) {
    return false;
  }
  return true;
}

export function getTargetDifficultyThresholds(
  streakOrRound: number,
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
  curve: readonly HigherLowerDifficultyStep[] = DEFAULT_DIFFICULTY_CURVE,
): { targetRatio: number; targetDiff: number } {
  let active = curve[0]!;
  for (const step of curve) {
    if (streakOrRound >= step.minStreak) {
      active = step;
    }
  }
  const targetRatio =
    meta.minRatio > 1
      ? Math.max(meta.minRatio, Math.min(active.floorRatio, meta.minRatio * active.ratioMultiplier))
      : 1;
  const targetDiff =
    meta.minDiff !== undefined && meta.minDiff > 0 ? meta.minDiff * active.diffMultiplier : 0;
  return { targetRatio, targetDiff };
}

export function getCorrectChoice(leftValue: number, rightValue: number): HigherLowerChoice {
  return rightValue > leftValue ? 'higher' : 'lower';
}

export function isGuessCorrect(
  leftValue: number,
  rightValue: number,
  choice: HigherLowerChoice,
): boolean {
  if (leftValue === rightValue) {
    return false;
  }
  return getCorrectChoice(leftValue, rightValue) === choice;
}

export interface NextItemResult {
  readonly item: HigherLowerItem;
  readonly usedIds: string[];
  readonly recentIds: string[];
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx]!;
}

/**
 * Verilen sol öğeye uygun, eşit olmayan, kategori toleransına (`minRatio` / `minDiff`)
 * uyan ve zorluk eğrisini takip eden bir sonraki sağ öğeyi seçer.
 * Öğeler tükendiğinde en eski kullanılanlardan güvenli biçimde döngüye girer.
 */
export function selectNextRightItem(
  items: readonly HigherLowerItem[],
  leftItem: HigherLowerItem,
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
  usedIds: readonly string[],
  recentIds: readonly string[],
  streakOrRound: number,
  rng: () => number = Math.random,
  config: PairSelectionConfig = {},
): NextItemResult | null {
  if (items.length < 2) {
    return null;
  }

  const recentWindowSize =
    config.recentWindowSize ?? Math.min(8, Math.max(2, Math.floor(items.length / 4)));
  const curve = config.difficultyCurve ?? DEFAULT_DIFFICULTY_CURVE;
  const { targetRatio, targetDiff } = getTargetDifficultyThresholds(streakOrRound, meta, curve);

  const usedSet = new Set(usedIds);
  const recentSet = new Set(recentIds);
  usedSet.add(leftItem.id);
  recentSet.add(leftItem.id);

  const isHardValid = (candidate: HigherLowerItem): boolean =>
    candidate.id !== leftItem.id && meetsCategorySeparation(leftItem.value, candidate.value, meta);

  const isDifficultyValid = (candidate: HigherLowerItem): boolean => {
    if (!isHardValid(candidate)) {
      return false;
    }
    if (targetRatio > 1 && getValueRatio(leftItem.value, candidate.value) < targetRatio) {
      return false;
    }
    if (targetDiff > 0 && Math.abs(leftItem.value - candidate.value) < targetDiff) {
      return false;
    }
    return true;
  };

  // Öncelik sırası:
  // 1) Hiç kullanılmamış + zorluk eşiğine uyan
  // 2) Hiç kullanılmamış + kategori temel eşiğine uyan
  // 3) Son N karşılaştırmada olmayan (yeniden kullanım) + zorluk eşiğine uyan
  // 4) Son N karşılaştırmada olmayan + kategori temel eşiğine uyan
  // 5) Herhangi bir geçerli ayrışmış öğe
  const pools: HigherLowerItem[][] = [
    items.filter((c) => !usedSet.has(c.id) && isDifficultyValid(c)),
    items.filter((c) => !usedSet.has(c.id) && isHardValid(c)),
    items.filter((c) => !recentSet.has(c.id) && isDifficultyValid(c)),
    items.filter((c) => !recentSet.has(c.id) && isHardValid(c)),
    items.filter((c) => isHardValid(c)),
  ];

  let chosen: HigherLowerItem | null = null;
  let recycled = false;

  for (let i = 0; i < pools.length; i += 1) {
    const pool = pools[i]!;
    if (pool.length > 0) {
      chosen = pickRandom(pool, rng);
      recycled = i >= 2;
      break;
    }
  }

  if (!chosen) {
    return null;
  }

  const nextUsedIds = recycled ? [leftItem.id, chosen.id] : [...usedIds, chosen.id];
  const nextRecentIds = [...recentIds, chosen.id].slice(-recentWindowSize);

  return {
    item: chosen,
    usedIds: nextUsedIds,
    recentIds: nextRecentIds,
  };
}

export interface InitialPairResult {
  readonly leftItem: HigherLowerItem;
  readonly rightItem: HigherLowerItem;
  readonly usedIds: string[];
  readonly recentIds: string[];
}

export function selectInitialPair(
  items: readonly HigherLowerItem[],
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
  rng: () => number = Math.random,
  config: PairSelectionConfig = {},
): InitialPairResult | null {
  if (items.length < 2) {
    return null;
  }

  // En az 1 geçerli eşleşmesi olan sol öğeleri tercih et
  const validLeftCandidates = items.filter((left) =>
    items.some(
      (right) => right.id !== left.id && meetsCategorySeparation(left.value, right.value, meta),
    ),
  );
  if (validLeftCandidates.length === 0) {
    return null;
  }

  const leftItem = pickRandom(validLeftCandidates, rng);
  const next = selectNextRightItem(
    items,
    leftItem,
    meta,
    [leftItem.id],
    [leftItem.id],
    0,
    rng,
    config,
  );
  if (!next) {
    return null;
  }

  return {
    leftItem,
    rightItem: next.item,
    usedIds: [leftItem.id, next.item.id],
    recentIds: [leftItem.id, next.item.id],
  };
}

export function countValidPairs(
  items: readonly HigherLowerItem[],
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
): number {
  let count = 0;
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      if (meetsCategorySeparation(items[i]!.value, items[j]!.value, meta)) {
        count += 1;
      }
    }
  }
  return count;
}

export interface SoloGameState {
  readonly mode: 'classic' | 'three-lives';
  readonly categoryId: string;
  readonly leftItem: HigherLowerItem;
  readonly rightItem: HigherLowerItem;
  readonly streak: number;
  readonly lives: number;
  readonly maxLives: number;
  readonly usedIds: string[];
  readonly recentIds: string[];
  readonly isGameOver: boolean;
  readonly lastGuessCorrect: boolean | null;
}

export function createSoloGameState(
  categoryId: string,
  items: readonly HigherLowerItem[],
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
  mode: 'classic' | 'three-lives' = 'classic',
  rng: () => number = Math.random,
): SoloGameState | null {
  const initial = selectInitialPair(items, meta, rng);
  if (!initial) {
    return null;
  }
  const maxLives = mode === 'three-lives' ? 3 : 1;
  return {
    mode,
    categoryId,
    leftItem: initial.leftItem,
    rightItem: initial.rightItem,
    streak: 0,
    lives: maxLives,
    maxLives,
    usedIds: initial.usedIds,
    recentIds: initial.recentIds,
    isGameOver: false,
    lastGuessCorrect: null,
  };
}

export function evaluateSoloGuess(
  state: SoloGameState,
  choice: HigherLowerChoice,
): {
  isCorrect: boolean;
  nextStreak: number;
  nextLives: number;
  isGameOver: boolean;
} {
  const isCorrect = isGuessCorrect(state.leftItem.value, state.rightItem.value, choice);
  const nextStreak = isCorrect ? state.streak + 1 : state.streak;
  const nextLives = isCorrect ? state.lives : Math.max(0, state.lives - 1);
  return {
    isCorrect,
    nextStreak,
    nextLives,
    isGameOver: nextLives <= 0,
  };
}

export function advanceSoloRound(
  state: SoloGameState,
  choice: HigherLowerChoice,
  items: readonly HigherLowerItem[],
  meta: Pick<HigherLowerCategoryMeta, 'minRatio' | 'minDiff'>,
  rng: () => number = Math.random,
): SoloGameState {
  if (state.isGameOver) {
    return state;
  }
  const outcome = evaluateSoloGuess(state, choice);
  if (outcome.isGameOver) {
    return {
      ...state,
      streak: outcome.nextStreak,
      lives: outcome.nextLives,
      isGameOver: true,
      lastGuessCorrect: outcome.isCorrect,
    };
  }

  const nextLeft = state.rightItem;
  const nextRight = selectNextRightItem(
    items,
    nextLeft,
    meta,
    state.usedIds,
    state.recentIds,
    outcome.nextStreak,
    rng,
  );

  if (!nextRight) {
    return {
      ...state,
      streak: outcome.nextStreak,
      lives: outcome.nextLives,
      isGameOver: true,
      lastGuessCorrect: outcome.isCorrect,
    };
  }

  return {
    ...state,
    leftItem: nextLeft,
    rightItem: nextRight.item,
    streak: outcome.nextStreak,
    lives: outcome.nextLives,
    usedIds: nextRight.usedIds,
    recentIds: nextRight.recentIds,
    isGameOver: false,
    lastGuessCorrect: outcome.isCorrect,
  };
}
