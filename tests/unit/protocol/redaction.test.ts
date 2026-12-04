// M2-E1-S02 (ADR-004, arch §3): no serialized view or event batch carries a card id the viewer may not know.
// Two checks per step, per viewer (every seat + spectator), over random legal games in all four modes:
// 1. noninterference — reshuffling everything hidden from the viewer leaves its serialized view byte-identical;
// 2. whitelist — every card id in the serialized view + redacted events is public or the viewer's own.
// Ids are canonical (`buildDeck` order ⇒ id reveals face), so hidden ids are as secret as hidden faces.
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { redactEvents, viewFor, type Viewer } from '@numerouno/protocol';
import { applyAction, legalActions, seedRng, shuffle, startRound, validateConfig, type Action, type CardId, type CoinSide, type GameEvent, type GameState } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const MAX_ACTIONS = 3000;
const CARD_KEYS = new Set(['card', 'top', 'cards', 'hand', 'drawn', 'discardTop']);

/** Every card id under a card-bearing key anywhere in a serialized message. */
function cardIds(json: string): number[] {
  const out: number[] = [];
  const walk = (v: unknown, cardKey: boolean): void => {
    if (Array.isArray(v)) v.forEach(x => walk(x, cardKey));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k !== 'config') walk(x, CARD_KEYS.has(k)); }
    else if (cardKey && typeof v === 'number') out.push(v);
  };
  walk(JSON.parse(json), false);
  return out;
}

/** Ids anyone at the table saw face-up in these raw events. */
const publicIds = (events: readonly GameEvent[]): CardId[] => events.flatMap(e =>
  e.type === 'CardPlayed' ? [e.card] : e.type === 'CardsDiscarded' ? [...e.cards] : e.type === 'RoundStarted' ? [e.top] : []);

/** Same state with every card hidden from `viewer` redistributed (sizes kept): opponents' hands, draw pile, discard under the top, out-of-play. */
function reshuffleHidden(s: GameState, viewer: Viewer, seed: number): GameState {
  const hidden = (i: number) => viewer === 'spectator' || i !== viewer;
  const pool = [...s.players.flatMap((p, i) => (hidden(i) ? p.hand : [])), ...s.drawPile, ...s.discardPile.slice(0, -1), ...s.outOfPlay];
  let [mixed] = shuffle(seedRng(seed), pool);
  const take = (n: number) => { const t = mixed.slice(0, n); mixed = mixed.slice(n); return t; };
  const players = s.players.map((p, i) => (hidden(i) ? { ...p, hand: take(p.hand.length) } : p));
  return { ...s, players, drawPile: take(s.drawPile.length), discardPile: [...take(s.discardPile.length - 1), s.discardPile.at(-1)!], outOfPlay: take(s.outOfPlay.length) };
}

/** Throws on the first leak for `viewer` at this step (`before` → `events` → `after`). */
function checkViewer(before: GameState, events: readonly GameEvent[], after: GameState, viewer: Viewer, seed: number) {
  const view = JSON.stringify(viewFor(after, viewer));
  expect(JSON.stringify(viewFor(reshuffleHidden(after, viewer, seed), viewer)), `view leaks hidden cards to ${viewer}`).toBe(view);
  const own = viewer === 'spectator' ? [] : [...before.players[viewer]!.hand, ...after.players[viewer]!.hand,
    ...events.flatMap(e => (e.type === 'CardsDrawn' && e.player === viewer ? e.cards : []))];
  const allowed = new Set([...publicIds(events), ...own, after.discardPile.at(-1)!]);
  for (const id of [...cardIds(view), ...cardIds(JSON.stringify(redactEvents(events, viewer)))]) expect(allowed.has(id), `card ${id} leaked to ${viewer}`).toBe(true);
}

const game = fc.record({
  mode: fc.constantFrom(normal, noMercy, expansion, allWild),
  players: fc.integer({ min: 2, max: 10 }),
  seed: fc.integer(),
  coins: fc.array(fc.constantFrom<CoinSide>('mercy', 'noMercy', null), { minLength: 10, maxLength: 10 }),
  picks: fc.array(fc.nat(), { minLength: 50, maxLength: 300 }),
});

it('no view or redacted event carries a card the viewer may not know (every seat + spectator, every step)', () => {
  let steps = 0;
  fc.assert(fc.property(game, ({ mode, players, seed, coins, picks }) => {
    const config = validateConfig({ ...mode, players });
    let { state, events } = startRound(config, seed, (seed >>> 0) % players, config.coinsEnabled ? coins.slice(0, players) : undefined);
    let before = state;
    const viewers: Viewer[] = [...state.players.keys(), 'spectator'];
    for (let i = 0; ; i++) {
      for (const v of viewers) checkViewer(before, events, state, v, seed ^ i);
      steps++;
      if (state.phase !== 'playing' || i >= MAX_ACTIONS) break;
      // Any seat's legal action (off-turn call/catch included), picked deterministically.
      const options: Action[] = state.players.flatMap((_, p) => legalActions(state, p));
      const r = applyAction(state, options[picks[i % picks.length]! % options.length]!);
      before = state; state = r.state; events = r.events;
    }
  }), { numRuns: 60, seed: 4 });
  expect(steps).toBeGreaterThan(1000);
}, 120_000);

it('the checks catch a leak (unredacted CardsDrawn, unredacted view)', () => {
  // Play the round until someone draws.
  let { state } = startRound(validateConfig({ ...noMercy, players: 3 }), 1, 0), r;
  do { const legal = legalActions(state, state.current); r = applyAction(state, legal.find(a => a.type === 'draw') ?? legal[0]!); state = r.state; }
  while (!r.events.some(e => e.type === 'CardsDrawn'));
  const drawn = r.events.find(e => e.type === 'CardsDrawn')!;
  expect(drawn.type === 'CardsDrawn' && drawn.cards.length).toBeGreaterThan(0);
  const spectatorWire = JSON.stringify(redactEvents(r.events, 'spectator'));
  expect(cardIds(spectatorWire)).not.toEqual(expect.arrayContaining(drawn.type === 'CardsDrawn' ? [...drawn.cards] : []));
  expect(cardIds(JSON.stringify(r.events))).toEqual(expect.arrayContaining(drawn.type === 'CardsDrawn' ? [...drawn.cards] : []));
  // A view that exposed seat 1's hand would differ after reshuffling.
  const opp = r.state.players.findIndex((p, i) => i !== 0 && p.hand.length > 0);
  const leakyOpp = (s: GameState) => JSON.stringify({ ...viewFor(s, 0), opp: s.players[opp]!.hand });
  expect(leakyOpp(reshuffleHidden(r.state, 0, 9))).not.toBe(leakyOpp(r.state));
});

it('spectator sees no hand and no actions; a seat sees only its own hand', () => {
  const { state } = startRound(validateConfig({ ...normal, players: 4 }), 3, 0);
  const spec = viewFor(state, 'spectator');
  expect(spec.hand).toEqual([]);
  expect(spec.legal).toEqual([]);
  expect(spec.players.map(p => p.count)).toEqual(state.players.map(p => p.hand.length));
  expect(viewFor(state, 2).hand).toEqual(state.players[2]!.hand);
  expect(viewFor(state, 2).drawCount).toBe(state.drawPile.length);
});
