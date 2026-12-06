// M1-E3-S03 Kejam tier (ADR-008): Lihai heuristics + determinized one-rotation lookahead + soft hand inference.
import { applyAction, cardPoints, legalActions, seedRng, shuffle, type Action, type CardId, type CardType, type Color, type GameEvent, type GameState, type RngState } from '@numerouno/rules';
import { lihai, lihaiScores } from './lihai';

/** Tunable search knobs (ADR-008). */
const KEJAM = {
  samples: 8, minSamples: 3, budget: 1000,
  win: 1e6, eliminated: -1e6, lost: -5e5,
  count: 10, points: 1, danger: 200,
} as const;

/** Most `applyAction` calls one decision may make (ADR-008 §6). */
export const KEJAM_BUDGET = KEJAM.budget;

/** A seat drew with no pending stack: at that moment it held no wild, no `color` and no `type` card. `free` = cards it has drawn since. */
export type NoMatch = { readonly color: Color | null; readonly type: CardType; readonly free: number };
/**
 * Public inference facts per seat; plain data, never mutated. One per round (ponytail: discarded at round end, ADR-008).
 * The host makes it with `kejamMemory` and folds every applied action into it with `kejamObserve`.
 */
export type KejamMemory = { readonly noMatch: readonly (NoMatch | null)[] };

/** What seat `me` may see (ADR-008 §1). Replaced by ADR-004's PlayerView in M2-E1-S02. */
export type KejamView = Omit<GameState, 'rng' | 'players' | 'drawPile' | 'drawn'> & {
  readonly me: number;
  readonly hand: readonly CardId[];
  readonly players: readonly { readonly count: number; readonly eliminated: boolean; readonly called: boolean }[];
  readonly drawCount: number;
  /** The drawn card, only when it is in `me`'s hand. */
  readonly drawn: CardId | null;
};

export const kejamMemory = (players: number): KejamMemory => ({ noMatch: Array.from({ length: players }, () => null) });

/** Folds one applied action (`before` = the state it was applied to, `events` = its events) into the memory. Reads only public facts. */
export function kejamObserve(memo: KejamMemory, before: GameState, action: Action, events: readonly GameEvent[]): KejamMemory {
  const facts = [...memo.noMatch];
  const turnDraw = action.type === 'draw' && !before.pendingDraw && before.drawn === null && before.config.mode !== 'allWild';
  let first = true;
  for (const e of events) {
    if (e.type === 'CardsDrawn') {
      // Only the count of drawn cards is used, never their ids (they are private to the drawer).
      facts[e.player] = turnDraw && first && e.player === action.player
        ? { color: before.activeColor, type: before.cards[before.discardPile.at(-1)!]!.type, free: e.cards.length }
        : null;
      if (e.player === action.player) first = false;
    } else if (e.type === 'PlayerEliminated') facts[e.player] = null;
    else if (e.type === 'HandsSwapped') [facts[e.a], facts[e.b]] = [facts[e.b]!, facts[e.a]!];
    else if (e.type === 'HandsRotated') {
      const alive = before.players.flatMap((p, i) => (p.eliminated ? [] : [i])), old = alive.map(i => facts[i]!);
      alive.forEach((seat, k) => { facts[seat] = old[(k - e.direction + alive.length) % alive.length]!; });
    }
  }
  return { noMatch: facts };
}

/** Public information for seat `me`: no opponent hand, no draw-pile order, no RNG. */
export function observe(s: GameState, me: number): KejamView {
  const { rng: _r, players, drawPile, drawn, ...pub } = s;
  return {
    ...pub, me, hand: players[me]!.hand, drawCount: drawPile.length, drawn: s.current === me ? drawn : null,
    players: players.map(p => ({ count: p.hand.length, eliminated: p.eliminated, called: p.called })),
  };
}

/**
 * One full state consistent with `view`: unseen cards dealt to opponents (counts kept), the rest as the draw pile.
 * A seat with a NoMatch fact gets only non-matching cards except for its `free` ones; when too few exist the fact is dropped for this sample.
 */
