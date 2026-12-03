// M1-E2-S05: mercy elimination — GDD §3.4; AC-4, AC-5; EC-2, EC-3, EC-7, EC-9, EC-13.
import { describe, expect, it } from 'vitest';
import { buildDeck, type GameState } from '@numerouno/rules';
import { numbers, run, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';
import normal from '../../../data/config/modes/normal.json';

const pending = (total: number, lastValue = total) => ({ total, lastValue });
const sizes = (s: GameState) => s.players.map(p => p.hand.length);
const allCards = (s: GameState) =>
  [...s.drawPile, ...s.discardPile, ...s.outOfPlay, ...s.players.flatMap(p => p.hand)].sort((a, b) => a - b);

describe('elimination during a penalty draw', () => {
  it('a player at 23 receiving +6 is out after the 2nd card; 4 stay undrawn; stack is 0 (AC-4, EC-2)', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:green']], top: 'n5:red', current: 1, pending: pending(6), pile: numbers(6),
    });
    const { state: s, events } = run(state, { type: 'draw', player: 1 });
    expect(s.players[1]!.eliminated).toBe(true);
    expect(s.drawPile).toHaveLength(4);
    expect(s.pendingDraw).toBeNull();
    expect(events).toContainEqual({ type: 'CardsDrawn', player: 1, cards: [state.drawPile.at(-1), state.drawPile.at(-2)] });
    expect(events).toContainEqual({ type: 'PlayerEliminated', player: 1 });
    expect(events.some(e => e.type === 'StackResolved')).toBe(false);
  });

  it('play continues with the player after the eliminated one (EC-2)', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:green'], ['n3:green']], top: 'n5:red', current: 1, pending: pending(6), pile: numbers(6),
    });
    const s = run(state, { type: 'draw', player: 1 }).state;
    expect([s.phase, s.current]).toEqual(['playing', 2]);
  });

  it('the eliminated hand goes face-down under the discard top (mercyHandReturns true)', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:green']], top: 'n5:red', current: 1, pending: pending(2), pile: numbers(2),
    });
    const s = run(state, { type: 'draw', player: 1 }).state;
    expect(s.players[1]!.hand).toEqual([]);
    expect(s.discardPile).toHaveLength(26);
    expect(s.discardPile.at(-1)).toBe(state.discardPile.at(-1));
    expect(s.outOfPlay).toEqual([]);
    expect(allCards(s)).toEqual(allCards(state));
  });

  it('with mercyHandReturns false the hand leaves play and the cards are conserved', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:green']], top: 'n5:red', current: 1, pending: pending(2), pile: numbers(2), extra: { mercyHandReturns: false },
    });
    const s = run(state, { type: 'draw', player: 1 }).state;
    expect(s.outOfPlay).toHaveLength(25);
    expect(s.discardPile).toEqual(state.discardPile);
    expect(allCards(s)).toEqual(allCards(state));
  });

  it('a non-stacking penalty also eliminates per drawn card', () => {
    const { state, id } = setup(noMercy, {
      hands: [['draw2:red', 'n1:blue'], numbers(24), ['n2:green']], top: 'n5:red', pile: numbers(2), extra: { stackingMode: 'none' },
    });
    const s = run(state, { type: 'play', player: 0, card: id('draw2:red') }).state;
    expect([s.players[1]!.eliminated, s.drawPile.length, s.current]).toEqual([true, 1, 2]);
  });
});

describe('elimination while drawing until playable', () => {
  it('stops drawing at the limit and passes the turn', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23, ['blue', 'green']), ['n3:green']],
      top: 'n0:red', current: 1, pile: ['n6:yellow', 'n7:yellow', 'n8:red'],
    });
    const { state: s, events } = run(state, { type: 'draw', player: 1 });
    expect(s.players[1]!.eliminated).toBe(true);
    expect(s.drawPile).toHaveLength(1);
    expect([s.drawn, s.current]).toEqual([null, 2]);
    expect(events).toContainEqual({ type: 'PlayerEliminated', player: 1 });
  });
});

