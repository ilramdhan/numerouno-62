// GDD §3.1 card catalog and deck builder (AC-1).
import type { RoomConfig } from './config';

/** Engine color ids; the client maps them to suits (art bible). */
export type Color = 'red' | 'yellow' | 'green' | 'blue';
export const COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue'];

/** Index of a card in the canonical deck from `buildDeck`. */
export type CardId = number;

/** One physical card. */
export type Card = { readonly id: CardId; readonly type: CardType; readonly color: Color | null };

/** Static definition of a card type: deck family, default count and effect data. */
export type TypeDef = {
  /** Colored: `count` is per color. Wild: `count` is the total. */
  readonly colored: boolean;
  readonly kind: 'number' | 'action' | 'wild';
  /** Default count (GDD §3.1); overridable per room via `cardCounts`. */
  readonly count: number;
  /** All Wild deck family vs the colored family. */
  readonly allWild?: true;
  /** Penalty the next player draws (stackable when stacking is on). */
  readonly draw?: number;
  /** Seats skipped after the victim/next player. */
  readonly skip?: number;
  /** Flips direction; with 2 players a non-draw reverse acts as a skip. */
  readonly reverse?: true;
  /** All Wild: a chosen opponent draws this many and keeps their turn (EC-18). */
  readonly targetDraw?: number;
  /** All Wild: swap hands with a chosen opponent, before the win check (AC-10). */
  readonly swap?: true;
  /** Expansion 10: the player takes another turn (void on a winning play, EC-17). */
  readonly again?: true;
  /** Wild Discard All: name a color, discard every card of it from your hand. */
  readonly discardColor?: true;
  /** Wild Final Attack: next draws 1 per Action/Wild left in your hand; at `min`+ they draw `mercyLimit` and others draw `others` (EC-15). */
  readonly finalAttack?: { readonly min: number; readonly others: number };
  /** Wild Sudden Death: every survivor draws up to `mercyLimit - 1`; never eliminates (EC-16). */
  readonly fillTo?: true;
  /** Classic Wild Shuffle Hands [GDJ85]: every hand is collected, shuffled and dealt out from the player's left. */
  readonly shuffleHands?: true;
};

type Fx = Pick<TypeDef, 'draw' | 'skip' | 'reverse' | 'targetDraw' | 'swap' | 'again' | 'discardColor' | 'finalAttack' | 'fillTo' | 'shuffleHands'>;

const num = (count: number): TypeDef => ({ colored: true, kind: 'number', count });
const act = (count: number, fx: Fx = {}): TypeDef => ({ colored: true, kind: 'action', count, ...fx });
const wild = (count: number, fx: Fx = {}): TypeDef => ({ colored: false, kind: 'wild', count, ...fx });
const aw = (count: number, fx: Fx = {}): TypeDef => ({ colored: false, kind: 'wild', count, allWild: true, ...fx });

// ponytail: defaults live in code because `rules` may not import data/ (ADR-001);
// hosts tune them through the `cardCounts` knob. Move to an injected table if designers need edits without a build.
/** Every card type the engine knows, in canonical deck order. */
export const CARD_TYPES = {
  n0: num(2), n1: num(2), n2: num(2), n3: num(2), n4: num(2),
  n5: num(2), n6: num(2), n7: num(2), n8: num(2), n9: num(2), n10: { ...num(2), again: true },
  skip: act(3, { skip: 1 }), reverse: act(3, { reverse: true }), draw2: act(3, { draw: 2 }), draw4: act(2, { draw: 4 }),
  skipAll: act(2), discardAll: act(3),
  wild: wild(4), wildDraw4: wild(4, { draw: 4 }), wildShuffle: wild(1, { shuffleHands: true }),
  wildRevDraw4: wild(8, { draw: 4, reverse: true }), wildDraw6: wild(4, { draw: 6 }), wildDraw10: wild(4, { draw: 10 }),
  wildRoulette: wild(8),
  wildDiscardAll: wild(8, { discardColor: true }), wildRevDraw8: wild(4, { draw: 8, reverse: true }),
  wildFinalAttack: wild(2, { finalAttack: { min: 7, others: 5 } }), wildSuddenDeath: wild(2, { fillTo: true }),
  // All Wild counts are [GH] (the official sheet HHL33 prints none) — Open Q1, correct via cardCounts.
  awWild: aw(54), awReverse: aw(14, { reverse: true }), awSkip: aw(14, { skip: 1 }), awSkipTwo: aw(6, { skip: 2 }),
  awDraw2: aw(10, { draw: 2 }), awDraw4: aw(6, { draw: 4 }), awTargetDraw2: aw(4, { targetDraw: 2 }), awSwap: aw(4, { swap: true }),
} as const satisfies Record<string, TypeDef>;

