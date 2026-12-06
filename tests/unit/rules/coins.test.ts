// M1-E2-S10b: Mercy / No Mercy coins (JJB29) — GDD §3.1 Coins, EC-20, §9 defaults accepted 2026-12-03.
import { describe, expect, it } from 'vitest';
import { RULES_VERSION, applyAction, legalActions, replay, startRound } from '@numerouno/rules';
import { cfg, numbers, run, setup, turn } from './fixtures';
import expansion from '../../../data/config/modes/expansion.json';
import noMercy from '../../../data/config/modes/noMercy.json';

const C3 = ['mercy', 'noMercy', null] as const;

describe('coin setup', () => {
  it('startRound takes one side per seat when coinsEnabled', () => {
    expect(startRound(cfg(expansion), 1, 0, [...C3]).state.coins).toEqual(C3);
    expect(startRound(cfg(expansion), 1, 0).state.coins).toEqual([null, null, null]);
  });

  it('rejects coins when disabled or with the wrong seat count', () => {
    expect(() => startRound(cfg(noMercy), 1, 0, [...C3])).toThrow(/coins/);
    expect(() => startRound(cfg(expansion), 1, 0, ['mercy'])).toThrow(/coins/);
  });
});

describe('No Mercy coin (EC-20)', () => {
  const base = { hands: [['wildRevDraw8', 'draw2:red', 'n1:red'], ['n2:green', 'n3:green', 'n4:green'], ['draw4:blue', 'wildDraw6', 'wildRevDraw8']], top: 'n5:red', coins: ['noMercy', 'noMercy', 'noMercy'] as const };

  it('offers a coin variant only for Draw cards', () => {
    const { state, id } = setup(expansion, base);
    const plays = turn(state, 0).filter(a => a.type === 'play');
    expect(plays).toContainEqual({ type: 'play', player: 0, card: id('draw2:red'), coin: true });
    expect(plays.filter(a => a.type === 'play' && a.coin).every(a => a.type === 'play' && [id('wildRevDraw8'), id('draw2:red')].includes(a.card))).toBe(true);
    expect(plays.some(a => a.type === 'play' && a.card === id('n1:red') && a.coin)).toBe(false);
  });

  it('doubles the stack total and the reply threshold [JJB29 "applies even when stacking"]; the coin is spent', () => {
    const { state, id } = setup(expansion, base);
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildRevDraw8'), color: 'red', coin: true });
    expect(s.pendingDraw).toEqual({ total: 16, lastValue: 16 });
    expect(s.coins[0]).toBeNull();
    expect(events).toContainEqual({ type: 'CoinUsed', player: 0, side: 'noMercy' });
    expect(s.current).toBe(2); // reverse: the stack travels the new way
    const replies = turn(s, s.current).filter(a => a.type === 'play').map(a => a.type === 'play' && a.card);
    expect(replies).not.toContain(id('wildRevDraw8', 'hand', 2));
    expect(replies).not.toContain(id('wildDraw6', 'hand', 2));
  });

  it('without stacking, the victim draws double', () => {
    const { state, id } = setup(expansion, { ...base, extra: { stackingMode: 'none' }, pile: numbers(10) });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('draw2:red'), coin: true });
    expect(s.players[1]!.hand).toHaveLength(7);
  });
});

describe('Mercy coin', () => {
  it('on your turn: hand to the bottom of the discard pile, draw handSize fresh, turn continues', () => {
    const { state } = setup(expansion, { hands: [numbers(3), ['n2:green'], ['n3:green']], top: 'n5:red', pile: numbers(10), coins: [...C3] });
    const old = state.players[0]!.hand;
    expect(legalActions(state, 0)).toContainEqual({ type: 'coin', player: 0 });
    expect(legalActions(state, 1)).not.toContainEqual({ type: 'coin', player: 1 });
    const { state: s, events } = run(state, { type: 'coin', player: 0 });
    expect(s.players[0]!.hand).toHaveLength(7);
    expect(s.discardPile.slice(0, 3)).toEqual(old);
    expect([s.current, s.coins[0]]).toEqual([0, null]);
    expect(events).toContainEqual({ type: 'CoinUsed', player: 0, side: 'mercy' });
  });

  it('at the knockout moment it fires instead of elimination; rest of the penalty is void', () => {
    const { state } = setup(expansion, {
      hands: [numbers(2), numbers(23), numbers(5)], top: 'n5:red', pile: numbers(10), coins: ['mercy', 'mercy', null],
      current: 1, pending: { total: 6, lastValue: 6 },
    });
    const { state: s } = run(state, { type: 'draw', player: 1 });
    expect([s.players[1]!.eliminated, s.players[1]!.hand.length, s.coins[1], s.pendingDraw, s.current]).toEqual([false, 7, null, null, 2]);
  });

  it('a direct penalty on the attacker\'s turn is not saved: the Mercy coin is "on your turn" only [JJB29] (D5)', () => {
    const { state, id } = setup(expansion, {
      hands: [['draw2:red', 'n1:red'], numbers(23), numbers(5)], top: 'n5:red', pile: numbers(10), coins: [null, 'mercy', null],
      extra: { stackingMode: 'none' },
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('draw2:red') });
    expect([s.players[1]!.eliminated, s.coins[1], s.current]).toEqual([true, 'mercy', 2]);
  });

  it('a player without a Mercy coin is still knocked out', () => {
    const { state } = setup(expansion, {
      hands: [numbers(2), numbers(23), numbers(5)], top: 'n5:red', pile: numbers(10), coins: ['mercy', 'noMercy', null],
      current: 1, pending: { total: 6, lastValue: 6 },
    });
    expect(run(state, { type: 'draw', player: 1 }).state.players[1]!.eliminated).toBe(true);
  });
});

it('replay carries the coin sides (AC-15)', () => {
  const config = cfg(expansion);
  let { state } = startRound(config, 5, 0, [...C3]);
  const actions = [{ type: 'coin', player: 0 } as const];
  for (const a of actions) state = applyAction(state, a).state;
  expect(replay({ rulesVersion: RULES_VERSION, config, seed: 5, firstPlayer: 0, coins: [...C3], actions }).state).toEqual(state);
});

it('a Mercy coin used after drawing clears the drawn card, so it cannot be played from the discard pile', () => {
  const { state } = setup(expansion, { hands: [['n1:blue', 'n2:blue'], ['n2:green'], ['n3:green']], top: 'n5:red', pile: ['n6:red', ...numbers(10)], coins: ['mercy', null, null] });
  const drew = run(state, { type: 'draw', player: 0 }).state;
  expect(drew.drawn).not.toBeNull();
  const s = run(drew, { type: 'coin', player: 0 }).state;
  expect(s.drawn).toBeNull();
  expect(legalActions(s, 0).some(a => a.type === 'play' && s.discardPile.includes(a.card))).toBe(false);
});
