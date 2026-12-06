// GDD AC-1: deck builders produce 109 / 168 / 192 / 112 cards with per-type counts from §3.1.
import { describe, expect, it } from 'vitest';
import { buildDeck, validateConfig, type Card } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const cfg = (p: object, extra: object = {}) => validateConfig({ ...p, players: 4, ...extra });
const countBy = (deck: readonly Card[]) => {
  const m: Record<string, number> = {};
  for (const c of deck) m[c.type] = (m[c.type] ?? 0) + 1;
  return m;
};
const COLORS = ['red', 'yellow', 'green', 'blue'];
const nums = (from: number, to: number, perColor: number) =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`n${from + i}`, perColor * 4]));

describe('buildDeck totals (AC-1)', () => {
  it.each([[normal, 109], [noMercy, 168], [expansion, 192], [allWild, 112]] as const)('%#: %o builds %i cards', (p, n) => {
    expect(buildDeck(cfg(p))).toHaveLength(n);
  });
});

describe('buildDeck per-type counts (GDD §3.1)', () => {
  it('normal matches the classic 112 deck [GDJ85] without the 3 Wild Customizable cards', () => {
    expect(countBy(buildDeck(cfg(normal)))).toEqual({
      n0: 4, ...nums(1, 9, 2), skip: 8, reverse: 8, draw2: 8, wild: 4, wildDraw4: 4, wildShuffle: 1,
    });
  });

  const noMercyCounts = {
    ...nums(0, 9, 2), skip: 12, reverse: 12, draw2: 12, draw4: 8, skipAll: 8, discardAll: 12,
    wildRevDraw4: 8, wildDraw6: 4, wildDraw10: 4, wildRoulette: 8,
  };

  it('no mercy has no plain wild and no wild draw 4', () => {
    expect(countBy(buildDeck(cfg(noMercy)))).toEqual(noMercyCounts);
  });

  it('expansion adds 24 cards to no mercy', () => {
    expect(countBy(buildDeck(cfg(expansion)))).toEqual({
      ...noMercyCounts, n10: 8, wildDiscardAll: 8, wildRevDraw8: 4, wildFinalAttack: 2, wildSuddenDeath: 2,
    });
  });

  it('all wild uses the [GH] counts', () => {
    expect(countBy(buildDeck(cfg(allWild)))).toEqual({
      awWild: 54, awReverse: 14, awSkip: 14, awSkipTwo: 6, awDraw2: 10, awDraw4: 6, awTargetDraw2: 4, awSwap: 4,
    });
  });
});

describe('buildDeck card shape', () => {
  it('colored cards are spread evenly over four colors and wilds have no color', () => {
    const deck = buildDeck(cfg(noMercy));
    for (const color of COLORS) expect(deck.filter(c => c.color === color)).toHaveLength(144 / 4);
    expect(deck.filter(c => c.color === null)).toHaveLength(24);
  });

  it('all wild cards have no color', () => {
    expect(buildDeck(cfg(allWild)).every(c => c.color === null)).toBe(true);
  });

  it('ids are 0..n-1 in a stable canonical order', () => {
    const a = buildDeck(cfg(expansion)), b = buildDeck(cfg(expansion));
    expect(a.map(c => c.id)).toEqual(a.map((_, i) => i));
    expect(a).toEqual(b);
  });
});

describe('buildDeck overrides (custom)', () => {
  it('custom starts from the no mercy deck', () => {
    expect(buildDeck(cfg(noMercy, { mode: 'custom' }))).toHaveLength(168);
  });

  it('cardCounts overrides per color for colored types and in total for wilds', () => {
    const deck = buildDeck(cfg(noMercy, { mode: 'custom', cardCounts: { skip: 1, wildDraw10: 12 } }));
    expect(countBy(deck).skip).toBe(4);
    expect(countBy(deck).wildDraw10).toBe(12);
  });

  it('enabledCardTypes keeps only listed types and can pull in expansion types', () => {
    const enabled = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n10', 'wildSuddenDeath'];
    const counts = countBy(buildDeck(cfg(noMercy, { mode: 'custom', enabledCardTypes: enabled })));
    expect(Object.keys(counts).sort()).toEqual([...enabled].sort());
    expect(counts.n10).toBe(8);
    expect(counts.wildSuddenDeath).toBe(2);
  });

  it('all wild counts can be corrected through cardCounts (Open Q1)', () => {
    expect(countBy(buildDeck(cfg(allWild, { cardCounts: { awSwap: 6 } }))).awSwap).toBe(6);
  });
});

describe('validateConfig deck checks (AC-14)', () => {
  it('rejects a deck under 40 cards', () => {
    expect(() => cfg(noMercy, { mode: 'custom', enabledCardTypes: ['n1', 'n2', 'skip'] })).toThrow('40');
  });

  it('rejects a deck without a number card', () => {
    const enabled = ['skip', 'reverse', 'draw2', 'draw4', 'discardAll'];
    expect(() => cfg(noMercy, { mode: 'custom', enabledCardTypes: enabled })).toThrow('number card');
  });

  it('rejects an unknown card type', () => {
    expect(() => cfg(noMercy, { mode: 'custom', enabledCardTypes: ['n1', 'banana'] })).toThrow('banana');
    expect(() => cfg(noMercy, { mode: 'custom', cardCounts: { banana: 2 } })).toThrow('banana');
  });

  it('rejects all wild types in a colored mode and colored types in all wild', () => {
    expect(() => cfg(noMercy, { mode: 'custom', cardCounts: { awSwap: 2 } })).toThrow('awSwap');
    expect(() => cfg(allWild, { cardCounts: { skip: 2 } })).toThrow('skip');
  });
});
