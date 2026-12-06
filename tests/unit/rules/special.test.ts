// M1-E2-S06: 7-swap, 0-rotate, Discard All, Skip Everyone — GDD §3.1, §3.4; AC-6, AC-9; EC-8, EC-9, EC-10, EC-11.
import { describe, expect, it } from 'vitest';
import { legalActions, type GameState } from '@numerouno/rules';
import { numbers, run, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';
import normal from '../../../data/config/modes/normal.json';

/** [OM] house rule (Custom only since M4-RULES-01 / D2): the player picks which discarded card ends on top. */
const houseTop = { ...noMercy, discardAllTop: 'choose' };

const sizes = (s: GameState) => s.players.map(p => p.hand.length);
const allCards = (s: GameState) =>
  [...s.drawPile, ...s.discardPile, ...s.outOfPlay, ...s.players.flatMap(p => p.hand)].sort((a, b) => a - b);

describe('7: hand swap', () => {
  it('offers one action per surviving opponent and swaps the hands', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red', 'n1:blue'], ['n2:green', 'n3:green'], ['n4:green']], top: 'n5:red' });
    const sevens = legalActions(state, 0).filter(a => a.type === 'play' && a.card === id('n7:red'));
    expect(sevens).toEqual([
      { type: 'play', player: 0, card: id('n7:red'), target: 1 },
      { type: 'play', player: 0, card: id('n7:red'), target: 2 },
    ]);
    const { state: s, events } = run(state, sevens[0]!);
    expect(s.players[0]!.hand).toEqual(state.players[1]!.hand);
    expect(s.players[1]!.hand).toEqual([id('n1:blue')]);
    expect(s.current).toBe(1);
    expect(events).toContainEqual({ type: 'HandsSwapped', a: 0, b: 1 });
  });

  it('eliminated players are not valid targets (EC-11)', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red', 'n1:blue'], [], ['n4:green']], eliminated: [1], top: 'n5:red' });
    const targets = legalActions(state, 0).flatMap(a => (a.type === 'play' && a.card === id('n7:red') ? [a.target] : []));
    expect(targets).toEqual([2]);
  });

  it('caps the received hand at mercyLimit - 1; the excess goes under the discard top (AC-6)', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red', 'n1:blue'], numbers(30), ['n4:green']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('n7:red'), target: 1 });
    expect(sizes(s)).toEqual([24, 1, 1]);
    expect(s.players.some(p => p.eliminated)).toBe(false);
    expect(s.discardPile.at(-1)).toBe(id('n7:red'));
    expect(s.discardPile).toHaveLength(8);
    expect(allCards(s)).toEqual(allCards(state));
  });

  it('is optional when sevenSwapMandatory is false', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red', extra: { sevenSwapMandatory: false } });
    expect(legalActions(state, 0)).toContainEqual({ type: 'play', player: 0, card: id('n7:red') });
    const s = run(state, { type: 'play', player: 0, card: id('n7:red') }).state;
    expect(sizes(s)).toEqual([1, 1, 1]);
  });

  it('a 7 without a target is illegal when the swap is mandatory', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red' });
    expect(() => run(state, { type: 'play', player: 0, card: id('n7:red') })).toThrow();
  });

  it('is a plain number when sevenZeroEnabled is false (Normal)', () => {
    const { state, id } = setup(normal, { hands: [['n7:red', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red' });
    expect(legalActions(state, 0)).toContainEqual({ type: 'play', player: 0, card: id('n7:red') });
    expect(legalActions(state, 0).some(a => a.type === 'play' && a.target !== undefined)).toBe(false);
  });

  it('a 7 as the last card wins without swapping (EC-8)', () => {
    const { state, id } = setup(noMercy, { hands: [['n7:red'], ['n2:green', 'n3:green'], ['n4:green']], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('n7:red'), target: 1 }).state;
    expect([s.phase, s.winner, ...sizes(s)]).toEqual(['roundOver', 0, 0, 2, 1]);
  });
});

describe('0: hands rotate', () => {
  it('every hand moves one seat in the current direction', () => {
    const { state, id } = setup(noMercy, { hands: [['n0:red', 'n1:blue'], ['n2:green', 'n3:green'], ['n4:green', 'n5:yellow', 'n6:yellow']], top: 'n5:red' });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('n0:red') });
    expect(s.players[1]!.hand).toEqual([id('n1:blue')]);
    expect(s.players[2]!.hand).toEqual(state.players[1]!.hand);
    expect(s.players[0]!.hand).toEqual(state.players[2]!.hand);
    expect(s.current).toBe(1);
    expect(events).toContainEqual({ type: 'HandsRotated', direction: 1 });
  });

  it('follows a reversed direction', () => {
    const { state, id } = setup(noMercy, { hands: [['n0:red', 'n1:blue'], ['n2:green'], ['n4:green', 'n5:yellow']], top: 'n5:red', direction: -1 });
    const s = run(state, { type: 'play', player: 0, card: id('n0:red') }).state;
    expect(s.players[2]!.hand).toEqual([id('n1:blue')]);
    expect(s.players[1]!.hand).toEqual(state.players[2]!.hand);
  });

  it('skips eliminated seats (EC-11)', () => {
    const { state, id } = setup(noMercy, { hands: [['n0:red', 'n1:blue'], [], ['n4:green', 'n5:yellow']], eliminated: [1], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('n0:red') }).state;
    expect([s.players[1]!.hand, s.players[2]!.hand, s.players[0]!.hand]).toEqual([[], [id('n1:blue')], state.players[2]!.hand]);
  });

  it('caps received hands at mercyLimit - 1 (AC-6)', () => {
    const { state, id } = setup(noMercy, { hands: [['n0:red', 'n1:blue'], ['n2:green'], numbers(26)], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('n0:red') }).state;
    expect(sizes(s)).toEqual([24, 1, 1]);
    expect(allCards(s)).toEqual(allCards(state));
  });
});

