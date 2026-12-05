// M4-E3-S01 quality tiers: data/config/quality.json (dprCap, shadows, post, particleCap per tier), auto-picked from the
// device, overridable by Settings and by ?quality=. Pure: no DOM, no three.js. Loader never throws; bad entries take the default.
export const TIERS = ['low', 'medium', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export type Quality = { readonly dprCap: number; readonly shadows: boolean; readonly post: boolean; readonly particleCap: number };
export type QualityTable = Record<Tier, Quality>;
/** What the device says about itself (any may be missing: Safari has no deviceMemory). */
export type Signals = { readonly cores?: number; readonly memGB?: number; readonly coarse?: boolean };

const num = (x: unknown, lo: number, hi: number, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);

/** Validates a parsed quality.json against `base` (the shipped file owns the defaults): numbers are clamped, wrong types default. */
export function loadQuality(raw: unknown, base: QualityTable): QualityTable {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const out = {} as QualityTable;
  for (const t of TIERS) {
    const d = base[t], v = r[t] ?? {};
    out[t] = { dprCap: num(v['dprCap'], 0.5, 3, d.dprCap), particleCap: Math.round(num(v['particleCap'], 0, 800, d.particleCap)),
      shadows: typeof v['shadows'] === 'boolean' ? v['shadows'] : d.shadows, post: typeof v['post'] === 'boolean' ? v['post'] : d.post };
  }
  return out;
}

/** Device -> tier. Weak CPU or little RAM = low; any phone/tablet (coarse pointer) or modest hardware = medium; else high. */
export function autoTier(s: Signals): Tier {
  const cores = s.cores ?? 8, mem = s.memGB ?? 8;
  if (cores <= 2 || mem <= 2 || (s.coarse && (cores <= 4 || mem <= 3))) return 'low';
  if (s.coarse || cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}

/** ?quality= wins, then the Settings pick, then the device. 'auto' / unknown values fall through. */
export function resolveTier(search: string, setting: string | undefined, s: Signals): Tier {
  const asked = [new URLSearchParams(search).get('quality'), setting].find((v): v is Tier => (TIERS as readonly unknown[]).includes(v));
  return asked ?? autoTier(s);
}
