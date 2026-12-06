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
  /** Eliminated by `forfeit` (turn timeouts), not by the mercy limit: worth no `mercyBonus` (scoring.ts). */
  readonly forfeited?: true;
};

/** Coin side declared at game start (GDD §3.1 Coins). */
export type CoinSide = 'mercy' | 'noMercy' | null;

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
  /** Unspent coin side per seat (JJB29); null = none or spent. The host carries it across rounds (once per game). */
  readonly coins: readonly CoinSide[];
  readonly winner: number | null;
  /**
   * A choice that blocks the turn: Color Roulette's victim names the color [HWV18 "The next player chooses a color."].
   * `player` is `current`; only `chooseColor` (plus off-turn call/catch) is legal until it resolves.
   */
  readonly pendingChoice: { readonly kind: 'rouletteColor'; readonly player: number } | null;
  /** Applied-action count (ADR-003). */
  readonly seq: number;
};

/**
 * Player intents. Wild cards in colored modes need `color`; a 7 (swap on) and All Wild Targeted Draw / Forced Swap need `target`;
 * Discard All with `discardAllTop: 'choose'` names the discarded card that ends on `top`;
 * Wild Discard All names the color to `discard`. Color Roulette is played with no `color`: the victim names it.
 */
export type Action =
  | { readonly type: 'play'; readonly player: number; readonly card: CardId; readonly color?: Color; readonly top?: CardId; readonly target?: number; readonly discard?: Color; readonly coin?: true }
  | { readonly type: 'draw'; readonly player: number }
  | { readonly type: 'pass'; readonly player: number }
  /** On your turn, Mercy coin: hand to the bottom of the discard pile, draw `handSize`. */
  | { readonly type: 'coin'; readonly player: number }
  /** Answers `pendingChoice` (Color Roulette victim). */
  | { readonly type: 'chooseColor'; readonly player: number; readonly color: Color }
  /** Off-turn legal: announce MERCY at ≤ 2 cards. */
  | { readonly type: 'call'; readonly player: number }
  /** Off-turn legal: catch the open window's offender. */
  | { readonly type: 'catch'; readonly player: number }
  /**
   * Host-issued (arch §4 timers), never in `legalActions` and never accepted from a client; logged like any action so
   * replay stays exact (ADR-003). `forfeit`: the current seat is eliminated after consecutive turn timeouts.
   * `closeCatch`: the catch window on offender `player` expired.
   */
  | { readonly type: 'forfeit'; readonly player: number }
  | { readonly type: 'closeCatch'; readonly player: number };

/** Facts for animation and logs (derived, never persisted as truth — ADR-003). */
export type GameEvent =
  | { readonly type: 'RoundStarted'; readonly firstPlayer: number; readonly top: CardId }
  | { readonly type: 'CardPlayed'; readonly player: number; readonly card: CardId; readonly color?: Color }
  | { readonly type: 'CardsDiscarded'; readonly player: number; readonly cards: readonly CardId[] }
  | { readonly type: 'HandsSwapped'; readonly a: number; readonly b: number }
  | { readonly type: 'HandsRotated'; readonly direction: 1 | -1 }
  | { readonly type: 'HandsShuffled'; readonly player: number }
  | { readonly type: 'ColorChosen'; readonly player: number; readonly color: Color }
  | { readonly type: 'CardsDrawn'; readonly player: number; readonly cards: readonly CardId[] }
  | { readonly type: 'StackGrew'; readonly total: number }
  | { readonly type: 'StackResolved'; readonly player: number; readonly total: number }
  | { readonly type: 'TurnChanged'; readonly player: number }
  | { readonly type: 'PlayerEliminated'; readonly player: number }
  | { readonly type: 'MercyCalled'; readonly player: number }
  | { readonly type: 'CallCaught'; readonly by: number; readonly offender: number }
  | { readonly type: 'CoinUsed'; readonly player: number; readonly side: 'mercy' | 'noMercy' }
  | { readonly type: 'DeckReshuffled'; readonly count: number }
  | { readonly type: 'RoundEnded'; readonly winner: number };

