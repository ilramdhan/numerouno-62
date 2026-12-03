// ADR-005: seeded, pure, integer-only PRNG (xoshiro128**).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { nextU32, randInt, seedRng, shuffle } from '@numerouno/rules';

const FC = { seed: 42 }; // fixed seed: tests must be deterministic (coding-standards)

describe('rng (ADR-005)', () => {
  it('same seed gives the same uint32 sequence', () => {
    fc.assert(fc.property(fc.integer(), seed => {
      let a = seedRng(seed), b = seedRng(seed);
      for (let i = 0; i < 20; i++) {
        const [x, a2] = nextU32(a), [y, b2] = nextU32(b);
        expect(x).toBe(y);
        expect(Number.isInteger(x) && x >= 0 && x <= 0xffffffff).toBe(true);
        a = a2; b = b2;
      }
    }), FC);
  });

  it('matches the xoshiro128** reference vector (changing it needs a RULES_VERSION bump)', () => {
    let s: readonly [number, number, number, number] = [1, 2, 3, 4];
    const out: number[] = [];
    for (let i = 0; i < 4; i++) { const [v, n] = nextU32(s); out.push(v); s = n; }
    expect(out).toEqual([11520, 0, 5927040, 70819200]);
  });

  it('different seeds diverge', () => {
    expect(nextU32(seedRng(1))[0]).not.toBe(nextU32(seedRng(2))[0]);
  });

  it('never mutates its input state', () => {
    const s = seedRng(7), copy = [...s];
    nextU32(s); randInt(s, 10); shuffle(s, [1, 2, 3]);
    expect(s).toEqual(copy);
  });

  it('state is a JSON round-trippable tuple', () => {
    const s = nextU32(seedRng(99))[1];
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('randInt stays in [0, n)', () => {
    fc.assert(fc.property(fc.integer(), fc.integer({ min: 1, max: 1000 }), (seed, n) => {
      const [v] = randInt(seedRng(seed), n);
      expect(Number.isInteger(v) && v >= 0 && v < n).toBe(true);
    }), FC);
  });

  it('randInt rejects a non-positive or non-integer bound', () => {
    expect(() => randInt(seedRng(1), 0)).toThrow();
    expect(() => randInt(seedRng(1), 1.5)).toThrow();
  });

  it('shuffle preserves the multiset and leaves the input untouched', () => {
    fc.assert(fc.property(fc.integer(), fc.array(fc.integer({ min: 0, max: 20 })), (seed, cards) => {
      const before = [...cards];
      const [out] = shuffle(seedRng(seed), cards);
      expect(cards).toEqual(before);
      expect([...out].sort((x, y) => x - y)).toEqual([...cards].sort((x, y) => x - y));
    }), FC);
  });

  it('shuffle is deterministic per seed', () => {
    const deck = Array.from({ length: 108 }, (_, i) => i);
    expect(shuffle(seedRng(5), deck)[0]).toEqual(shuffle(seedRng(5), deck)[0]);
    expect(shuffle(seedRng(5), deck)[0]).not.toEqual(deck);
  });
});
