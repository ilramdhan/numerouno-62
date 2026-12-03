// M1-E2-S03 core reducer (ADR-003): startRound + applyAction fold, legalActions is the one truth.
import { CARD_TYPES, buildDeck, type Card, type CardId, type Color, type TypeDef, COLORS } from './cards';
import type { RoomConfig } from './config';
import { seedRng, shuffle, type RngState } from './rng';

/** One seat. */
export type PlayerState = {
  readonly hand: readonly CardId[];
  readonly eliminated: boolean;
  /** Called MERCY while holding ≤ 2 cards; cleared once the hand grows past 2 (GDD §3.5). */
  readonly called: boolean;
};

/** Full authoritative round state. Plain JSON; never mutated by the engine. */
export type GameState = {
  readonly config: RoomConfig;
  /** Canonical deck; `cards[id]` looks a card up. */
  readonly cards: readonly Card[];
  readonly rng: RngState;
  readonly phase: 'playing' | 'roundOver';
  readonly players: readonly PlayerState[];
  readonly current: number;
  readonly direction: 1 | -1;
  /** Top of pile = last element. */
  readonly drawPile: readonly CardId[];
  /** Top card = last element. */
  readonly discardPile: readonly CardId[];
  /** Eliminated hands set aside for the round when `mercyHandReturns` is false. */
  readonly outOfPlay: readonly CardId[];
  /** Color in play; null in All Wild. */
  readonly activeColor: Color | null;
  /** Draw stack waiting on `current` (stacking modes only). */
  readonly pendingDraw: { readonly total: number; readonly lastValue: number } | null;
  /** Card drawn this turn that is now the only one the current player may play. */
  readonly drawn: CardId | null;
  /**
   * Open after a player drops to 1 card without calling; closes on the next turn action (play/draw/pass)
   * by anyone. The wall-clock limit (`catchWindowSec`) is enforced by the host, not here (ADR-003).
   */
  readonly catchWindow: { readonly offender: number } | null;
  readonly winner: number | null;
  /** Applied-action count (ADR-003). */
  readonly seq: number;
};

/**
 * Player intents. Wild cards in colored modes need `color`; a 7 (swap on) and All Wild Targeted Draw / Forced Swap need `target`;
 * Discard All with `discardAllTop: 'choose'` names the discarded card that ends on `top`;
 * Wild Discard All names the color to `discard`.
 */
export type Action =
  | { readonly type: 'play'; readonly player: number; readonly card: CardId; readonly color?: Color; readonly top?: CardId; readonly target?: number; readonly discard?: Color }
  | { readonly type: 'draw'; readonly player: number }
  | { readonly type: 'pass'; readonly player: number }
  /** Off-turn legal: announce MERCY at ≤ 2 cards. */
  | { readonly type: 'call'; readonly player: number }
  /** Off-turn legal: catch the open window's offender. */
  | { readonly type: 'catch'; readonly player: number };

/** Facts for animation and logs (derived, never persisted as truth — ADR-003). */
export type GameEvent =
  | { readonly type: 'RoundStarted'; readonly firstPlayer: number; readonly top: CardId }
  | { readonly type: 'CardPlayed'; readonly player: number; readonly card: CardId; readonly color?: Color }
  | { readonly type: 'CardsDiscarded'; readonly player: number; readonly cards: readonly CardId[] }
  | { readonly type: 'HandsSwapped'; readonly a: number; readonly b: number }
  | { readonly type: 'HandsRotated'; readonly direction: 1 | -1 }
  | { readonly type: 'CardsDrawn'; readonly player: number; readonly cards: readonly CardId[] }
  | { readonly type: 'StackGrew'; readonly total: number }
  | { readonly type: 'StackResolved'; readonly player: number; readonly total: number }
  | { readonly type: 'TurnChanged'; readonly player: number }
  | { readonly type: 'PlayerEliminated'; readonly player: number }
  | { readonly type: 'MercyCalled'; readonly player: number }
  | { readonly type: 'CallCaught'; readonly by: number; readonly offender: number }
  | { readonly type: 'DeckReshuffled'; readonly count: number }
  | { readonly type: 'RoundEnded'; readonly winner: number };

type Result = { state: GameState; events: GameEvent[] };
type Draft = { -readonly [K in keyof GameState]: GameState[K] } & { players: { hand: CardId[]; eliminated: boolean; called: boolean }[]; drawPile: CardId[]; discardPile: CardId[]; outOfPlay: CardId[] };

const isNumber = (c: Card) => CARD_TYPES[c.type].kind === 'number';