describe('round end by elimination (AC-5, EC-13)', () => {
  it('2 players: the first elimination ends the round; the survivor wins', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], numbers(23)], top: 'n5:red', current: 1, pending: pending(4), pile: numbers(4) });
    const { state: s, events } = run(state, { type: 'draw', player: 1 });
    expect([s.phase, s.winner, s.pendingDraw]).toEqual(['roundOver', 0, null]);
    expect(events.at(-1)).toEqual({ type: 'RoundEnded', winner: 0 });
  });

  it('5 players: one elimination leaves the round running', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:green'], ['n3:green'], ['n4:green']], top: 'n5:red', current: 1, pending: pending(4), pile: numbers(4),
    });
    const s = run(state, { type: 'draw', player: 1 }).state;
    expect([s.phase, s.winner]).toEqual(['playing', null]);
    expect(s.players.filter(p => p.eliminated)).toHaveLength(1);
  });

  it('the last survivor wins at once while holding cards; the stack is void (EC-13)', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red', 'n2:red'], numbers(23), []], eliminated: [2], top: 'n5:red', current: 1, pending: pending(10), pile: numbers(10),
    });
    const s = run(state, { type: 'draw', player: 1 }).state;
    expect([s.phase, s.winner, s.pendingDraw, s.players[0]!.hand.length]).toEqual(['roundOver', 0, null, 2]);
  });
});

describe('eliminated seats in turn order', () => {
  it('a draw card aimed past an eliminated seat lands on the next survivor (EC-3)', () => {
    const { state, id } = setup(noMercy, { hands: [['draw2:red', 'n1:blue'], [], ['n2:green'], ['n3:green']], eliminated: [1], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('draw2:red') }).state;
    expect([s.current, s.pendingDraw]).toEqual([2, pending(2)]);
  });

  it('an eliminated seat has no legal actions', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], [], ['n2:green']], eliminated: [1], top: 'n5:red', current: 1 });
    expect(() => run(state, { type: 'pass', player: 1 })).toThrow();
  });

  it('skip everyone with 3 survivors of 4 still returns to the player (EC-9)', () => {
    const { state, id } = setup(noMercy, { hands: [['skipAll:red', 'n1:blue'], ['n2:green'], [], ['n3:green']], eliminated: [2], top: 'n5:red' });
    expect(run(state, { type: 'play', player: 0, card: id('skipAll:red') }).state.current).toBe(0);
  });
});

describe('reshuffle after elimination (EC-7)', () => {
  it('the set-aside hand joins the new draw pile', () => {
    const { state } = setup(noMercy, {
      hands: [['n1:red'], numbers(23), ['n2:blue']], top: 'n5:red', current: 1, pending: pending(2), pile: numbers(2),
    });
    const s1 = run(state, { type: 'draw', player: 1 }).state;
    expect(s1.drawPile).toHaveLength(0);
    const { events } = run(s1, { type: 'draw', player: 2 });
    expect(events[0]).toEqual({ type: 'DeckReshuffled', count: 25 });
  });
});

describe('mercy disabled', () => {
  it('Normal never eliminates, even past the limit', () => {
    const { state, id } = setup(normal, { hands: [['draw2:red', 'n1:blue'], numbers(30), ['n2:green']], top: 'n5:red', pile: numbers(2) });
    const s = run(state, { type: 'play', player: 0, card: id('draw2:red') }).state;
    expect(sizes(s)).toEqual([1, 32, 1]);
    expect(s.players.some(p => p.eliminated)).toBe(false);
  });

  it('a fresh round starts with an empty out-of-play pile and every card accounted for', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], ['n2:green']], top: 'n5:red' });
    expect(state.outOfPlay).toEqual([]);
    expect(buildDeck(state.config).length).toBe(state.cards.length);
  });
});
