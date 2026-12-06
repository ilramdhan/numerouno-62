// M1-E4-S09: every card face the rules engine can produce resolves to a key that exists in the
// shipped atlas (assets/m1/cards/card_atlas.json), plus the shared back and both coin sides.
// Tests may import runtime rules; the client module under test stays types-only.
import { describe, expect, it } from 'vitest';
import { buildDeck, type RoomConfig } from '@numerouno/rules';
import atlas from '../../../assets/m1/cards/card_atlas.json';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';
import { cardKey, cellOf, type CardFace } from '../../../src/client/scene/cardKeys';

const keys = new Set(atlas.cells.map(c => c.key));
const MODES = { normal, noMercy, expansion, allWild } as unknown as Record<string, RoomConfig>;

/** Every face a mode's deck can show. 7-0 variants are checked in every mode: a custom room may enable 7-0 on any deck. */
function facesFor(config: RoomConfig): CardFace[] {
  const out: CardFace[] = [];
  for (const c of buildDeck(config)) {
    out.push({ type: c.type, color: c.color });
    if (c.type === 'n7') out.push({ type: c.type, color: c.color, variant: 'swap' });
    if (c.type === 'n0') out.push({ type: c.type, color: c.color, variant: 'rotate' });
  }
  return out;
}

describe('card face → atlas key (card_atlas.json)', () => {
  for (const [name, config] of Object.entries(MODES)) {
    it(`maps every face of the ${name} deck to an existing key`, () => {
      const faces = facesFor(config);
      expect(faces.length).toBeGreaterThan(0);
      // cellOf, not the raw key: it carries the wildShuffle → wild fallback until that face has atlas art.
      for (const f of faces) expect(() => cellOf(f), `${JSON.stringify(f)} → ${cardKey(f)}`).not.toThrow();
    });
  }

  it('uses every atlas cell: the decks + back + coins cover all 97 keys, so no variant collapses onto its plain face', () => {
    const used = new Set(Object.values(MODES).flatMap(c => facesFor(c).map(cardKey)));
    for (const k of ['back', 'coinNoMercy', 'coinMercy']) used.add(k);
    used.delete('wildShuffle'); // borrows the wild cell (see cellOf) until it has its own art
    expect([...keys].filter(k => !used.has(k))).toEqual([]);
    expect(used.size).toBe(keys.size);
  });

  it('maps the back and both coin sides', () => {
    for (const f of [{ type: 'back', color: null }, { type: 'coinNoMercy', color: null }, { type: 'coinMercy', color: null }] as const) {
      expect(keys.has(cardKey(f))).toBe(true);
    }
  });

  it('cellOf returns the atlas cell with its uv rect', () => {
    const cell = cellOf({ type: 'n7', color: 'red', variant: 'swap' });
    expect(cell.key).toBe('n7_red_swap');
    expect(cell.uv).toHaveLength(4);
    expect(cellOf({ type: 'back', color: null }).index).toBe(atlas.backIndex);
  });

  it('throws on a face the atlas does not carry', () => {
    expect(() => cellOf({ type: 'n7', color: null } as unknown as CardFace)).toThrow();
  });
});