/** Deals a new round from a validated config and a host-drawn seed (ADR-005). */
export function startRound(config: RoomConfig, seed: number, firstPlayer: number): Result {
  if (!Number.isInteger(firstPlayer) || firstPlayer < 0 || firstPlayer >= config.players) throw new RangeError(`firstPlayer ${firstPlayer}`);
  const cards = buildDeck(config);
  let [pile, rng] = shuffle(seedRng(seed), cards.map(c => c.id));
  const players = Array.from({ length: config.players }, () => ({ hand: [] as CardId[], eliminated: false, called: false }));
  for (let r = 0; r < config.handSize; r++) for (const p of players) p.hand.push(pile.pop()!);
  // Start card (GDD §3.6, `redraw`): actions/wilds go to the bottom until a number shows.
  // All Wild has no numbers: the first card stands and its effect is ignored.
  // ponytail: `startCardBehavior: 'resolve'` and Normal's [std] resolve rule are not implemented; add with the effects they resolve (S04–S07).
  let top = pile.pop()!;
  if (config.mode !== 'allWild') while (!isNumber(cards[top]!)) { pile.unshift(top); top = pile.pop()!; }
  const state: GameState = {
    config, cards, rng, phase: 'playing', players, current: firstPlayer, direction: 1,
    drawPile: pile, discardPile: [top], outOfPlay: [], activeColor: cards[top]!.color, pendingDraw: null, drawn: null, catchWindow: null, winner: null, seq: 0,
  };
  return { state, events: [{ type: 'RoundStarted', firstPlayer, top }] };
}

/** Every action `player` may take now: turn actions for the current player, plus off-turn call/catch for anyone alive. */
export function legalActions(state: GameState, player: number): Action[] {
  const me = state.players[player];
  if (state.phase !== 'playing' || !me || me.eliminated) return [];
  const extra: Action[] = [];
  if (!me.called && me.hand.length <= 2) extra.push({ type: 'call', player });
  if (state.catchWindow && state.catchWindow.offender !== player) extra.push({ type: 'catch', player });
  return player === state.current ? [...turnActions(state, player), ...extra] : extra;
}

function turnActions(state: GameState, player: number): Action[] {
  if (state.pendingDraw) return [...state.players[player]!.hand.flatMap(id => stackPlaysFor(state, player, id)), { type: 'draw', player }];
  const hand = state.players[player]!.hand;
  const candidates = state.drawn !== null ? [state.drawn] : hand;
  const plays = candidates.flatMap(id => playsFor(state, player, id));
  if (state.drawn !== null) return state.config.mustPlayDrawn ? plays : [...plays, { type: 'pass', player }];
  const canDraw = state.drawPile.length > 0 || state.discardPile.length > 1;
  const voluntary = state.config.mode === 'allWild';
  if (canDraw && (voluntary || plays.length === 0)) return [...plays, { type: 'draw', player }];
  return plays.length ? plays : [{ type: 'pass', player }];
}

function playsFor(state: GameState, player: number, id: CardId): Action[] {
  const card = state.cards[id]!;
  if (state.config.mode === 'allWild') {
    const def = CARD_TYPES[card.type] as { targetDraw?: number; swap?: true }, base: Action = { type: 'play', player, card: id };
    return def.targetDraw || def.swap ? targets(state, player, base) : [base];
  }
  const top = state.cards[state.discardPile.at(-1)!]!;
  if (card.color === null) {
    // Normal's Wild Draw 4: only without a card of the active color (GDD §3.1).
    if (card.type === 'wildDraw4' && state.players[player]!.hand.some(h => state.cards[h]!.color === state.activeColor)) return [];
    const plays: Action[] = COLORS.map(color => ({ type: 'play', player, card: id, color }));
    return CARD_TYPES[card.type].discardColor ? COLORS.flatMap(discard => plays.map(a => ({ ...a, discard }))) : plays;
  }
  if (card.color !== state.activeColor && card.type !== top.type) return [];
  return choices(state, player, id);
}

/** Expands a legal colored play into its Discard All top choices and 7-swap targets. */
function choices(state: GameState, player: number, id: CardId): Action[] {
  const card = state.cards[id]!, { config } = state;
  const base: Action = { type: 'play', player, card: id };
  const tops: (CardId | undefined)[] = card.type === 'discardAll' && config.discardAllTop === 'choose'
    ? state.players[player]!.hand.filter(h => state.cards[h]!.color === card.color)
    : [undefined];
  return tops.flatMap(top => {
    const a = top === undefined ? base : { ...base, top };
    if (!config.sevenZeroEnabled || state.cards[top ?? id]!.type !== 'n7') return [a];
    const t = targets(state, player, a);
    return config.sevenSwapMandatory ? t : [a, ...t];
  });
}