describe('Discard All', () => {
  it('discards every card of its color; the chosen card ends on top and its effect fires (EC-10)', () => {
    const { state, id } = setup(houseTop, {
      hands: [['discardAll:red', 'n3:red', 'draw2:red', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red', pile: numbers(2),
    });
    const tops = legalActions(state, 0).flatMap(a => (a.type === 'play' && a.card === id('discardAll:red') ? [a.top] : []));
    expect(tops.sort()).toEqual([id('discardAll:red'), id('n3:red'), id('draw2:red')].sort());
    const { state: s } = run(state, { type: 'play', player: 0, card: id('discardAll:red'), top: id('draw2:red') });
    expect(s.players[0]!.hand).toEqual([id('n1:blue')]);
    expect(s.discardPile.at(-1)).toBe(id('draw2:red'));
    expect(s.discardPile).toHaveLength(4);
    expect([s.current, s.pendingDraw]).toEqual([1, { total: 2, lastValue: 2 }]);
  });

  it('a chosen 7 on top needs a target and swaps', () => {
    const { state, id } = setup(houseTop, { hands: [['discardAll:red', 'n7:red', 'n1:blue'], ['n2:green', 'n3:green'], ['n4:green']], top: 'n5:red' });
    expect(legalActions(state, 0)).toContainEqual({ type: 'play', player: 0, card: id('discardAll:red'), top: id('n7:red'), target: 2 });
    const s = run(state, { type: 'play', player: 0, card: id('discardAll:red'), top: id('n7:red'), target: 1 }).state;
    expect(s.players[0]!.hand).toEqual(state.players[1]!.hand);
  });

  it('official [HWV18 extras go under the Discard All]: it stays on top and nothing else fires', () => {
    const { state, id } = setup(noMercy, {
      hands: [['discardAll:red', 'draw2:red', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red',
    });
    expect(legalActions(state, 0)).toContainEqual({ type: 'play', player: 0, card: id('discardAll:red') });
    const s = run(state, { type: 'play', player: 0, card: id('discardAll:red') }).state;
    expect([s.discardPile.at(-1), s.pendingDraw, s.current, s.players[0]!.hand]).toEqual([id('discardAll:red'), null, 1, [id('n1:blue')]]);
  });

  it('emptying the hand wins the round and no effect fires (AC-9, EC-10)', () => {
    const { state, id } = setup(houseTop, { hands: [['discardAll:red', 'draw2:red'], ['n2:green'], ['n4:green']], top: 'n5:red' });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('discardAll:red'), top: id('draw2:red') });
    expect([s.phase, s.winner, s.pendingDraw]).toEqual(['roundOver', 0, null]);
    expect(events.at(-1)).toEqual({ type: 'RoundEnded', winner: 0 });
  });

  it('holding only the Discard All: play it and win (EC-10)', () => {
    const { state, id } = setup(houseTop, { hands: [['discardAll:red'], ['n2:green'], ['n4:green']], top: 'n5:red' });
    expect(run(state, { type: 'play', player: 0, card: id('discardAll:red'), top: id('discardAll:red') }).state.winner).toBe(0);
  });
});

describe('Skip Everyone', () => {
  it('with 2 players it acts as a skip: the player goes again (EC-9)', () => {
    const { state, id } = setup(noMercy, { hands: [['skipAll:red', 'n1:blue'], ['n2:green']], top: 'n5:red' });
    expect(run(state, { type: 'play', player: 0, card: id('skipAll:red') }).state.current).toBe(0);
  });
});
