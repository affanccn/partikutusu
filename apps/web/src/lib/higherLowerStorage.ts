export type HigherLowerSoloMode = 'classic' | 'three-lives';

const STORAGE_KEY = 'parti-kutusu:higher-lower-best:v1';

function buildKey(categoryId: string, mode: HigherLowerSoloMode): string {
  return `${categoryId}:${mode}`;
}

export function readAllHigherLowerBests(): Record<string, number> {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        clean[k] = Math.floor(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getHigherLowerBest(categoryId: string, mode: HigherLowerSoloMode): number {
  const all = readAllHigherLowerBests();
  return all[buildKey(categoryId, mode)] ?? 0;
}

export function saveHigherLowerBest(
  categoryId: string,
  mode: HigherLowerSoloMode,
  score: number,
): { best: number; isNewRecord: boolean } {
  const safeScore = Math.max(0, Math.floor(score));
  const all = readAllHigherLowerBests();
  const key = buildKey(categoryId, mode);
  const prev = all[key] ?? 0;

  if (safeScore <= prev) {
    return { best: prev, isNewRecord: false };
  }

  const next = { ...all, [key]: safeScore };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Depolama dolu veya gizli sekmede kapalı olabilir; oyun akışı etkilenmesin.
    }
  }
  return { best: safeScore, isNewRecord: true };
}