export function determinize(view: KejamView, memo: KejamMemory | undefined, rng: RngState): GameState {
  const { me, hand, drawCount: _d, players, ...pub } = view;
  const seen = new Set<CardId>([...hand, ...view.discardPile, ...view.outOfPlay]);
  let pool: CardId[];
  [pool, rng] = shuffle(rng, view.cards.map(c => c.id).filter(id => !seen.has(id)));
  const hands: CardId[][] = players.map((_, i) => (i === me ? [...hand] : []));
  const fact = (i: number) => memo?.noMatch[i] ?? null;
  const order = players.map((_, i) => i).filter(i => i !== me).sort((a, b) => Number(!fact(a)) - Number(!fact(b)));
  for (const i of order) {
    const f = fact(i), count = players[i]!.count, free = f ? Math.min(f.free, count) : count;
    if (f) {
      const ok = (id: CardId) => { const c = view.cards[id]!; return c.color !== null && c.color !== f.color && c.type !== f.type; };
      for (let k = 0; k < pool.length && hands[i]!.length < count - free;) if (ok(pool[k]!)) hands[i]!.push(...pool.splice(k, 1)); else k++;
    }
    hands[i]!.push(...pool.splice(0, count - hands[i]!.length)); // free cards, or the soft fallback
  }
  return { ...pub, rng, drawPile: pool, players: players.map((p, i) => ({ hand: hands[i]!, eliminated: p.eliminated, called: p.called })) };
}

/** Higher is better for `me` at the end of a simulated rotation (ADR-008 §5; finite so the mean never hits ∞ − ∞). */
function evaluate(s: GameState, me: number): number {
  if (s.players[me]!.eliminated) return KEJAM.eliminated;
  if (s.phase === 'roundOver') return s.winner === me ? KEJAM.win : KEJAM.lost;
  const value = (h: readonly CardId[]) => KEJAM.count * h.length + KEJAM.points * h.reduce((t, id) => t + cardPoints(s.cards[id]!, s.config), 0);
  const mine = s.players[me]!.hand, strongest = Math.min(...s.players.flatMap((p, i) => (i === me || p.eliminated ? [] : [value(p.hand)])));
  const danger = s.config.mercyEnabled ? KEJAM.danger / Math.max(1, s.config.mercyLimit - mine.length) : 0;
  return strongest - value(mine) - danger;
}

const isTurn = (a: Action) => a.type === 'play' || a.type === 'draw' || a.type === 'pass' || a.type === 'coin' || a.type === 'chooseColor';

/**
 * Kejam: calls MERCY first; off turn it catches like Lihai. On its turn it scores each candidate by the mean over K
 * determinized samples of one simulated table rotation (opponents play Lihai), capped at KEJAM_BUDGET applyAction calls.
 * `legal` must be `legalActions(state, seat)`; the seat is `legal[0].player`. Only public parts of `state` are read
 * (via `observe`). Same state, memory and `seed` ⇒ same action; no Math.random.
 */
export function kejam(state: GameState, legal: readonly Action[], seed: number, memo?: KejamMemory): Action {
  const turn = legal.filter(isTurn);
  if (legal.some(a => a.type === 'call') || turn.length === 0) return lihai(state, legal);
  if (turn.length === 1) return turn[0]!;
  const me = turn[0]!.player, view = observe(state, me);
  const lihaiOrder = lihaiScores(state, turn);
  let cands = turn.map((a, i) => ({ a, h: lihaiOrder[i]! })).sort((x, y) => y.h - x.h).map(c => c.a); // stable: Lihai ties keep legal order
  // Budget (ADR-008 §6): lower K first, then prune candidates to Lihai's top N.
  const perSim = view.players.filter(p => !p.eliminated).length + 2;
  let k = Math.min(KEJAM.samples, Math.floor(KEJAM.budget / (cands.length * perSim)));
  if (k < KEJAM.minSamples) { k = KEJAM.minSamples; cands = cands.slice(0, Math.max(1, Math.floor(KEJAM.budget / (k * perSim)))); }
  const cap = Math.floor(KEJAM.budget / (k * cands.length)); // hard per-simulation step cap keeps the total ≤ budget

  const total = cands.map(() => 0);
  for (let j = 0; j < k; j++) {
    const world = determinize(view, memo, seedRng((seed + Math.imul(j, 0x9e3779b9)) >>> 0));
    cands.forEach((a, c) => {
      let s = applyAction(world, a).state;
      // ponytail: opponents are Lihai and only the seat to move acts (no off-turn call/catch races). Upgrade: mixed opponent model (ADR-008).
      // ponytail: depth is one rotation; Kejam's own forced follow-up (a drawn card) is played by Lihai. Upgrade: deeper search if budget allows.
      for (let n = 1; n < cap && s.phase === 'playing' && !s.players[me]!.eliminated && (s.current !== me || s.drawn !== null); n++) {
        s = applyAction(s, lihai(s, legalActions(s, s.current))).state;
      }
      total[c]! += evaluate(s, me);
    });
  }
  let best = 0;
  for (let c = 1; c < cands.length; c++) if (total[c]! > total[best]!) best = c;
  return cands[best]!;
}
