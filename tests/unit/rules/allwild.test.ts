// M1-E2-S09: All Wild — GDD §3.1 (All Wild table), §3.2; AC-10; EC-8, EC-18.
import { describe, expect, it } from 'vitest';
import { legalActions, type GameState } from '@numerouno/rules';
import { run, setup, turn } from './fixtures';
import allWild from '../../../data/config/modes/allWild.json';

const sizes = (s: GameState) => s.players.map(p => p.hand.length);
const playsOf = (s: GameState, p: number, card: number) => legalActions(s, p).filter(a => a.type === 'play' && a.card === card);
const four = (first: string[]) => [first, ['awWild', 'awWild'], ['awWild', 'awWild'], ['awWild', 'awWild']];

describe('Wild Targeted Draw Two', () => {
  it('offers one play per surviving opponent', () => {
    const { state, id } = setup(allWild, { hands: [['awTargetDraw2', 'awWild'], ['awWild'], [], ['awWild']], eliminated: [2], top: 'awWild' });
    expect(playsOf(state, 0, id('awTargetDraw2'))).toEqual([
      { type: 'play', player: 0, card: id('awTargetDraw2'), target: 1 },
      { type: 'play', player: 0, card: id('awTargetDraw2'), target: 3 },
    ]);
  });

  it('target draws 2 and turn order is unchanged (EC-18)', () => {
    const { state, id } = setup(allWild, { hands: four(['awTargetDraw2', 'awWild']), top: 'awWild', pile: ['awSkip', 'awReverse'] });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('awTargetDraw2'), target: 2 });
    expect(sizes(s)).toEqual([1, 2, 4, 2]);
    expect(s.current).toBe(1);
    expect(s.pendingDraw).toBeNull();
    expect(events).toContainEqual({ type: 'CardsDrawn', player: 2, cards: [id('awSkip', 'pile'), id('awReverse', 'pile')] });
  });

  it('targeting the next player does not cost them their turn (EC-18)', () => {
    const { state, id } = setup(allWild, { hands: four(['awTargetDraw2', 'awWild']), top: 'awWild', pile: ['awSkip', 'awReverse'] });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('awTargetDraw2'), target: 1 });
    expect(sizes(s)).toEqual([1, 4, 2, 2]);
    expect(s.current).toBe(1);
  });
});

describe('Wild Forced Swap', () => {
  it('must name a target: one play per opponent, none without', () => {
    const { state, id } = setup(allWild, { hands: [['awSwap', 'awWild'], ['awWild'], ['awWild']], top: 'awWild' });
    expect(playsOf(state, 0, id('awSwap'))).toEqual([
      { type: 'play', player: 0, card: id('awSwap'), target: 1 },
      { type: 'play', player: 0, card: id('awSwap'), target: 2 },
    ]);
  });

  it('swaps hands with the target and passes the turn', () => {
    const { state, id } = setup(allWild, { hands: [['awSwap', 'awWild'], ['awSkip', 'awSkip', 'awSkip'], ['awWild']], top: 'awWild' });
    const mine = id('awWild'), theirs = state.players[1]!.hand;
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('awSwap'), target: 1 });
    expect(s.players[0]!.hand).toEqual(theirs);
    expect(s.players[1]!.hand).toEqual([mine]);
    expect(s.current).toBe(1);
    expect(events).toContainEqual({ type: 'HandsSwapped', a: 0, b: 1 });
  });

  it('as the last card, the swap resolves and the target wins (AC-10)', () => {
    const { state, id } = setup(allWild, { hands: [['awSwap'], ['awWild', 'awSkip'], ['awWild']], top: 'awWild' });
    const theirs = state.players[1]!.hand;
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('awSwap'), target: 1 });
    expect(s.players[0]!.hand).toEqual(theirs);
    expect(s.players[1]!.hand).toEqual([]);
    expect([s.phase, s.winner]).toEqual(['roundOver', 1]);
    expect(events).toContainEqual({ type: 'RoundEnded', winner: 1 });
  });
});

describe('last card effects (EC-8)', () => {
  it.each(['awDraw2', 'awDraw4', 'awSkipTwo', 'awTargetDraw2'])('%s as the last card wins with no effect', type => {
    const { state } = setup(allWild, { hands: [[type], ['awWild'], ['awWild']], top: 'awWild', pile: ['awSkip', 'awSkip', 'awSkip', 'awSkip'] });
    const { state: s, events } = run(state, turn(state, 0).find(a => a.type === 'play')!);
    expect([s.phase, s.winner]).toEqual(['roundOver', 0]);
    expect(sizes(s)).toEqual([0, 1, 1]);
    expect(events.some(e => e.type === 'CardsDrawn')).toBe(false);
  });
});

describe('plain All Wild effects (no stacking)', () => {
  it('Skip Two skips two players', () => {
    const { state, id } = setup(allWild, { hands: four(['awSkipTwo', 'awWild']), top: 'awWild' });
    expect(run(state, { type: 'play', player: 0, card: id('awSkipTwo') }).state.current).toBe(3);
  });

  it('Draw Two: next draws 2 and loses the turn, nothing pending', () => {
    const { state, id } = setup(allWild, { hands: four(['awDraw2', 'awWild']), top: 'awWild', pile: ['awSkip', 'awSkip'] });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('awDraw2') });
    expect([sizes(s), s.current, s.pendingDraw]).toEqual([[1, 4, 2, 2], 2, null]);
  });
});
