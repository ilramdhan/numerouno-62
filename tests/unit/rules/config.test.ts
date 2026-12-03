// GDD AC-14: any knob outside its §7 range rejects the room; the four presets validate.
import { describe, expect, it } from 'vitest';
import { KNOBS, validateConfig } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const presets = { normal, noMercy, expansion, allWild };
const base = () => ({ ...noMercy, players: 4 });

describe('validateConfig presets', () => {
  for (const [name, p] of Object.entries(presets)) {
    it(`${name} preset validates with a player count`, () => {
      expect(validateConfig({ ...p, players: 4 }).mode).toBe(name);
    });
  }

  it('fixed-mode defaults match GDD §7', () => {
    expect(normal).toMatchObject({ stackingMode: 'none', mercyEnabled: false, drawRule: 'drawOne', sevenZeroEnabled: false, mustPlayDrawn: false });
    expect(allWild).toMatchObject({ stackingMode: 'none', mercyEnabled: false, drawRule: 'drawOne', baseTarget: 500 });
    expect(expansion).toMatchObject({ coinsEnabled: true, mercyLimit: 25 });
    expect(noMercy).toMatchObject({ stackingMode: 'official', mercyLimit: 25, mercyBonus: 250, turnTimerSec: 60, disconnectGraceSec: 45 });
  });
});

describe('validateConfig rejects (AC-14)', () => {
  const intKnobs = Object.entries(KNOBS).filter(([, k]) => k.type === 'int') as [string, { min: number; max: number }][];
  for (const [key, { min, max }] of intKnobs) {
    it(`${key} below ${min} and above ${max}`, () => {
      expect(() => validateConfig({ ...base(), [key]: min - 1 })).toThrow(key);
      expect(() => validateConfig({ ...base(), [key]: max + 1 })).toThrow(key);
      expect(() => validateConfig({ ...base(), [key]: min + 0.5 })).toThrow(key);
    });
    it(`${key} accepts its bounds`, () => {
      expect(validateConfig({ ...base(), [key]: min })[key as 'players']).toBe(min);
      expect(validateConfig({ ...base(), [key]: max })[key as 'players']).toBe(max);
    });
  }

  it('an unknown enum value', () => {
    expect(() => validateConfig({ ...base(), stackingMode: 'chaos' })).toThrow('stackingMode');
    expect(() => validateConfig({ ...base(), actionPointValue: 15 })).toThrow('actionPointValue');
  });

  it('a non-boolean flag', () => {
    expect(() => validateConfig({ ...base(), mercyEnabled: 'yes' })).toThrow('mercyEnabled');
  });

  it('a missing knob', () => {
    const { mercyLimit: _, ...rest } = base();
    expect(() => validateConfig(rest)).toThrow('mercyLimit');
  });

  it('an unknown key', () => {
    expect(() => validateConfig({ ...base(), cheat: true })).toThrow('cheat');
  });

  it('a non-object', () => {
    expect(() => validateConfig(null)).toThrow();
    expect(() => validateConfig([])).toThrow();
  });

  it('cardCounts outside 0–12 per type', () => {
    expect(() => validateConfig({ ...base(), cardCounts: { skip: 13 } })).toThrow('cardCounts');
    expect(() => validateConfig({ ...base(), cardCounts: { skip: -1 } })).toThrow('cardCounts');
    expect(validateConfig({ ...base(), cardCounts: { skip: 12 } }).cardCounts).toEqual({ skip: 12 });
  });

  it('returns a frozen copy, not the input', () => {
    const input = base(), out = validateConfig(input);
    expect(out).not.toBe(input);
    expect(Object.isFrozen(out)).toBe(true);
  });
});
