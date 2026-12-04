// M2-E2-S01: per-connection token bucket (10 msg/s) — pure, fixed clock.
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, newBucket, takeToken } from '../../../src/server/index';

const { ratePerSec: RATE, burst: CAP } = DEFAULT_LIMITS;

describe('token bucket', () => {
  it('allows a full burst, then refuses at the same instant', () => {
    const b = newBucket(CAP, 0);
    for (let i = 0; i < CAP; i++) expect(takeToken(b, 0, RATE, CAP)).toBe(true);
    expect(takeToken(b, 0, RATE, CAP)).toBe(false);
  });

  it('refills one token per 1000/rate ms', () => {
    const b = newBucket(CAP, 0);
    for (let i = 0; i < CAP; i++) takeToken(b, 0, RATE, CAP);
    expect(takeToken(b, 1000 / RATE - 1, RATE, CAP)).toBe(false);
    expect(takeToken(b, 1000 / RATE, RATE, CAP)).toBe(true);
  });

  it('sustains exactly rate msg/s and never exceeds capacity after idling', () => {
    const b = newBucket(CAP, 0);
    let ok = 0;
    for (let t = 0; t < 10_000; t += 10) if (takeToken(b, t, RATE, CAP)) ok++; // 100 msg/s offered for 10 s
    expect(ok).toBe(CAP + RATE * 10 - 1);
    takeToken(b, 1e9, RATE, CAP);
    expect(b.tokens).toBe(CAP - 1);
  });

  it('a clock going backwards refills nothing', () => {
    const b = newBucket(CAP, 1000);
    for (let i = 0; i < CAP; i++) takeToken(b, 1000, RATE, CAP);
    expect(takeToken(b, 0, RATE, CAP)).toBe(false);
  });
});
