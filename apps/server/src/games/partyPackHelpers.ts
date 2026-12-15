import crypto from 'node:crypto';
import type { GamePlayerInfo } from '@parti/shared';

export interface PartyPackDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  rng?: () => number;
  now?: () => number;
}

export function resolveNextInt(deps: PartyPackDeps): (min: number, max: number) => number {
  if (deps.nextInt) {
    return deps.nextInt;
  }
  if (deps.rng) {
    const rng = deps.rng;
    return (minInclusive: number, maxInclusive: number) => {
      const raw = rng();
      const clamped = Math.min(0.999999999, Math.max(0, raw));
      return minInclusive + Math.floor(clamped * (maxInclusive - minInclusive + 1));
    };
  }
  return (minInclusive: number, maxInclusive: number) =>
    crypto.randomInt(minInclusive, maxInclusive + 1);
}

export function resolveNow(deps: PartyPackDeps): () => number {
  return deps.now ?? (() => Date.now());
}

export function shuffleWith<T>(
  items: readonly T[],
  nextInt: (min: number, max: number) => number,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = nextInt(0, i);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function makeOpaqueId(
  prefix: string,
  nextInt: (min: number, max: number) => number,
): string {
  const n = nextInt(100_000, 999_999);
  return `${prefix}-${n.toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
}

export function getConnectedActivePlayers(state: {
  players: readonly GamePlayerInfo[];
  removedPlayerIds: readonly string[];
  disconnectedPlayerIds: readonly string[];
}): GamePlayerInfo[] {
  return state.players.filter(
    (p) => !state.removedPlayerIds.includes(p.id) && !state.disconnectedPlayerIds.includes(p.id),
  );
}

export function pickUniqueItems<T>(
  pool: readonly T[],
  count: number,
  nextInt: (min: number, max: number) => number,
): T[] {
  const shuffled = shuffleWith(pool, nextInt);
  if (shuffled.length >= count) {
    return shuffled.slice(0, count);
  }
  const result = [...shuffled];
  while (result.length < count && pool.length > 0) {
    result.push(...shuffleWith(pool, nextInt).slice(0, count - result.length));
  }
  return result;
}
