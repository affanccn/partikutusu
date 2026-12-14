import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../socket/rateLimiter';

describe('RateLimiter', () => {
  it('burst limitine kadar izin verir, aşınca engeller ve süre dolunca yenilenir', () => {
    const limiter = new RateLimiter({
      maxEvents: 5,
      windowMs: 1_000,
      burst: 5,
    });

    const t0 = 10_000;
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.consume('socket-1', t0)).toBe(true);
    }

    expect(limiter.consume('socket-1', t0 + 100)).toBe(false);
    expect(limiter.consume('socket-2', t0 + 100)).toBe(true);

    expect(limiter.consume('socket-1', t0 + 1_000)).toBe(true);
  });
});