/** `a` once per surviving opponent, as its `target`. */
const targets = (state: GameState, player: number, a: Action): Action[] =>
  state.players.flatMap((p, i) => (i === player || p.eliminated ? [] : [{ ...a, target: i }]));

/** Legal replies onto a pending draw (GDD §3.3). Color is ignored; Roulette has no `draw`, so it never stacks. */
function stackPlaysFor(state: GameState, player: number, id: CardId): Action[] {
  const card = state.cards[id]!, value = (CARD_TYPES[card.type] as { draw?: number }).draw;
  if (!value) return [];
  const mode = state.config.stackingMode, last = state.pendingDraw!.lastValue;
  const ok = mode === 'casual' || value >= last || (mode === 'house' && card.color === null);
  if (!ok) return [];
  return card.color === null ? COLORS.map(color => ({ type: 'play', player, card: id, color })) : [{ type: 'play', player, card: id }];
}

const sameAction =(a: Action, b: Action) =>
  a.type === b.type && a.player === b.player && (a.type !== 'play' || (b.type === 'play' && a.card === b.card && a.color === b.color && a.top === b.top && a.target === b.target && a.discard === b.discard));

/** Applies one action; throws on any action not in `legalActions`. Never mutates `state`. */
export function applyAction(state: GameState, action: Action): Result {
  if (!legalActions(state, action.player).some(a => sameAction(a, action))) throw new Error(`illegal action ${JSON.stringify(action)}`);
  const s: Draft = {
    ...state, players: state.players.map(p => ({ ...p, hand: [...p.hand] })),
    drawPile: [...state.drawPile], discardPile: [...state.discardPile], outOfPlay: [...state.outOfPlay], seq: state.seq + 1,
  };
  const events: GameEvent[] = [];
  if (action.type === 'call') callMercy(s, action.player, events);
  else if (action.type === 'catch') catchCall(s, action.player, events);
  else {
    s.catchWindow = null; // any turn action ends the previous catch window (EC-12)
    if (action.type === 'play') play(s, action, events);
    else if (action.type === 'draw') drawTurn(s, events);
    else endTurn(s, 1, events);
  }
  for (const p of s.players) if (p.hand.length > 2) p.called = false;
  return { state: s, events };
}

function callMercy(s: Draft, player: number, events: GameEvent[]) {
  s.players[player]!.called = true;
  if (s.catchWindow?.offender === player) s.catchWindow = null;
  events.push({ type: 'MercyCalled', player });
}

/** The offender draws `callPenalty` (mercy-checked per card); turn order is unchanged. */
function catchCall(s: Draft, by: number, events: GameEvent[]) {
  const { offender } = s.catchWindow!;
  s.catchWindow = null;
  events.push({ type: 'CallCaught', by, offender });
  if (drawInto(s, offender, s.config.callPenalty, events) && s.phase === 'playing' && s.current === offender) endTurn(s, 1, events);
}

