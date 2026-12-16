import {
  REACTION_MAX_PER_WINDOW,
  REACTION_MIN_INTERVAL_MS,
  REACTION_WINDOW_MS,
} from '@parti/shared';

export interface ReactionRateLimiterOptions {
  minIntervalMs?: number;
  windowMs?: number;
  maxPerWindow?: number;
}

/**
 * Oda içi emoji tepkileri için oyuncu bazlı hız sınırlayıcı:
 * En az 300 ms aralık ve 10 saniyede en fazla 8 tepki; fazlası sessizce atılır.
 */
export class ReactionRateLimiter {
  private readonly minIntervalMs: number;
  private readonly windowMs: number;
  private readonly maxPerWindow: number;
  private readonly historyByKey = new Map<string, number[]>();

  constructor(options: ReactionRateLimiterOptions = {}) {
    this.minIntervalMs = Math.max(0, options.minIntervalMs ?? REACTION_MIN_INTERVAL_MS);
    this.windowMs = Math.max(1_000, options.windowMs ?? REACTION_WINDOW_MS);
    this.maxPerWindow = Math.max(1, options.maxPerWindow ?? REACTION_MAX_PER_WINDOW);
  }

  consume(key: string, now: number = Date.now()): boolean {
    const timestamps = this.historyByKey.get(key) ?? [];
    const cutoff = now - this.windowMs;
    const recent = timestamps.filter((ts) => ts > cutoff);

    const last = recent[recent.length - 1];
    if (last !== undefined && now - last < this.minIntervalMs) {
      this.historyByKey.set(key, recent);
      return false;
    }

    if (recent.length >= this.maxPerWindow) {
      this.historyByKey.set(key, recent);
      return false;
    }

    recent.push(now);
    this.historyByKey.set(key, recent);
    return true;
  }

  remove(key: string): void {
    this.historyByKey.delete(key);
  }

  clear(): void {
    this.historyByKey.clear();
  }
}
