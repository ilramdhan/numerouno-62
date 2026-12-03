// M1-E2-S08: MERCY call + catch — GDD §3.5; AC-8, AC-9; EC-12.
// The wall-clock half of AC-8 (t >= catchWindowSec) is host-owned (ADR-003): the host refuses late catches,
// so the engine only models "before the next player acts".
import { describe, expect, it } from 'vitest';
import { legalActions } from '@numerouno/rules';
import { run, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';

const hasAction = (s: Parameters<typeof legalActions>[0], player: number, type: string) => legalActions(s, player).some(a => a.type === type);

describe('MERCY call', () => {
  it('is legal off-turn at 2 cards or fewer, never at 3, and only once', () => {
    const { state } = setup(noMercy, { hands: [['n1:red', 'n2:red', 'n3:red'], ['n4:green', 'n5:green'], ['n6:green']], top: 'n5:red' });
    expect(hasAction(state, 0, 'call')).toBe(false);
    expect(legalActions(state, 1)).toEqual([{ type: 'call', player: 1 }]);
    expect(hasAction(state, 2, 'call')).toBe(true);
    const { state: s, events } = run(state, { type: 'call', player: 1 });
    expect([s.players[1]!.called, s.current]).toEqual([true, 0]);
    expect(events).toEqual([{ type: 'MercyCalled', player: 1 }]);
    expect(hasAction(s, 1, 'call')).toBe(false);
  });

  it('calling before playing down to 1 card opens no catch window', () => {
    const { state, id } = setup(noMercy, { hands: [['n1:red', 'n2:blue'], ['n4:green'], ['n6:green']], top: 'n5:red' });
    const s = run(state, { type: 'call', player: 0 }, { type: 'play', player: 0, card: id('n1:red') }).state;
    expect(s.catchWindow).toBeNull();
    expect(hasAction(s, 2, 'catch')).toBe(false);
  });

  it('drawing clears an earlier call', () => {
    const { state } = setup(noMercy, { hands: [['n1:blue', 'n2:blue'], ['n4:green'], ['n6:green']], top: 'n5:red', pile: ['n3:green', 'n8:red'] });
    const s = run(state, { type: 'call', player: 0 }, { type: 'draw', player: 0 }).state;
    expect(s.players[0]!.called).toBe(false);
  });

  it('eliminated players can neither call nor catch', () => {
    const { state, id } = setup(noMercy, { hands: [['n1:red', 'n2:blue'], [], ['n6:green'], ['n7:green']], eliminated: [1], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('n1:red') }).state;
    expect(legalActions(s, 1)).toEqual([]);
  });
});

describe('catching a missed call (AC-8, EC-12)', () => {
  const missed = () => {
    const { state, id } = setup(noMercy, {
      hands: [['n1:red', 'n2:blue'], ['n1:green', 'n9:green', 'n8:green'], ['n6:green', 'n7:yellow', 'n3:yellow']], top: 'n5:red', pile: ['n3:green', 'n4:yellow'],
    });
    return { state: run(state, { type: 'play', player: 0, card: id('n1:red') }).state, id };
  };

  it('playing down to 1 card without calling opens a catch window for every other survivor', () => {
    const { state: s } = missed();
    expect(s.catchWindow).toEqual({ offender: 0 });
    expect(legalActions(s, 2)).toEqual([{ type: 'catch', player: 2 }]);
    expect(hasAction(s, 1, 'catch')).toBe(true);
    expect(hasAction(s, 0, 'catch')).toBe(false);
  });

  it('a catch makes the offender draw callPenalty; the turn does not move', () => {
    const { state: s } = missed();
    const { state: c, events } = run(s, { type: 'catch', player: 2 });
    expect([c.players[0]!.hand.length, c.current, c.catchWindow]).toEqual([3, 1, null]);
    expect(events[0]).toEqual({ type: 'CallCaught', by: 2, offender: 0 });
    expect(events).toContainEqual({ type: 'CardsDrawn', player: 0, cards: [s.drawPile.at(-1), s.drawPile.at(-2)] });
  });

  it('the next player acting closes the window: a later catch is illegal', () => {
    const { state: s, id } = missed();
    const next = run(s, { type: 'play', player: 1, card: id('n1:green', 'hand', 1) }).state;
    expect(next.catchWindow).toBeNull();
    expect(() => run(next, { type: 'catch', player: 2 })).toThrow();
  });

  it('the offender calling late, before any catch, closes the window', () => {
    const { state: s } = missed();
    const c = run(s, { type: 'call', player: 0 }).state;
    expect([c.catchWindow, c.players[0]!.called]).toEqual([null, true]);
    expect(hasAction(c, 2, 'catch')).toBe(false);
  });

  it('callPenalty 0 opens no window', () => {
    const { state, id } = setup(noMercy, { hands: [['n1:red', 'n2:blue'], ['n4:green'], ['n6:green']], top: 'n5:red', extra: { callPenalty: 0 } });
    expect(run(state, { type: 'play', player: 0, card: id('n1:red') }).state.catchWindow).toBeNull();
  });

  it('Discard All straight to 0 wins with no window (AC-9)', () => {
    const { state, id } = setup(noMercy, { hands: [['discardAll:red', 'n1:red'], ['n4:green'], ['n6:green']], top: 'n5:red' });
    const s = run(state, { type: 'play', player: 0, card: id('discardAll:red'), top: id('discardAll:red') }).state;
    expect([s.winner, s.catchWindow]).toEqual([0, null]);
  });
});
