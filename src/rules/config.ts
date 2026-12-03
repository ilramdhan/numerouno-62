// GDD §7 RoomConfig + AC-14 validation. Ranges are data; presets live in data/config/modes/.
import { deckCounts, kindOf } from './cards';

type IntKnob = { type: 'int'; min: number; max: number };
type EnumKnob = { type: 'enum'; values: readonly (string | number)[] };
type BoolKnob = { type: 'bool' };

/** Every required knob with its legal range (GDD §7). */
export const KNOBS = {
  mode: { type: 'enum', values: ['normal', 'noMercy', 'expansion', 'allWild', 'custom'] },
  players: { type: 'int', min: 2, max: 10 },
  handSize: { type: 'int', min: 5, max: 10 },
  stackingMode: { type: 'enum', values: ['official', 'house', 'casual', 'none'] },
  mercyEnabled: { type: 'bool' },
  mercyLimit: { type: 'int', min: 15, max: 40 },
  mercyBonus: { type: 'int', min: 0, max: 500 },
  mercyHandReturns: { type: 'bool' },
  sevenZeroEnabled: { type: 'bool' },
  sevenSwapMandatory: { type: 'bool' },
  drawRule: { type: 'enum', values: ['untilPlayable', 'drawOne'] },
  mustPlayDrawn: { type: 'bool' },
  turnTimerSec: { type: 'int', min: 15, max: 180 },
  catchWindowSec: { type: 'int', min: 3, max: 15 },
  callPenalty: { type: 'int', min: 0, max: 10 },
  actionPointValue: { type: 'enum', values: [20, 10] },
  baseTarget: { type: 'int', min: 200, max: 2000 },
  coinsEnabled: { type: 'bool' },
  startCardBehavior: { type: 'enum', values: ['redraw', 'resolve'] },
  revDraw4TwoPlayer: { type: 'enum', values: ['self', 'opponent'] },
  discardAllTop: { type: 'enum', values: ['choose', 'self'] },
  disconnectGraceSec: { type: 'int', min: 10, max: 60 },
} as const satisfies Record<string, IntKnob | EnumKnob | BoolKnob>;

type Knobs = typeof KNOBS;
type KnobValue<K> = K extends { type: 'int' } ? number
  : K extends { type: 'bool' } ? boolean
  : K extends { values: readonly (infer V)[] } ? V : never;

/** Validated, frozen room configuration (GDD §7). */
export type RoomConfig = { readonly [K in keyof Knobs]: KnobValue<Knobs[K]> } & {
  /** Per-card-type count override, 0–12 each. Deck-level checks (total ≥ 40) live in the deck builder. */
  readonly cardCounts?: Readonly<Record<string, number>>;
  /** Card types enabled in Custom; validated against known types by the deck builder. */
  readonly enabledCardTypes?: readonly string[];
};

const OPTIONAL = new Set(['cardCounts', 'enabledCardTypes']);

/** Parses untrusted input into a RoomConfig, throwing a RangeError naming the first bad knob (AC-14). */
export function validateConfig(input: unknown): RoomConfig {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new TypeError('config must be an object');
  const raw = input as Record<string, unknown>;
  const fail = (key: string, why: string): never => { throw new RangeError(`${key}: ${why}`); };

  for (const key of Object.keys(raw)) if (!(key in KNOBS) && !OPTIONAL.has(key)) fail(key, 'unknown knob');

  const out: Record<string, unknown> = {};
  for (const [key, k] of Object.entries(KNOBS) as [string, IntKnob | EnumKnob | BoolKnob][]) {
    const v = raw[key];
    if (v === undefined) fail(key, 'missing');
    if (k.type === 'int' && !(Number.isInteger(v) && (v as number) >= k.min && (v as number) <= k.max)) fail(key, `must be an integer in ${k.min}–${k.max}`);
    if (k.type === 'bool' && typeof v !== 'boolean') fail(key, 'must be a boolean');
    if (k.type === 'enum' && !k.values.includes(v as string)) fail(key, `must be one of ${k.values.join('/')}`);
    out[key] = v;
  }

  if (raw.cardCounts !== undefined) {
    const cc = raw.cardCounts;
    if (typeof cc !== 'object' || cc === null || Array.isArray(cc)) fail('cardCounts', 'must be an object');
    for (const [t, n] of Object.entries(cc as object)) {
      if (!Number.isInteger(n) || n < 0 || n > 12) fail('cardCounts', `${t} must be an integer in 0–12`);
    }
    out.cardCounts = Object.freeze({ ...(cc as object) });
  }
  if (raw.enabledCardTypes !== undefined) {
    const e = raw.enabledCardTypes;
    if (!Array.isArray(e) || !e.every(x => typeof x === 'string')) fail('enabledCardTypes', 'must be a string array');
    out.enabledCardTypes = Object.freeze([...(e as string[])]);
  }
  // Deck-level checks (GDD §7: total ≥ 40, includes a number card unless All Wild).
  const counts = deckCounts(out as DeckConfig);
  let total = 0;
  for (const n of counts.values()) total += n;
  if (total < 40) fail('cardCounts', `deck has ${total} cards, needs at least 40`);
  if (out.mode !== 'allWild' && ![...counts].some(([t, n]) => n > 0 && kindOf(t) === 'number')) {
    fail('enabledCardTypes', 'deck needs at least one number card');
  }
  return Object.freeze(out) as RoomConfig;
}

type DeckConfig = Parameters<typeof deckCounts>[0];