function play(s: Draft, a: Extract<Action, { type: 'play' }>, events: GameEvent[]) {
  const me = s.players[a.player]!;
  me.hand.splice(me.hand.indexOf(a.card), 1);
  s.drawn = null;
  const played = s.cards[a.card]!;
  s.activeColor = s.config.mode === 'allWild' ? null : (a.color ?? played.color);
  events.push(a.color ? { type: 'CardPlayed', player: a.player, card: a.card, color: a.color } : { type: 'CardPlayed', player: a.player, card: a.card });
  // Discard All (EC-10): every card of its color leaves with it; the chosen one lands on top and is the one whose effect fires.
  let fx = a.card;
  if (played.type === 'discardAll') {
    const rest = me.hand.filter(h => s.cards[h]!.color === played.color);
    me.hand = me.hand.filter(h => !rest.includes(h));
    fx = a.top ?? a.card;
    s.discardPile.push(...[a.card, ...rest].filter(c => c !== fx));
    if (rest.length) events.push({ type: 'CardsDiscarded', player: a.player, cards: rest });
  }
  if (a.discard) {
    const gone = me.hand.filter(h => s.cards[h]!.color === a.discard);
    me.hand = me.hand.filter(h => !gone.includes(h));
    s.discardPile.push(...gone);
    if (gone.length) events.push({ type: 'CardsDiscarded', player: a.player, cards: gone });
  }
  s.discardPile.push(fx);
  const card = s.cards[fx]!, def: TypeDef = CARD_TYPES[card.type];
  // AC-10: Forced Swap resolves before the win check, so a last-card swap hands the win to the target.
  if (def.swap) swapHands(s, a.player, a.target!, events);
  if (me.hand.length === 1 && !me.called && s.config.callPenalty > 0) s.catchWindow = { offender: a.player };
  const winner = s.players.findIndex(p => !p.eliminated && p.hand.length === 0);
  if (winner >= 0) { // EC-8: the winning card's effect never executes
    s.phase = 'roundOver'; s.winner = winner; s.pendingDraw = null;
    events.push({ type: 'RoundEnded', winner });
    return;
  }
  if (def.targetDraw) { // EC-18: the target draws but turn order is unchanged
    if (drawInto(s, a.target!, def.targetDraw, events) && s.phase !== 'playing') return;
    return endTurn(s, 1, events);
  }
  if (def.reverse) s.direction = s.direction === 1 ? -1 : 1;
  const twoLeft = s.players.filter(p => !p.eliminated).length === 2;
  if (def.draw) {
    // EC-5: with 2 players a reverse-draw lands on its player unless the knob sends it across.
    const self = Boolean(def.reverse) && twoLeft && s.config.revDraw4TwoPlayer === 'self';
    if (s.config.stackingMode !== 'none') {
      s.pendingDraw = { total: (s.pendingDraw?.total ?? 0) + def.draw, lastValue: def.draw };
      events.push({ type: 'StackGrew', total: s.pendingDraw.total });
      return endTurn(s, self ? 0 : 1, events);
    }
    const victim = self ? s.current : seatAfter(s, s.current, 1);
    if (drawInto(s, victim, def.draw, events)) return s.phase === 'playing' ? endTurn(s, 1, events) : undefined;
    return endTurn(s, self ? 1 : 2, events);
  }
  if (card.type === 'skipAll' || def.again) return endTurn(s, 0, events);
  if (def.finalAttack) return finalAttack(s, def.finalAttack, events);
  if (def.fillTo) {
    for (const [i, p] of s.players.entries()) {
      const n = s.config.mercyLimit - 1 - p.hand.length;
      if (!p.eliminated && n > 0) drawInto(s, i, n, events);
    }
    return endTurn(s, 1, events);
  }
  if (card.type === 'wildRoulette') {
    // Next player draws until the chosen color shows; wilds (color null) never match (EC-6, AC-7).
    const victim = seatAfter(s, s.current, 1), color = s.activeColor;
    if (drawInto(s, victim, Infinity, events, id => s.cards[id]!.color === color)) return s.phase === 'playing' ? endTurn(s, 1, events) : undefined;
    return endTurn(s, 2, events);
  }
  if (s.config.sevenZeroEnabled && card.type === 'n7' && a.target !== undefined) swapHands(s, a.player, a.target, events);
  if (s.config.sevenZeroEnabled && card.type === 'n0') rotateHands(s, events);
  endTurn(s, 1 + (def.skip ?? (def.reverse && twoLeft ? 1 : 0)), events);
}

/** Wild Final Attack (EC-15): counts Action/Wild cards left in the attacker's hand. */
function finalAttack(s: Draft, fa: NonNullable<TypeDef['finalAttack']>, events: GameEvent[]) {
  const n = s.players[s.current]!.hand.filter(h => CARD_TYPES[s.cards[h]!.type].kind !== 'number').length;
  const victim = seatAfter(s, s.current, 1);
  const out = drawInto(s, victim, n >= fa.min ? s.config.mercyLimit : n, events);
  if (n >= fa.min) for (const [i, p] of s.players.entries()) {
    if (s.phase === 'playing' && i !== s.current && i !== victim && !p.eliminated) drawInto(s, i, fa.others, events);
  }
  if (s.phase === 'playing') endTurn(s, out ? 1 : 2, events);
}

function drawTurn(s: Draft, events: GameEvent[]) {
  if (s.pendingDraw) {
    const { total } = s.pendingDraw;
    if (drawInto(s, s.current, total, events)) return s.phase === 'playing' ? endTurn(s, 1, events) : undefined;
    s.pendingDraw = null;
    events.push({ type: 'StackResolved', player: s.current, total });
    return endTurn(s, 1, events);
  }
  const once = s.config.mode === 'allWild' || s.config.drawRule === 'drawOne';
  const got: CardId[] = [];
  let playable: CardId | null = null;
  while (playable === null && (got.length === 0 || !once)) {
    const id = takeTop(s, events);
    if (id === null) break;
    got.push(id);
    s.players[s.current]!.hand.push(id);
    if (atLimit(s, s.current)) {
      events.push({ type: 'CardsDrawn', player: s.current, cards: got });
      eliminate(s, s.current, events);
      return s.phase === 'playing' ? endTurn(s, 1, events) : undefined;
    }
    if (playsFor(s, s.current, id).length) playable = id;
  }
  events.push({ type: 'CardsDrawn', player: s.current, cards: got });
  if (playable === null) return endTurn(s, 1, events);
  s.drawn = playable;
}

