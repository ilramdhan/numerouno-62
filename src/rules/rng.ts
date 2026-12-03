// ADR-005: xoshiro128** — pure, integer-only, state is plain data.

/** Serializable PRNG state: four uint32 words. Never all zero. */
export type RngState = readonly [number, number, number, number];

/** Expands one integer seed into a full state via splitmix32 (never all-zero). */
export function seedRng(seed: number): RngState {
  let x = seed >>> 0;
  const next = () => {
    x = (x + 0x9e3779b9) >>> 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  return [next(), next(), next(), next()];
}

const rotl = (v: number, k: number) => ((v << k) | (v >>> (32 - k))) >>> 0;

/** Next uint32 and the advanced state. Does not mutate `s`. */
export function nextU32(s: RngState): [number, RngState] {
  let [a, b, c, d] = s;
  const out = Math.imul(rotl(Math.imul(b, 5) >>> 0, 7), 9) >>> 0;
  const t = (b << 9) >>> 0;
  c = (c ^ a) >>> 0; d = (d ^ b) >>> 0; b = (b ^ c) >>> 0; a = (a ^ d) >>> 0;
  c = (c ^ t) >>> 0; d = rotl(d, 11);
  return [out, [a, b, c, d]];
}

/** Unbiased integer in [0, n) by rejection sampling. `n` must be a positive integer ≤ 2^32. */
export function randInt(s: RngState, n: number): [number, RngState] {
  if (!Number.isInteger(n) || n < 1 || n > 0x100000000) throw new RangeError(`randInt bound ${n}`);
  const limit = 0x100000000 - (0x100000000 % n); // reject the biased tail
  for (;;) {
    const [v, next] = nextU32(s);
    s = next;
    if (v < limit) return [v % n, s];
  }
}

/** Fisher–Yates; returns a new array and the advanced state. */
export function shuffle<T>(s: RngState, items: readonly T[]): [T[], RngState] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const [j, next] = randInt(s, i + 1);
    s = next;
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return [out, s];
}