type Result = { state: GameState; events: GameEvent[] };
type Draft = { -readonly [K in keyof GameState]: GameState[K] } & { players: { hand: CardId[]; eliminated: boolean; called: boolean; forfeited?: true }[]; drawPile: CardId[]; discardPile: CardId[]; outOfPlay: CardId[]; coins: CoinSide[] };

const isNumber = (c: Card) => CARD_TYPES[c.type].kind === 'number';

/** Deals a new round from a validated config and a host-drawn seed (ADR-005). */
export function startRound(config: RoomConfig, seed: number, firstPlayer: number, coins?: readonly CoinSide[]): Result {
  if (!Number.isInteger(firstPlayer) || firstPlayer < 0 || firstPlayer >= config.players) throw new RangeError(`firstPlayer ${firstPlayer}`);
  if (coins && (!config.coinsEnabled || coins.length !== config.players || !coins.every(c => c === null || c === 'mercy' || c === 'noMercy'))) {
    throw new RangeError('coins: needs coinsEnabled and one mercy/noMercy/null per seat');
  }
  const cards = buildDeck(config);
  let [pile, rng] = shuffle(seedRng(seed), cards.map(c => c.id));
  const players = Array.from({ length: config.players }, () => ({ hand: [] as CardId[], eliminated: false, called: false }));
  for (let r = 0; r < config.handSize; r++) for (const p of players) p.hand.push(pile.pop()!);
  // Start card (GDD §3.6, `redraw`): actions/wilds go to the bottom until a number shows.
  // All Wild has no numbers: the first card stands and its effect is ignored.
  // Classic [W2087 2021] also ignores an action start card and flips again, so Normal shares `redraw'.
  // ponytail: `startCardBehavior: 'resolve'` is not implemented; add with the effects it resolves.
  let top = pile.pop()!;
  if (config.mode !== 'allWild') while (!isNumber(cards[top]!)) { pile.unshift(top); top = pile.pop()!; }
  const state: GameState = {
    config, cards, rng, phase: 'playing', players, current: firstPlayer, direction: 1,
    drawPile: pile, discardPile: [top], outOfPlay: [], activeColor: cards[top]!.color, pendingDraw: null, drawn: null, catchWindow: null, coins: coins ? [...coins] : players.map(() => null), winner: null, pendingChoice: null, seq: 0,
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

/**
 * Auto-play for a timed-out turn (arch §4), or null when `seat` is not the one to move: accept the stack / draw, else
 * pass, else the first legal play (e.g. a drawn card under `mustPlayDrawn`) with wild color and Wild Discard All color
 * = the hand's most-held color (ties: COLORS order). Never a coin. A draw can leave a card to play, so the host
 * applies it again while the same turn lasts.
 */
export function forcedAction(state: GameState, seat: number): Action | null {
  if (state.phase !== 'playing' || seat !== state.current) return null;
  const legal = baseTurnActions(state, seat);
  if (state.pendingChoice) return legal.find(a => a.type === 'chooseColor' && a.color === mostHeld(state, seat)) ?? null;
  const quiet = legal.find(a => a.type === 'draw') ?? legal.find(a => a.type === 'pass');
  if (quiet) return quiet;
  const c = mostHeld(state, seat);
  return legal.find(a => a.type === 'play' && (a.color ?? c) === c && (a.discard ?? c) === c) ?? legal[0] ?? null;
}

/** The color `seat` holds most of (ties: COLORS order). */
function mostHeld(state: GameState, seat: number): Color {
  const hand = state.players[seat]!.hand;
  const counts = COLORS.map(c => hand.filter(h => state.cards[h]!.color === c).length);
  return COLORS[counts.indexOf(Math.max(...counts))]!;
}

function turnActions(state: GameState, player: number): Action[] {
  if (state.pendingChoice) return baseTurnActions(state, player);
  const mercy: Action[] = state.coins[player] === 'mercy' ? [{ type: 'coin', player }] : [];
  const coin = (a: Action[]) => (state.coins[player] === 'noMercy' ? a.flatMap(p => (p.type === 'play' && draws(state, p.card) ? [p, { ...p, coin: true as const }] : [p])) : a);
  return [...coin(baseTurnActions(state, player)), ...mercy];
}

const draws = (state: GameState, id: CardId) => Boolean(CARD_TYPES[state.cards[id]!.type].draw);

function baseTurnActions(state: GameState, player: number): Action[] {
  if (state.pendingChoice) return COLORS.map(color => ({ type: 'chooseColor', player, color }));
  if (state.pendingDraw) return [...state.players[player]!.hand.flatMap(id => stackPlaysFor(state, player, id)), { type: 'draw', player }];
  const hand = state.players[player]!.hand;
  const candidates = state.drawn !== null ? [state.drawn] : hand;
  const plays = candidates.flatMap(id => playsFor(state, player, id));
  if (state.drawn !== null) return state.config.mustPlayDrawn ? plays : [...plays, { type: 'pass', player }];
  const canDraw = state.drawPile.length > 0 || state.discardPile.length > 1;
  // Voluntary draw with a playable card: All Wild [HHL33] and the classic draw-one rule [W2087].
  const voluntary = state.config.mode === 'allWild' || state.config.drawRule === 'drawOne';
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
    if (card.type === 'wildRoulette') return [{ type: 'play', player, card: id }]; // the victim names the color (D1)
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
  a.type === b.type && a.player === b.player && (a.type !== 'chooseColor' || (b.type === 'chooseColor' && a.color === b.color)) && (a.type !== 'play' || (b.type === 'play' && a.card === b.card && a.color === b.color && a.top === b.top && a.target === b.target && a.discard === b.discard && a.coin === b.coin));

/** Applies one action; throws on any action not in `legalActions`. Never mutates `state`. */
export function applyAction(state: GameState, action: Action): Result {
  const host = action.type === 'forfeit' ? state.phase === 'playing' && action.player === state.current
    : action.type === 'closeCatch' ? state.phase === 'playing' && state.catchWindow?.offender === action.player : null;
  if (host === false || (host === null && !legalActions(state, action.player).some(a => sameAction(a, action)))) throw new Error(`illegal action ${JSON.stringify(action)}`);
  const s: Draft = {
    ...state, players: state.players.map(p => ({ ...p, hand: [...p.hand] })),
    drawPile: [...state.drawPile], discardPile: [...state.discardPile], outOfPlay: [...state.outOfPlay], coins: [...state.coins], seq: state.seq + 1,
  };
  const events: GameEvent[] = [];
  if (action.type === 'call') callMercy(s, action.player, events);
  else if (action.type === 'catch') catchCall(s, action.player, events);
  else if (action.type === 'coin') mercyCoin(s, action.player, events);
  else if (action.type === 'closeCatch') s.catchWindow = null;
  else if (action.type === 'chooseColor') roulette(s, action.color, events); // the player's catch window stays open
  else {
    s.catchWindow = null; // any turn action ends the previous catch window (EC-12)
    if (action.type === 'play') play(s, action, events);
    else if (action.type === 'draw') drawTurn(s, events);
    else if (action.type === 'forfeit') {
      s.players[action.player]!.forfeited = true;
      eliminate(s, action.player, events); // same as a mercy knockout: hand set aside, stack void
      if (s.phase === 'playing') endTurn(s, 1, events);
    } else endTurn(s, 1, events);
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
  if (played.type !== 'wildRoulette') s.activeColor = s.config.mode === 'allWild' ? null : (a.color ?? played.color);
  if (a.coin) spendCoin(s, a.player, events);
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
    const amount = a.coin ? def.draw * 2 : def.draw; // EC-20 [JJB29]: "the new value of the penalty applies even when stacking"
    // EC-5: with 2 players a reverse-draw lands on its player unless the knob sends it across.
    const self = Boolean(def.reverse) && twoLeft && s.config.revDraw4TwoPlayer === 'self';
    if (s.config.stackingMode !== 'none') {
      s.pendingDraw = { total: (s.pendingDraw?.total ?? 0) + amount, lastValue: amount };
      events.push({ type: 'StackGrew', total: s.pendingDraw.total });
      return endTurn(s, self ? 0 : 1, events);
    }
    const victim = self ? s.current : seatAfter(s, s.current, 1);
    if (drawInto(s, victim, amount, events)) return s.phase === 'playing' ? endTurn(s, 1, events) : undefined;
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
  if (card.type === 'wildRoulette') { // the victim names the color first (`chooseColor`), then draws (D1)
    endTurn(s, 1, events);
    s.pendingChoice = { kind: 'rouletteColor', player: s.current };
    return;
  }
  if (def.shuffleHands) return shuffleHands(s, events);
  if (s.config.sevenZeroEnabled && card.type === 'n7' && a.target !== undefined) swapHands(s, a.player, a.target, events);
  if (s.config.sevenZeroEnabled && card.type === 'n0') rotateHands(s, events);
  endTurn(s, 1 + (def.skip ?? (def.reverse && twoLeft ? 1 : 0)), events);
}

/** Roulette victim (= current) named `color`: draws until it shows, keeps all, loses the turn; wilds never match (EC-6, AC-7). */
function roulette(s: Draft, color: Color, events: GameEvent[]) {
  s.pendingChoice = null;
  s.activeColor = color;
  events.push({ type: 'ColorChosen', player: s.current, color });
  drawInto(s, s.current, Infinity, events, id => s.cards[id]!.color === color);
  if (s.phase === 'playing') endTurn(s, 1, events);
}

/** Wild Shuffle Hands [GDJ85]: collect every surviving hand, shuffle (seeded), deal one at a time from the next seat on. */
function shuffleHands(s: Draft, events: GameEvent[]) {
  const alive = s.players.flatMap((p, i) => (p.eliminated ? [] : [i]));
  let all: CardId[];
  [all, s.rng] = shuffle(s.rng, alive.flatMap(i => s.players[i]!.hand));
  for (const i of alive) s.players[i]!.hand = [];
  let seat = s.current;
  for (const id of all) { seat = seatAfter(s, seat, 1); s.players[seat]!.hand.push(id); }
  alive.forEach(i => cap(s, i));
  events.push({ type: 'HandsShuffled', player: s.current });
  endTurn(s, 1, events);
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
      knockout(s, s.current, events);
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
  return out && knockout(s, player, events);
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

/**
 * The mercy limit was hit. On the player's own turn [JJB29 Mercy coin: "on your turn"] a Mercy coin fires instead of
 * elimination (GDD §9 default); either way the
 * rest of the draw and any stack are void. Returns true only when the player was eliminated; a saved
 * player is treated as having drawn normally, so callers still skip their turn.
 * ponytail: the coin fires automatically — declining it is never better in practice. Add a reaction
 * pause (accept/coin) if playtests want the choice.
 */
function knockout(s: Draft, player: number, events: GameEvent[]): boolean {
  if (s.coins[player] !== 'mercy' || player !== s.current) { eliminate(s, player, events); return true; }
  mercyCoin(s, player, events);
  s.pendingDraw = null; s.drawn = null;
  return false;
}

function spendCoin(s: Draft, player: number, events: GameEvent[]) {
  events.push({ type: 'CoinUsed', player, side: s.coins[player]! });
  s.coins[player] = null;
}

/** Mercy coin: whole hand to the BOTTOM of the discard pile, draw `handSize` fresh. */
function mercyCoin(s: Draft, player: number, events: GameEvent[]) {
  spendCoin(s, player, events);
  const p = s.players[player]!;
  s.discardPile.unshift(...p.hand);
  p.hand = [];
  s.drawn = null; // a drawn card left with the hand; it must not stay playable
  const got: CardId[] = [];
  for (let i = 0; i < s.config.handSize; i++) {
    const id = takeTop(s, events);
    if (id === null) break;
    got.push(id); p.hand.push(id);
  }
  events.push({ type: 'CardsDrawn', player, cards: got });
}

/** Mercy elimination: hand set aside, stack void, round over when one survivor is left (AC-4, AC-5, EC-13). */
function eliminate(s: Draft, player: number, events: GameEvent[]) {
  const p = s.players[player]!;
  if (s.config.mercyHandReturns) underTop(s, p.hand);
  else s.outOfPlay.push(...p.hand);
  p.hand = [];
  p.eliminated = true;
  s.pendingDraw = null;
  s.drawn = null;
  if (s.pendingChoice?.player === player) s.pendingChoice = null;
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
