// M1-E2-S04: stacking — GDD §3.3; AC-2, AC-3; EC-1, EC-4, EC-5, EC-6 (Roulette part), EC-8.
import { describe, expect, it } from 'vitest';
import { legalActions, type GameState } from '@numerouno/rules';
import { numbers, run, setup, turn } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';

/** Card ids the current player may play right now (wilds collapse their 4 color variants). */
const playable = (s: GameState) =>
  [...new Set(legalActions(s, s.current).flatMap(a => (a.type === 'play' ? [a.card] : [])))].sort((a, b) => a - b);

const pending = (total: number, lastValue = total) => ({ total, lastValue });

describe('stack reply legality per stackingMode (GDD §3.3)', () => {
  const hand = ['draw2:red', 'draw4:blue', 'wildRevDraw4', 'wildDraw6', 'wildDraw10', 'wildRoulette', 'n1:red'];

  it('official accepts only draw cards worth at least the last value onto a pending +4 (AC-2)', () => {
    const { state, id } = setup(noMercy, { hands: [hand, ['n2:green'], ['n3:green']], top: 'draw4:red', pending: pending(4) });
    expect(playable(state)).toEqual([id('draw4:blue'), id('wildRevDraw4'), id('wildDraw6'), id('wildDraw10')].sort((a, b) => a - b));
    expect(legalActions(state, 0).some(a => a.type === 'draw')).toBe(true);
  });

  it('casual accepts a +2 onto a pending +4 (AC-2)', () => {
    const { state, id } = setup(noMercy, { hands: [hand, ['n2:green'], ['n3:green']], top: 'draw4:red', pending: pending(4), extra: { stackingMode: 'casual' } });
    expect(playable(state)).toContain(id('draw2:red'));
    expect(playable(state)).not.toContain(id('n1:red'));
  });

  it('compares against the last card value, not the running total', () => {
    const { state, id } = setup(noMercy, { hands: [['draw4:blue', 'n1:red'], ['n2:green'], ['n3:green']], top: 'draw2:red', pending: pending(6, 2) });
    expect(playable(state)).toEqual([id('draw4:blue')]);
  });

  it('ignores color: an off-color draw card stacks', () => {
    const { state, id } = setup(noMercy, { hands: [['draw2:blue', 'n1:red'], ['n2:green'], ['n3:green']], top: 'draw2:red', activeColor: 'green', pending: pending(2) });
    expect(playable(state)).toEqual([id('draw2:blue')]);
  });

  it('official rejects +4 onto +10 and accepts +10 onto +4 (EC-1)', () => {
    const onTen = setup(noMercy, { hands: [['draw4:red', 'wildRevDraw4', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(10) });
    expect(playable(onTen.state)).toEqual([]);
    expect(turn(onTen.state, 0)).toEqual([{ type: 'draw', player: 0 }]);
    const onFour = setup(noMercy, { hands: [['wildDraw10', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(4) });
    expect(playable(onFour.state)).toEqual([onFour.id('wildDraw10')]);
  });

  it('official accepts +8 onto +6 in expansion (EC-1)', () => {
    const { state, id } = setup(expansion, { hands: [['wildRevDraw8', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(6) });
    expect(playable(state)).toEqual([id('wildRevDraw8')]);
  });

  it('wild reverse draw 4 onto +6 is illegal in official, legal in house and casual (EC-4)', () => {
    const hands = [['wildRevDraw4', 'n1:red'], ['n2:green'], ['n3:green']];
    const at = (stackingMode: string) => setup(noMercy, { hands, top: 'n5:red', pending: pending(6), extra: { stackingMode } }).state;
    expect(playable(at('official'))).toEqual([]);
    expect(playable(at('house'))).toHaveLength(1);
    expect(playable(at('casual'))).toHaveLength(1);
  });

  it('house still needs colored draw cards to meet the last value', () => {
    const { state } = setup(noMercy, { hands: [['draw2:red', 'draw4:red', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(6), extra: { stackingMode: 'house' } });
    expect(playable(state)).toEqual([]);
  });

  it('color roulette never stacks, even in casual (EC-6)', () => {
    const { state } = setup(noMercy, { hands: [['wildRoulette', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(2), extra: { stackingMode: 'casual' } });
    expect(turn(state, 0)).toEqual([{ type: 'draw', player: 0 }]);
  });

  it('a wild stack reply offers every color and sets the chosen one', () => {
    const { state, id } = setup(noMercy, { hands: [['wildDraw6', 'n1:red'], ['n2:green'], ['n3:green']], top: 'draw2:red', pending: pending(2) });
    expect(legalActions(state, 0).filter(a => a.type === 'play')).toHaveLength(4);
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildDraw6'), color: 'blue' });
    expect([s.activeColor, s.pendingDraw, s.current]).toEqual(['blue', pending(8, 6), 1]);
    expect(events).toContainEqual({ type: 'StackGrew', total: 8 });
  });
});

describe('stack resolution', () => {
  it('+2, +4, +10 with no reply: the victim draws exactly 16 and loses the turn (AC-3, EC-1)', () => {
    const { state, id } = setup(noMercy, {
      hands: [['draw2:red', 'n1:blue'], ['draw4:blue', 'n2:blue'], ['wildDraw10', 'n3:blue'], ['n4:blue']],
      top: 'n5:red', pile: numbers(16),
    });
    const { state: s, events } = run(state,
      { type: 'play', player: 0, card: id('draw2:red') },
      { type: 'play', player: 1, card: id('draw4:blue', 'hand', 1) },
      { type: 'play', player: 2, card: id('wildDraw10', 'hand', 2), color: 'green' },
      { type: 'draw', player: 3 },
    );
    expect(s.players[3]!.hand).toHaveLength(17);
    expect([s.current, s.pendingDraw]).toEqual([0, null]);
    expect(events).toContainEqual({ type: 'StackResolved', player: 3, total: 16 });
  });

  it('stackingMode none in No Mercy: the victim draws at once and loses the turn', () => {
    const { state, id } = setup(noMercy, {
      hands: [['draw2:red', 'n1:blue'], ['draw2:blue'], ['n1:red']], top: 'n5:red', pile: numbers(2), extra: { stackingMode: 'none' },
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('draw2:red') });
    expect([s.players[1]!.hand.length, s.current, s.pendingDraw]).toEqual([3, 2, null]);
  });

  it('a stack reply that empties the hand wins and voids the stack (EC-8)', () => {
    const { state, id } = setup(noMercy, { hands: [['wildDraw10'], ['n2:green'], ['n3:green']], top: 'n5:red', pending: pending(4) });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildDraw10'), color: 'red' });
    expect([s.phase, s.winner, s.pendingDraw]).toEqual(['roundOver', 0, null]);
  });
});

describe('wild reverse draw direction (EC-4, EC-5)', () => {
  it('a legal reverse reply flips direction and the stack travels the new way (EC-4)', () => {
    const { state, id } = setup(noMercy, {
      hands: [['n1:red'], ['wildRevDraw4', 'n2:red'], ['n3:red'], ['n4:red']], top: 'n5:red', current: 1, pending: pending(6), extra: { stackingMode: 'house' },
    });
    const { state: s } = run(state, { type: 'play', player: 1, card: id('wildRevDraw4', 'hand', 1), color: 'red' });
    expect([s.direction, s.current, s.pendingDraw]).toEqual([-1, 0, pending(10, 4)]);
  });

  it('with 3+ players the next seat in the new direction is the victim', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRevDraw4', 'n1:red'], ['n2:red'], ['n3:red'], ['n4:red']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildRevDraw4'), color: 'red' });
    expect([s.direction, s.current, s.pendingDraw]).toEqual([-1, 3, pending(4)]);
  });

  it('2 players, revDraw4TwoPlayer self: the stack lands on the player who played it (EC-5)', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRevDraw4', 'wildDraw6', 'n1:red'], ['n2:red']], top: 'n5:red', pile: numbers(10) });
    const { state: s1 } = run(state, { type: 'play', player: 0, card: id('wildRevDraw4'), color: 'red' });
    expect([s1.current, s1.pendingDraw]).toEqual([0, pending(4)]);
    // They may stack back across …
    const back = run(s1, { type: 'play', player: 0, card: id('wildDraw6'), color: 'red' }).state;
    expect([back.current, back.pendingDraw]).toEqual([1, pending(10, 6)]);
    // … or take it and lose the turn.
    const took = run(s1, { type: 'draw', player: 0 }).state;
    expect([took.players[0]!.hand.length, took.current, took.pendingDraw]).toEqual([6, 1, null]);
  });

  it('2 players, revDraw4TwoPlayer opponent: the stack goes across (EC-5)', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRevDraw4', 'n1:red'], ['n2:red']], top: 'n5:red', extra: { revDraw4TwoPlayer: 'opponent' } });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildRevDraw4'), color: 'red' });
    expect([s.current, s.pendingDraw]).toEqual([1, pending(4)]);
  });

  it('2 players, self, stacking none: the player draws 4 at once and the turn passes', () => {
    const { state, id } = setup(noMercy, {
      hands: [['wildRevDraw4', 'n1:red'], ['n2:red']], top: 'n5:red', pile: numbers(4), extra: { stackingMode: 'none' },
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildRevDraw4'), color: 'red' });
    expect([s.players[0]!.hand.length, s.current, s.pendingDraw]).toEqual([5, 1, null]);
  });
});
