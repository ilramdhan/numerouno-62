// M1-E2-S13: property fuzz — random legal games (any seat, incl. off-turn call/catch and coins) to completion.
// Invariants: card conservation, live hands < mercyLimit, every legalActions output applies, replay determinism.
import { it, expect } from 'vitest';
import fc from 'fast-check';
import { santai } from '@numerouno/bots';
import { applyAction, forcedAction, legalActions, replay, startRound, validateConfig, RULES_VERSION, type Action, type CoinSide, type GameEvent, type GameState } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const MAX_ACTIONS = 3000;

/** Throws with a readable message on the first broken invariant. */
function check(s: GameState) {
  const all = [...s.players.flatMap(p => p.hand), ...s.drawPile, ...s.discardPile, ...s.outOfPlay].sort((a, b) => a - b);
  expect(all, 'card conservation').toEqual(s.cards.map(c => c.id));
  if (s.config.mercyEnabled) s.players.forEach((p, i) => {
    if (!p.eliminated) expect(p.hand.length, `seat ${i} hand < mercyLimit`).toBeLessThan(s.config.mercyLimit);
  });
  s.players.forEach((p, i) => {
    const legal = legalActions(s, i);
    if (p.eliminated || s.phase !== 'playing') expect(legal, `seat ${i} has no actions`).toEqual([]);
    for (const a of legal) expect(() => applyAction(s, a), JSON.stringify(a)).not.toThrow();
  });
  // Host timer actions (M2-E3-S02): the forced move is always legal for the seat on turn, and forfeit always applies.
  if (s.phase === 'playing') {
    const f = forcedAction(s, s.current);
    expect(f && legalActions(s, s.current).some(a => JSON.stringify(a) === JSON.stringify(f)), 'forcedAction legal').toBe(true);
    expect(() => applyAction(s, { type: 'forfeit', player: s.current })).not.toThrow();
  }
}

const RARE = new Set(['call', 'catch', 'coin', 'chooseColor']);

/**
 * One random legal action from any seat. Uniform picks rarely shrink a hand to ≤ 2 cards, so:
 * 1 pick in 4 takes call/catch/coin when offered; the rest skip `call` (leaving catch windows open) and prefer plays.
 */
function pick(s: GameState, n: number): Action {
  const options = s.players.flatMap((_, p) => legalActions(s, p));
  const rare = options.filter(a => RARE.has(a.type) || (a.type === 'play' && a.coin));
  const plays = options.filter(a => a.type === 'play');
  const rest = options.filter(a => a.type !== 'call');
  const from = n % 4 === 0 && rare.length ? rare : n % 4 !== 1 && plays.length ? plays : rest.length ? rest : options;
  return from[Math.floor(n / 4) % from.length]!;
}

const game = fc.record({
  mode: fc.constantFrom(['normal', normal], ['noMercy', noMercy], ['expansion', expansion], ['allWild', allWild]),
  players: fc.integer({ min: 2, max: 10 }),
  seed: fc.integer(),
  first: fc.nat(),
  coins: fc.array(fc.constantFrom<CoinSide>('mercy', 'noMercy', null), { minLength: 10, maxLength: 10 }),
  // Random picks over every seat's options; Santai finishes the round once they run out.
  picks: fc.array(fc.nat(), { maxLength: 400, size: 'max' }),
});

it('random legal games keep every invariant and replay identically', () => {
  const seen = new Map<string, number>();
  fc.assert(fc.property(game, ({ mode: [, preset], players, seed, first, coins, picks }) => {
    const config = validateConfig({ ...preset, players });
    const firstPlayer = first % players;
    const seatCoins = config.coinsEnabled ? coins.slice(0, players) : undefined;
    let { state, events } = startRound(config, seed, firstPlayer, seatCoins);
    const actions: Action[] = [];
    for (let i = 0; state.phase === 'playing'; i++) {
      expect(i, 'round ends').toBeLessThan(MAX_ACTIONS);
      check(state);
      const a = i < picks.length ? pick(state, picks[i]!) : santai(legalActions(state, state.current));
      const kind = a.player !== state.current ? `${a.type} off-turn` : a.type === 'play' && a.coin ? 'play+coin' : a.type;
      seen.set(kind, (seen.get(kind) ?? 0) + 1);
      const r = applyAction(state, a);
      state = r.state; events = [...events, ...r.events] as GameEvent[];
      actions.push(a);
    }
    check(state);
    expect(replay({ rulesVersion: RULES_VERSION, config, seed, firstPlayer, coins: seatCoins, actions })).toEqual({ state, events });
  }), { numRuns: 200, seed: 13 });
  // The fuzz must keep reaching the rare paths, or it silently stops testing them.
  for (const k of ['coin', 'play+coin', 'call', 'call off-turn', 'catch off-turn', 'chooseColor']) expect(seen.get(k) ?? 0, k).toBeGreaterThan(0);
}, 120_000);
