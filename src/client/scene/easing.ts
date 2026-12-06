// M4-E2-S01 in-house easings (design/assets/vfx-audio-cues.md §Motion Language: "small in-house tween
// over the same easing names"). The standard textbook curves, written here; no tween library, no
// dependency. Every curve takes a progress u, clamps it to 0..1 and returns the eased value, with
// f(0) = 0 and f(1) = 1 (back and elastic leave 0..1 in between: that is the overshoot).
// Pure math, no allocation: safe to call per card per frame.

/** Clamps a progress value to 0..1. */
export const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

/** Linear interpolation; `u` is not clamped, so an overshooting ease carries through. */
export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

const powIn = (n: number) => (u: number): number => clamp01(u) ** n;
const powOut = (n: number) => (u: number): number => 1 - (1 - clamp01(u)) ** n;
const powInOut = (n: number) => (u: number): number => {
  const c = clamp01(u);
  return c < 0.5 ? 2 ** (n - 1) * c ** n : 1 - (2 - 2 * c) ** n / 2;
};

/** power1 = linear, kept so call sites can name the spec's curve (e.g. stamp opacity "power1.in"). */
export const power1In = powIn(1), power1Out = powOut(1), power1InOut = powInOut(1);
/** power2 = quadratic. `power2Out` is the spec's "ease-out quad". */
export const power2In = powIn(2), power2Out = powOut(2), power2InOut = powInOut(2);
/** power3 = cubic. `power3In` is the stamp slam: slow, then hard. */
export const power3In = powIn(3), power3Out = powOut(3), power3InOut = powInOut(3);
/** power4 = quartic. */
export const power4In = powIn(4), power4Out = powOut(4), power4InOut = powInOut(4);

/** Overshoot used when a caller gives none: the classic ~10% back overshoot. */
export const BACK_DEFAULT = 1.70158;

/**
 * back.out(s): runs past 1 and settles back. `s` is the overshoot strength (1.4 ≈ 7% past, 2 ≈ 13% past).
 * Arrivals use this; departures use a power.in curve.
 */
export function backOut(u: number, s: number = BACK_DEFAULT): number {
  const c = clamp01(u) - 1;
  return 1 + (s + 1) * c * c * c + s * c * c;
}

/**
 * elastic.out(amplitude, period): springs past 1 and rings down. `amplitude` ≥ 1 is the first
 * overshoot's reach, `period` the ring length as a share of the tween.
 */
export function elasticOut(u: number, amplitude = 1, period = 0.3): number {
  const c = clamp01(u);
  if (c === 0 || c === 1) return c;
  const a = Math.max(1, amplitude), shift = (period / (2 * Math.PI)) * Math.asin(1 / a);
  return a * 2 ** (-10 * c) * Math.sin(((c - shift) * (2 * Math.PI)) / period) + 1;
}

/** bounce.out: drops to 1 and bounces three times, never passing it. */
export function bounceOut(u: number): number {
  const n = 7.5625, d = 2.75;
  let c = clamp01(u);
  if (c < 1 / d) return n * c * c;
  if (c < 2 / d) return n * (c -= 1.5 / d) * c + 0.75;
  if (c < 2.5 / d) return n * (c -= 2.25 / d) * c + 0.9375;
  return n * (c -= 2.625 / d) * c + 0.984375;
}

/** smoothstep 3u² − 2u³: eases in and out with zero slope at both ends. */
export function smoothstep(u: number): number {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
}

/** The curves a motion.json `ease` entry may name (card select lift, M4-FX-03). */
export const EASE_NAMES = ['power1Out', 'power2Out', 'power2InOut', 'power3Out', 'backOut', 'smoothstep'] as const;
/** One of `EASE_NAMES`. */
export type EaseName = (typeof EASE_NAMES)[number];
/** The curve behind each ease name. */
export const EASES: Readonly<Record<EaseName, (u: number) => number>> = { power1Out, power2Out, power2InOut, power3Out, backOut: u => backOut(u), smoothstep };
