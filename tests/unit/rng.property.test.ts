// Property test (fast-check): the seeded RNG every replay depends on.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { makeRng } from '../../src/client/game/rules';

describe('makeRng (property)', () => {
  it('is deterministic per seed and stays in [0, 1)', () => {
    fc.assert(
      fc.property(fc.integer(), seed => {
        const a = makeRng(seed), b = makeRng(seed);
        for (let i = 0; i < 20; i++) {
          const n = a();
          expect(b()).toBe(n);
          expect(n >= 0 && n < 1).toBe(true);
        }
      }),
      { seed: 42 }, // fixed seed: tests must be deterministic (coding-standards)
    );
  });
});
