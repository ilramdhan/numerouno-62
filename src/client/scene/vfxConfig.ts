// M4-E2-S03 VFX config: data/config/vfx.json (design/assets/vfx-audio-cues.md §2 budget, §3 reduced motion).
// Same style as motionConfig.ts: every knob is { value, min, max }; the loader clamps value into the range,
// never throws, and lists what it clamped or defaulted. A file may narrow a range, never widen it, and the
// §2 budget ceilings (CEILING) hold whatever the file says. Pure: no DOM, no three.js.
import type { CueName } from '../audio/audioConfig';

/** The effects of the §1 cue table that draw particles or decals. */
export const EFFECTS = ['puff', 'sparks', 'confetti', 'scatter', 'suddenDeath'] as const;
export type EffectName = (typeof EFFECTS)[number];

/**
 * What stands in for an effect when motion is reduced (§3): `none` nothing (the stamp/label already carries it) ·
 * `counter` the stack counter / "+N kartu" ticker only · `spotlight` a steady winner spotlight (the HUD win label
 * names the winner) · `label` an "TERELIMINASI" label (the seat dims at once) · `tint` the static crack decal + rim tint, no pulse.
 */
export const STATIC_KINDS = ['none', 'counter', 'spotlight', 'label', 'tint'] as const;
export type StaticKind = (typeof STATIC_KINDS)[number];

/** Which sound cue (the one animator cue path, no second event path) starts which effect. */
export const CUE_EFFECT: Readonly<Partial<Record<CueName, EffectName>>> = {
  cardPlayed: 'puff', stackGrew: 'sparks', win: 'confetti', eliminate: 'scatter', suddenDeath: 'suddenDeath',
};

/** §2 hard caps by knob path: no file can raise these. */
export const CEILING: Readonly<Record<string, number>> = {
  'pool.capMobile': 300, 'pool.capDesktop': 800, 'sparks.maxLive': 40, 'confetti.countMobile': 150, 'confetti.countDesktop': 400,
};

type KnobLike = { readonly value: number; readonly min: number; readonly max: number };
type Resolved<T> = T extends KnobLike ? number : T extends string ? string : T extends { readonly kind: string } ? StaticKind : { readonly [K in keyof T]: Resolved<T[K]> };

/** The shipped file's shape, resolved: every knob a plain number. */
export type VfxConfig<Raw> = Resolved<Raw>;
export type Clamp = { readonly path: string; readonly from: number; readonly to: number };
export type LoadedVfx<Raw> = { readonly vfx: VfxConfig<Raw>; readonly clamped: readonly Clamp[]; readonly defaulted: readonly string[] };

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);
const isKnob = (x: unknown): x is KnobLike => isDict(x) && typeof x['value'] === 'number' && typeof x['min'] === 'number' && typeof x['max'] === 'number';
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Validates a parsed vfx.json against `base` (the shipped file: it owns the defaults and the safe ranges).
 * A missing or malformed entry takes the default (listed in `defaulted`); an out-of-range value is clamped (`clamped`).
 */
export function loadVfx<Raw extends Dict>(raw: unknown, base: Raw): LoadedVfx<Raw> {
  const clamped: Clamp[] = [], defaulted: string[] = [];
  const walk = (def: Dict, src: unknown, at: string): Dict => {
    const out: Dict = {}, r = isDict(src) ? src : {};
    for (const [key, d] of Object.entries(def)) {
      const path = at + key, v = r[key];
      if (isKnob(d)) {
        if (!isDict(v) || !finite(v['value'])) { defaulted.push(path); out[key] = d.value; continue; }
        let min = finite(v['min']) ? Math.max(d.min, v['min']) : d.min, max = finite(v['max']) ? Math.min(d.max, v['max']) : d.max;
        if (min > max) { min = d.min; max = d.max; }
        max = Math.min(max, CEILING[path] ?? Infinity);
        min = Math.min(min, max);
        const value = Math.min(max, Math.max(min, v['value']));
        if (value !== v['value']) clamped.push({ path, from: v['value'], to: value });
        out[key] = value;
      } else if (Array.isArray(d)) { out[key] = d; // atlas uv rects: fixed data, not a knob
      } else if (typeof d === 'string') {
        if (typeof v === 'string' && HEX.test(v)) out[key] = v; else { defaulted.push(path); out[key] = d; }
      } else if (isDict(d) && typeof d['kind'] === 'string') {
        const k = isDict(v) ? v['kind'] : undefined;
        if ((STATIC_KINDS as readonly unknown[]).includes(k)) out[key] = k; else { defaulted.push(path); out[key] = d['kind']; }
      } else out[key] = walk(d as Dict, v, `${path}.`);
    }
    return out;
  };
  return { vfx: walk(base, raw, '') as unknown as VfxConfig<Raw>, clamped, defaulted };
}

/** The reduced-motion stand-in for an effect (§3 rule of thumb: every effect names one). */
export const staticFor = (cfg: { readonly static: Readonly<Record<EffectName, StaticKind>> }, e: EffectName): StaticKind => cfg.static[e];

/** Stack tier 1..maxTier from the stack size (+2 = tier 1, one more tier per `perTotal` cards). */
export const sparkTier = (total: number, perTotal: number, maxTier: number): number =>
  Math.min(maxTier, Math.max(1, Math.floor((total - 2) / perTotal) + 1));
