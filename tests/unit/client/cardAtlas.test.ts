// M1-E4-S02: atlas cell mapping — every card type id maps to a unique, in-bounds UV rect;
// the back has its own cell. Pure layout math, no canvas/three needed.
import { describe, expect, it } from 'vitest';
import { CARD_TYPES, COLORS, type CardType } from '@numerouno/rules';
import { ATLAS, BACK_INDEX, FACES, faceIndex, uvRect } from '../../../src/client/scene/cardAtlas';

describe('card atlas cell mapping (cards.md §5)', () => {
  it('covers every card type in the catalog, per suit for colored types', () => {
    for (const t of Object.keys(CARD_TYPES) as CardType[]) {
      if (CARD_TYPES[t].colored) {
        for (const c of COLORS) expect(faceIndex(t, c)).toBeGreaterThanOrEqual(0);
      } else {
        expect(faceIndex(t, null)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('includes the 7-swap and 0-rotate variant faces (cards.md §2)', () => {
    for (const c of COLORS) {
      expect(faceIndex('n7', c, 'swap')).not.toBe(faceIndex('n7', c));
      expect(faceIndex('n0', c, 'rotate')).not.toBe(faceIndex('n0', c));
    }
  });

  it('gives every face a unique index and the back its own cell', () => {
    const indices = FACES.map((_, i) => i);
    expect(new Set(indices).size).toBe(FACES.length);
    expect(BACK_INDEX).toBeGreaterThanOrEqual(0);
    expect(BACK_INDEX).toBeLessThan(FACES.length);
    // Back is not any face's cell.
    for (const t of Object.keys(CARD_TYPES) as CardType[]) {
      const def = CARD_TYPES[t];
      for (const c of def.colored ? COLORS : [null]) expect(faceIndex(t, c)).not.toBe(BACK_INDEX);
    }
  });

  it('every cell UV rect is in [0,1], non-degenerate, and unique', () => {
    const seen = new Set<string>();
    for (let i = 0; i < FACES.length; i++) {
      const r = uvRect(i);
      expect(r.w).toBeGreaterThan(0);
      expect(r.h).toBeGreaterThan(0);
      expect(r.u).toBeGreaterThanOrEqual(0);
      expect(r.v).toBeGreaterThanOrEqual(0);
      expect(r.u + r.w).toBeLessThanOrEqual(1);
      expect(r.v + r.h).toBeLessThanOrEqual(1);
      const key = `${r.u.toFixed(6)},${r.v.toFixed(6)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('cells keep the 5:7 card aspect in pixels and fit the atlas grid', () => {
    expect(ATLAS.cellW / ATLAS.cellH).toBeCloseTo(5 / 7, 1);
    expect(FACES.length).toBeLessThanOrEqual(ATLAS.cols * ATLAS.rows);
  });

  it('rejects unknown type / wrong family lookups', () => {
    expect(() => faceIndex('nope' as CardType, null)).toThrow();
    expect(() => faceIndex('wild', 'red')).toThrow(); // wilds have no suit cell
    expect(() => faceIndex('n3', null)).toThrow(); // colored needs a suit
  });
});
