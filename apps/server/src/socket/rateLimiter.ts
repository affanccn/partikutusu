export interface RateLimiterOptions {
  maxEvents: number;
  windowMs: number;
  burst: number;
}

interface BucketState {
  tokens: number;
  lastRefillAt: number;
}

export class RateLimiter {
  private readonly maxEvents: number;
  private readonly windowMs: number;
  private readonly burst: number;
  private readonly buckets = new Map<string, BucketState>();

  constructor(options: RateLimiterOptions) {
    this.maxEvents = Math.max(1, options.maxEvents);
    this.windowMs = Math.max(1, options.windowMs);
    this.burst = Math.max(this.maxEvents, options.burst);
  }

  consume(key: string, now: number = Date.now()): boolean {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        tokens: this.burst,
        lastRefillAt: now,
      };
      this.buckets.set(key, bucket);
    } else {
      const elapsed = Math.max(0, now - bucket.lastRefillAt);
      const refillRatePerMs = this.maxEvents / this.windowMs;
      bucket.tokens = Math.min(this.burst, bucket.tokens + elapsed * refillRatePerMs);
      bucket.lastRefillAt = now;
    }

    if (bucket.tokens < 1) {
      return false;
    }

    bucket.tokens -= 1;
    return true;
  }

  remove(key: string): void {
    this.buckets.delete(key);
  }
}
