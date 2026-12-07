import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimiter } from '../../src/bot/rate-limiter.js';

describe('rate limiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows up to the limit inside a window', () => {
    const limiter = new RateLimiter();
    for (let index = 0; index < 3; index += 1) {
      expect(limiter.consume('user:1', 3, 10_000)).toBe(true);
    }
    expect(limiter.consume('user:1', 3, 10_000)).toBe(false);
  });

  it('resets after the window and isolates users', () => {
    const limiter = new RateLimiter();
    expect(limiter.consume('user:1', 1, 1_000)).toBe(true);
    expect(limiter.consume('user:1', 1, 1_000)).toBe(false);
    expect(limiter.consume('user:2', 1, 1_000)).toBe(true);
    vi.advanceTimersByTime(1_001);
    expect(limiter.consume('user:1', 1, 1_000)).toBe(true);
  });

  it('sweeps expired buckets', () => {
    const limiter = new RateLimiter();
    limiter.consume('user:1', 1, 1_000);
    expect(limiter.size).toBe(1);
    vi.advanceTimersByTime(1_001);
    limiter.sweep();
    expect(limiter.size).toBe(0);
  });
});