/** A card type id from the catalog. */
export type CardType = keyof typeof CARD_TYPES;

const NO_MERCY: readonly CardType[] = [
  'n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9',
  'skip', 'reverse', 'draw2', 'draw4', 'skipAll', 'discardAll',
  'wildRevDraw4', 'wildDraw6', 'wildDraw10', 'wildRoulette',
];

/**
 * Card types in each mode's deck (GDD §3.1). Custom starts from No Mercy. Normal is the classic 112 deck [GDJ85]
 * without its 3 Wild Customizable cards (no fixed effect), so 109 cards.
 */
export const MODE_TYPES: Record<RoomConfig['mode'], readonly CardType[]> = {
  normal: ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'skip', 'reverse', 'draw2', 'wild', 'wildDraw4', 'wildShuffle'],
  noMercy: NO_MERCY,
  expansion: [...NO_MERCY, 'n10', 'wildDiscardAll', 'wildRevDraw8', 'wildFinalAttack', 'wildSuddenDeath'],
  allWild: ['awWild', 'awReverse', 'awSkip', 'awSkipTwo', 'awDraw2', 'awDraw4', 'awTargetDraw2', 'awSwap'],
  custom: NO_MERCY,
};

/** Normal differs from the catalog defaults: one 0 per color, two of each action per color. */
const MODE_COUNT_OVERRIDES: Partial<Record<RoomConfig['mode'], Partial<Record<CardType, number>>>> = {
  normal: { n0: 1, skip: 2, reverse: 2, draw2: 2 },
};

type DeckInput = Pick<RoomConfig, 'mode' | 'cardCounts' | 'enabledCardTypes'>;

/**
 * Resolves the per-type counts for a config, throwing a RangeError on an unknown type or one
 * from the wrong deck family. Types = (enabledCardTypes ?? mode deck) ∪ keys(cardCounts).
 */
export function deckCounts(config: DeckInput): Map<CardType, number> {
  const isAllWild = config.mode === 'allWild';
  const overrides = config.cardCounts ?? {};
  const types = [...new Set([...(config.enabledCardTypes ?? MODE_TYPES[config.mode]), ...Object.keys(overrides)])];
  const counts = new Map<CardType, number>();
  // Iterate the catalog, not `types`, so deck order never depends on input order (ADR-005).
  for (const t of types) {
    const def: TypeDef | undefined = (CARD_TYPES as Record<string, TypeDef>)[t];
    if (!def) throw new RangeError(`unknown card type ${t}`);
    if (Boolean(def.allWild) !== isAllWild) throw new RangeError(`card type ${t} is not allowed in mode ${config.mode}`);
  }
  for (const t of Object.keys(CARD_TYPES) as CardType[]) {
    if (!types.includes(t)) continue;
    const def: TypeDef = CARD_TYPES[t];
    const n = overrides[t] ?? MODE_COUNT_OVERRIDES[config.mode]?.[t] ?? def.count;
    counts.set(t, def.colored ? n * COLORS.length : n);
  }
  return counts;
}

/** The kind of a card type (number / action / wild). */
export const kindOf = (t: CardType) => CARD_TYPES[t].kind;

/** Builds the unshuffled canonical deck: catalog order, then color, then copy; ids 0..n-1. */
export function buildDeck(config: RoomConfig): Card[] {
  const deck: Card[] = [];
  for (const [type, total] of deckCounts(config)) {
    if (!CARD_TYPES[type].colored) {
      for (let i = 0; i < total; i++) deck.push({ id: deck.length, type, color: null });
      continue;
    }
    for (const color of COLORS) {
      for (let i = 0; i < total / COLORS.length; i++) deck.push({ id: deck.length, type, color });
    }
  }
  return deck;
}
