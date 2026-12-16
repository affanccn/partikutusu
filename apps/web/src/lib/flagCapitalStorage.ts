import type { FlagCapitalSoloMode } from '@parti/shared';

const BEST_SCORE_PREFIX = 'parti-kutusu:flag-capital-best:v1:';

export function loadFlagCapitalBest(mode: FlagCapitalSoloMode): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  try {
    const raw = window.localStorage.getItem(`${BEST_SCORE_PREFIX}${mode}`);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveFlagCapitalBest(mode: FlagCapitalSoloMode, score: number): number {
  const prev = loadFlagCapitalBest(mode);
  const next = Math.max(prev, Math.max(0, Math.floor(score)));
  if (typeof window !== 'undefined' && next > prev) {
    try {
      window.localStorage.setItem(`${BEST_SCORE_PREFIX}${mode}`, String(next));
    } catch {
      // Depolama erişim kısıtında sessiz geç
    }
  }
  return next;
}
