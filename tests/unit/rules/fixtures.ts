// Shared rules-test helpers: hand-crafted states, deep freeze, action runner.
import { applyAction, legalActions, startRound, validateConfig, type Action, type CardId, type GameEvent, type GameState } from '@numerouno/rules';

/** Validated config from a preset, 3 players unless overridden. */
export const cfg = (p: object, extra: object = {}) => validateConfig({ ...p, players: 3, ...extra });

/** Deep-freezes a state so any mutation by the engine throws (ESM is strict mode). */
export function freeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); }
  return o;
}

type SetupOpts = {
  hands: string[][];
  top: string;
  /** pile[0] is drawn first. */
  pile?: string[];
  current?: number;
  direction?: 1 | -1;
  extra?: object;
  activeColor?: string;
  pending?: GameState['pendingDraw'];
  /** Seats already mercy-eliminated (their hand spec should be []). */
  eliminated?: number[];
  /** Coin side per seat (S10b); needs `coinsEnabled`. */
  coins?: GameState['coins'];
};

/**
 * Builds a hand-crafted state. Specs are 'type' or 'type:color' (e.g. 'n5:red', 'wildDraw6').
 * Each spec takes a distinct physical card from the canonical deck.
 */
export function setup(preset: object, o: SetupOpts) {
  const config = cfg(preset, { players: o.hands.length, ...o.extra });
  const base = startRound(config, 1, 0).state;
  const used = new Set<CardId>();
  const take = (spec: string): CardId => {
    const [type, color] = spec.split(':');
    const card = base.cards.find(c => !used.has(c.id) && c.type === type && (color === undefined || c.color === color));
    if (!card) throw new Error(`no card left for ${spec}`);
    used.add(card.id);
    return card.id;
  };
  // Exact specs ('type:color') claim their cards before generic ones, so fillers never steal them.
  const specs = [o.top, ...(o.pile ?? []), ...o.hands.flat()];
  const ids = new Map<number, CardId>();
  for (const exact of [true, false]) specs.forEach((spec, i) => { if (spec.includes(':') === exact) ids.set(i, take(spec)); });
  let next = 0;
  const claim = () => ids.get(next++)!;
  const top = claim();
  const drawPile = (o.pile ?? []).map(claim).reverse();
  const players = o.hands.map((h, i) => ({ hand: h.map(claim), eliminated: o.eliminated?.includes(i) ?? false, called: false }));
  const topCard = base.cards[top]!;
  const state: GameState = {
    ...base, players, drawPile, discardPile: [top], current: o.current ?? 0, direction: o.direction ?? 1,
    activeColor: (o.activeColor as GameState['activeColor']) ?? topCard.color, pendingDraw: o.pending ?? null, drawn: null,
    coins: o.coins ?? base.coins,
  };
  const id = (spec: string, from: 'hand' | 'pile' = 'hand', who = 0) => {
    const [type, color] = spec.split(':');
    const ids = from === 'hand' ? state.players[who]!.hand : state.drawPile;
    const found = ids.find(i => state.cards[i]!.type === type && (color === undefined || state.cards[i]!.color === color));
    if (found === undefined) throw new Error(`${spec} not in ${from}`);
    return found;
  };
  return { state: freeze(state), id };
}

/** Folds actions over a state, freezing each result. */
export const run = (state: GameState, ...actions: Action[]) => {
  let s = state;
  const events: GameEvent[] = [];
  for (const a of actions) { const r = applyAction(s, a); s = freeze(r.state); events.push(...r.events); }
  return { state: s, events };
};

/** `n` number-card specs (n1..n9 cycling) for filler hands and piles; optional color cycle. */
export const numbers = (n: number, colors?: readonly string[]) =>
  Array.from({ length: n }, (_, i) => `n${1 + (i % 9)}${colors ? `:${colors[i % colors.length]}` : ''}`);

/** Turn actions only (play/draw/pass) — drops the off-turn call/catch that S08 adds. */
export const turn = (s: GameState, player: number) => legalActions(s, player).filter(a => a.type !== 'call' && a.type !== 'catch');
