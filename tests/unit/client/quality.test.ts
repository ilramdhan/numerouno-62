// M4-E3-S01 quality tiers: loader clamps/defaults, auto-pick by device, ?quality= > Settings > auto.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/quality.json';
import { autoTier, loadQuality, resolveTier, type QualityTable } from '../../../src/client/scene/quality';

const base = shipped as QualityTable;
describe('quality tiers', () => {
  it('the shipped file loads unchanged and tiers only get cheaper downward', () => {
    expect(loadQuality(shipped, base)).toEqual(base);
    expect(base.low.dprCap).toBeLessThanOrEqual(base.medium.dprCap);
    expect(base.medium.particleCap).toBeLessThanOrEqual(base.high.particleCap);
    expect(base.low.shadows || base.low.post).toBe(false);
  });
  it('garbage takes defaults, out-of-range clamps', () => {
    const q = loadQuality({ low: { dprCap: 99, shadows: 'yes', particleCap: -5 }, high: 7 }, base);
    expect(q.low).toEqual({ ...base.low, dprCap: 3, particleCap: 0 });
    expect(q.high).toEqual(base.high);
    expect(loadQuality(null, base)).toEqual(base);
  });
  it('auto-picks by device', () => {
    expect(autoTier({ cores: 8, memGB: 8, coarse: false })).toBe('high');
    expect(autoTier({})).toBe('high');
    expect(autoTier({ cores: 8, memGB: 8, coarse: true })).toBe('medium');
    expect(autoTier({ cores: 4, memGB: 4, coarse: true })).toBe('low');
    expect(autoTier({ cores: 8, memGB: 2 })).toBe('low');
    expect(autoTier({ cores: 4, memGB: 8 })).toBe('medium');
  });
  it('URL beats setting beats auto', () => {
    const s = { cores: 8, memGB: 8 };
    expect(resolveTier('?quality=low', 'high', s)).toBe('low');
    expect(resolveTier('?quality=bogus', 'medium', s)).toBe('medium');
    expect(resolveTier('', 'auto', s)).toBe('high');
  });
});
