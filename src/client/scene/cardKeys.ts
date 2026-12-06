// M1-E4-S09 card face → atlas key mapping, driven by the shipped atlas manifest
// (assets/m1/cards/card_atlas.json). Pure data lookup, no three.js, Node-testable.
// Main-thread rule: @numerouno/rules as types only (tests/unit/offline/host.test.ts guard).
import type { CardType, Color } from '@numerouno/rules';
import atlas from '../../../assets/m1/cards/card_atlas.json';

/** Rule variants with their own face art: 7 with swap arrows, 0 with rotate arrows. */
export type Variant = 'swap' | 'rotate';

/** A face the client can show: an engine card, a coin side, or the shared back. */
export interface CardFace {
  readonly type: CardType | 'back' | 'coinNoMercy' | 'coinMercy';
  readonly color: Color | null;
  readonly variant?: Variant;
}

/** One cell of the shipped atlas: key, grid index and the face-art UV rect (v = 0 at top, flipY = false). */
export interface AtlasCell {
  readonly key: string;
  readonly index: number;
  readonly uv: readonly [number, number, number, number];
}

/** Atlas grid facts straight from the manifest (12×9, 97 cells, back = 96). */
export const CARD_ATLAS = {
  size: atlas.size,
  cols: atlas.cols,
  rows: atlas.rows,
  backIndex: atlas.backIndex,
  cells: atlas.cells as unknown as readonly AtlasCell[],
} as const;

const byKey = new Map(atlas.cells.map(c => [c.key, c as unknown as AtlasCell]));

/**
 * The atlas key of a face: `n7_red`, `n7_red_swap`, `wildDraw4`, `coinMercy`, `back`.
 * Colored faces are `type_color[_variant]`; wilds, coins and the back are the bare type.
 */
export function cardKey(face: CardFace): string {
  return face.color ? `${face.type}_${face.color}${face.variant ? `_${face.variant}` : ''}` : face.type;
}

/** The atlas cell of a face. Throws when the shipped atlas has no such face. */
export function cellOf(face: CardFace): AtlasCell {
  // ponytail: Wild Shuffle Hands has no atlas art yet, so it borrows the plain wild face; drop when the atlas gains `wildShuffle`.
  const cell = byKey.get(cardKey(face)) ?? (cardKey(face) === 'wildShuffle' ? byKey.get('wild') : undefined);
  if (!cell) throw new RangeError(`no atlas cell for ${cardKey(face)} (${JSON.stringify(face)})`);
  return cell;
}
