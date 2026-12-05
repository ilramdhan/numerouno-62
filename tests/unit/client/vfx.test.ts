// M4-E2-S03 VFX: config validation/clamping, pool cap + slot reuse, reduced mode, effect → static equivalent.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/vfx.json';
import en from '../../../data/i18n/en.json';
import id from '../../../data/i18n/id.json';
import { CUE_EFFECT, EFFECTS, loadVfx, sparkTier, STATIC_KINDS, staticFor } from '../../../src/client/scene/vfxConfig';
import { createPool } from '../../../src/client/scene/vfxPool';
import { staticText } from '../../../src/client/hud/vfxStatic';
import { CUE_NAMES } from '../../../src/client/audio/audioConfig';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';
import atlas from '../../../assets/m1/vfx/vfx_atlas.json';
import motionJson from '../../../data/config/motion.json';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const UVS = [[0, 0, 1, 1], [0, 0, 1, 1]];
const emit = (p: ReturnType<typeof createPool>, n: number): void => { for (let i = 0; i < n; i++) p.emit('confetti', 0, 1, 0, 0, 0, 0, 0, 0, 0.1, 0, 0, 3, 1, 1, 1); };

describe('vfx.json', () => {
  it('loads clean with the §2 budget numbers', () => {
    const r = loadVfx(shipped, shipped);
    expect(r.clamped).toEqual([]); expect(r.defaulted).toEqual([]);
    expect(r.vfx.pool.capMobile).toBe(300); expect(r.vfx.pool.capDesktop).toBe(800);
    expect(r.vfx.confetti.countMobile).toBe(150); expect(r.vfx.confetti.countDesktop).toBe(400);
    expect(r.vfx.confetti.life).toBe(3); expect(r.vfx.puff.count).toBe(4); expect(r.vfx.sparks.maxLive).toBe(40);
  });
  it('clamps out-of-range values, never above the §2 ceilings, and defaults malformed entries', () => {
    const c = clone(shipped) as any;
    c.pool.capDesktop.value = 5000; c.pool.capDesktop.max = 9999; c.sparks.maxLive.value = 400; c.puff.count.value = -3;
    delete c.confetti.life; c.sparks.color = 'amber'; c.static.puff = { kind: 'bogus' };
    const r = loadVfx(c, shipped);
    expect(r.vfx.pool.capDesktop).toBe(800); expect(r.vfx.sparks.maxLive).toBe(40); expect(r.vfx.puff.count).toBe(1);
    expect(r.vfx.confetti.life).toBe(3); expect(r.vfx.sparks.color).toBe('#E8A33D'); expect(r.vfx.static.puff).toBe('none');
    expect(r.clamped.map(x => x.path)).toEqual(expect.arrayContaining(['pool.capDesktop', 'sparks.maxLive', 'puff.count']));
    expect(r.defaulted).toEqual(expect.arrayContaining(['confetti.life', 'sparks.color', 'static.puff']));
  });
  it('survives garbage input', () => { expect(loadVfx(null, shipped).defaulted.length).toBeGreaterThan(0); expect(loadVfx(42, shipped).vfx.pool.capMobile).toBe(300); });
  it('stack tier grows with the stack and is capped', () => {
    expect(sparkTier(2, 2, 5)).toBe(1); expect(sparkTier(6, 2, 5)).toBe(3); expect(sparkTier(40, 2, 5)).toBe(5);
  });
});

it('keeps the atlas UVs in vfx.json in step with vfx_atlas.json', () => {
  for (const [n, uv] of Object.entries(shipped.atlas)) expect(uv, n).toEqual((atlas.sprites as Record<string, { uv: number[] }>)[n]!.uv);
});

describe('particle pool', () => {
  it('never exceeds the cap when emitting beyond it, and reuses slots', () => {
    const p = createPool(10, UVS);
    emit(p, 25);
    expect(p.live).toBe(10); expect(p.hi).toBeLessThanOrEqual(10); expect(p.pos.length).toBe(30);
    const arr = p.pos; emit(p, 5); expect(p.pos).toBe(arr); expect(p.live).toBe(10);
  });
  it('reclaims particles at end of life and frees their slots', () => {
    const p = createPool(10, UVS);
    emit(p, 4); p.update(1); expect(p.live).toBe(4);
    p.update(2.5); expect(p.live).toBe(0); expect(p.hi).toBe(0); expect(p.liveOf('confetti')).toBe(0);
    emit(p, 10); expect(p.live).toBe(10);
  });
  it('counts live particles per kind', () => {
    const p = createPool(10, UVS);
    p.emit('spark', 0, 1, 0, 0, 0, 0, 0, 0, 0.1, 0, 0, 1, 1, 1, 1); emit(p, 2);
    expect(p.liveOf('spark')).toBe(1); expect(p.liveOf('confetti')).toBe(2);
  });
});

describe('reduced motion', () => {
  const m = loadMotion(motionJson).motion;
  it('the reduced profile has particles off, the others on', () => {
    expect(profile(m, 'reduced').particles).toBe(false); expect(profile(m, 'normal').particles).toBe(true); expect(profile(m, 'fast').particles).toBe(true);
  });
  it('every effect names a valid static equivalent, with i18n where it shows text', () => {
    for (const e of EFFECTS) {
      const k = staticFor(loadVfx(shipped, shipped).vfx, e);
      expect(STATIC_KINDS, e).toContain(k);
    }
    expect(Object.keys(shipped.static).sort()).toEqual([...EFFECTS, 'hold'].sort());
    for (const k of STATIC_KINDS) { const key = k === 'label' ? 'vfx.static.eliminated' : k === 'spotlight' ? 'vfx.static.spotlight' : null; if (key) { expect(en).toHaveProperty([key]); expect(id).toHaveProperty([key]); } }
    expect(en['vfx.static.eliminated']).toBe('TERELIMINASI'); expect(staticText('none')).toBeNull(); expect(staticText('counter')).toBeNull();
  });
  it('every cue that starts an effect is a real sound cue, and the animator-driven effects are mapped', () => {
    for (const [c, e] of Object.entries(CUE_EFFECT)) { expect(CUE_NAMES as readonly string[]).toContain(c); expect(EFFECTS).toContain(e); }
    expect(new Set(Object.values(CUE_EFFECT))).toEqual(new Set(EFFECTS));
  });
});
