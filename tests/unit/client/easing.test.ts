// M4-E2-S01 in-house easings (vfx-audio-cues.md §Motion Language easing names; no tween library).
import { describe, expect, it } from 'vitest';
import * as E from '../../../src/client/scene/easing';

/** Every easing that maps 0 → 0 and 1 → 1, with any extra argument bound. */
const UNIT: Record<string, (u: number) => number> = {
  power1In: E.power1In, power1Out: E.power1Out, power1InOut: E.power1InOut,
  power2In: E.power2In, power2Out: E.power2Out, power2InOut: E.power2InOut,
  power3In: E.power3In, power3Out: E.power3Out, power3InOut: E.power3InOut,
  power4In: E.power4In, power4Out: E.power4Out, power4InOut: E.power4InOut,
  backOutDefault: u => E.backOut(u), backOut14: u => E.backOut(u, 1.4), backOut2: u => E.backOut(u, 2),
  elasticOut: u => E.elasticOut(u), bounceOut: E.bounceOut, smoothstep: E.smoothstep,
};
const HALF = 0.5;

describe('easing endpoints', () => {
  for (const [name, f] of Object.entries(UNIT)) {
    it(`${name} starts at 0 and ends at 1`, () => {
      expect(f(0)).toBeCloseTo(0, 12);
      expect(f(1)).toBeCloseTo(1, 12);
    });
  }
  it('clamps its input, so a time past the end stays at the end value', () => {
    expect(E.power2Out(1.5)).toBe(1);
    expect(E.power3In(-0.5)).toBe(0);
    expect(E.backOut(2, 1.4)).toBeCloseTo(1, 12);
  });
});

describe('easing shapes', () => {
  it('in curves lag, out curves lead, inOut curves cross the middle', () => {
    for (const n of [2, 3, 4] as const) {
      expect(UNIT[`power${n}In`]!(HALF)).toBeCloseTo(HALF ** n, 12);
      expect(UNIT[`power${n}Out`]!(HALF)).toBeCloseTo(1 - HALF ** n, 12);
      expect(UNIT[`power${n}InOut`]!(HALF)).toBeCloseTo(HALF, 12);
    }
    expect(E.smoothstep(HALF)).toBeCloseTo(HALF, 12);
    expect(E.smoothstep(0.25)).toBeCloseTo(0.15625, 12); // 3u² − 2u³
  });
  it('back.out overshoots past 1 before settling, more with a larger s', () => {
    const peak = (s: number) => Math.max(...Array.from({ length: 101 }, (_, i) => E.backOut(i / 100, s)));
    expect(peak(1.4)).toBeGreaterThan(1);
    expect(peak(2)).toBeGreaterThan(peak(1.4));
    expect(peak(1.4)).toBeLessThan(1.2); // an overshoot, not a second trip
  });
  it('elastic.out rings around 1 and bounce.out never passes it', () => {
    const samples = Array.from({ length: 201 }, (_, i) => i / 200);
    expect(Math.max(...samples.map(u => E.elasticOut(u)))).toBeGreaterThan(1);
    expect(Math.max(...samples.map(E.bounceOut))).toBeLessThanOrEqual(1);
    expect(Math.min(...samples.map(E.bounceOut))).toBeGreaterThanOrEqual(0);
  });
  it('lerp and clamp01 are exact at the ends', () => {
    expect(E.lerp(2, 6, 0)).toBe(2);
    expect(E.lerp(2, 6, 1)).toBe(6);
    expect([E.clamp01(-1), E.clamp01(0.3), E.clamp01(4)]).toEqual([0, 0.3, 1]);
  });
});