/**
 * Moves `n` cards (or as many as exist, or until `stop` matches a drawn card) from the pile into a hand,
 * checking the mercy limit after each card (GDD §3.4). Returns true when the player was eliminated (rest undrawn).
 */
function drawInto(s: Draft, player: number, n: number, events: GameEvent[], stop?: (id: CardId) => boolean): boolean {
  const got: CardId[] = [];
  const hand = s.players[player]!.hand;
  let out = false;
  for (let i = 0; i < n && !out; i++) {
    const id = takeTop(s, events);
    if (id === null) break;
    got.push(id);
    hand.push(id);
    out = atLimit(s, player);
    if (stop?.(id)) break;
  }
  events.push({ type: 'CardsDrawn', player, cards: got });
  if (out) eliminate(s, player, events);
  return out;
}

const atLimit = (s: Draft, player: number) => s.config.mercyEnabled && s.players[player]!.hand.length >= s.config.mercyLimit;

/** 7: two hands trade places, each capped (GDD §3.4). */
function swapHands(s: Draft, a: number, b: number, events: GameEvent[]) {
  const pa = s.players[a]!, pb = s.players[b]!;
  [pa.hand, pb.hand] = [pb.hand, pa.hand];
  cap(s, a); cap(s, b);
  events.push({ type: 'HandsSwapped', a, b });
}

/** 0: every surviving hand moves one surviving seat in the current direction (EC-11). */
function rotateHands(s: Draft, events: GameEvent[]) {
  const alive = s.players.flatMap((p, i) => (p.eliminated ? [] : [i]));
  const hands = alive.map(i => s.players[i]!.hand);
  alive.forEach((seat, k) => { s.players[seat]!.hand = hands[(k - s.direction + alive.length) % alive.length]!; });
  alive.forEach(seat => cap(s, seat));
  events.push({ type: 'HandsRotated', direction: s.direction });
}

/** A swap or rotation never eliminates: cards past `mercyLimit - 1` go under the discard top (AC-6). */
function cap(s: Draft, player: number) {
  const hand = s.players[player]!.hand, max = s.config.mercyLimit - 1;
  if (s.config.mercyEnabled && hand.length > max) underTop(s, hand.splice(max));
}

const underTop = (s: Draft, cards: CardId[]) => s.discardPile.splice(s.discardPile.length - 1, 0, ...cards);

/** Mercy elimination: hand set aside, stack void, round over when one survivor is left (AC-4, AC-5, EC-13). */
function eliminate(s: Draft, player: number, events: GameEvent[]) {
  const p = s.players[player]!;
  if (s.config.mercyHandReturns) underTop(s, p.hand);
  else s.outOfPlay.push(...p.hand);
  p.hand = [];
  p.eliminated = true;
  s.pendingDraw = null;
  s.drawn = null;
  events.push({ type: 'PlayerEliminated', player });
  const alive = s.players.flatMap((q, i) => (q.eliminated ? [] : [i]));
  if (alive.length === 1) {
    s.phase = 'roundOver'; s.winner = alive[0]!;
    events.push({ type: 'RoundEnded', winner: s.winner });
  }
}

/** Pops the draw pile, reshuffling the discards under the top card when empty. */
function takeTop(s: Draft, events: GameEvent[]): CardId | null {
  if (s.drawPile.length === 0) {
    if (s.discardPile.length < 2) return null;
    const top = s.discardPile.pop()!;
    [s.drawPile, s.rng] = shuffle(s.rng, s.discardPile);
    s.discardPile = [top];
    events.push({ type: 'DeckReshuffled', count: s.drawPile.length });
  }
  return s.drawPile.pop()!;
}

/** Next non-eliminated seat `steps` moves from `from` in the current direction. */
function seatAfter(s: Draft, from: number, steps: number): number {
  const n = s.players.length;
  let seat = from;
  for (let i = 0; i < steps; i++) {
    do seat = (seat + s.direction + n) % n; while (s.players[seat]!.eliminated);
  }
  return seat;
}

function endTurn(s: Draft, steps: number, events: GameEvent[]) {
  s.drawn = null;
  s.current = seatAfter(s, s.current, steps);
  events.push({ type: 'TurnChanged', player: s.current });
}
