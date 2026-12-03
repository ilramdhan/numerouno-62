// M1-E2-S10a: No Mercy + Expansion cards — GDD §3.1 (Expansion table); EC-1, EC-15, EC-16, EC-17.
import { describe, expect, it } from 'vitest';
import { legalActions, type GameState } from '@numerouno/rules';
import { numbers, run, setup, turn } from './fixtures';
import expansion from '../../../data/config/modes/expansion.json';

const sizes = (s: GameState) => s.players.map(p => p.hand.length);
const repeat = (spec: string, n: number) => Array.from({ length: n }, () => spec);

describe('10 "Play Again"', () => {
  it('the same player takes another turn', () => {
    const { state, id } = setup(expansion, { hands: [['n10:red', 'n1:blue'], ['n2:green'], ['n3:green']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('n10:red') });
    expect(s.current).toBe(0);
  });

  it('as the last card wins; the extra turn is void (EC-17)', () => {
    const { state, id } = setup(expansion, { hands: [['n10:red'], ['n2:green'], ['n3:green']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('n10:red') });
    expect([s.phase, s.winner]).toEqual(['roundOver', 0]);
  });
});

describe('Wild Discard All', () => {
  it('offers every discard color × next color', () => {
    const { state, id } = setup(expansion, { hands: [['wildDiscardAll', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:red' });
    expect(legalActions(state, 0).filter(a => a.type === 'play' && a.card === id('wildDiscardAll'))).toHaveLength(16);
  });

  it('discards every card of the named color; the wild lands on top with the chosen color', () => {
    const { state, id } = setup(expansion, { hands: [['wildDiscardAll', 'n1:red', 'skip:red', 'n2:blue'], ['n2:green'], ['n3:green']], top: 'n5:yellow' });
    const reds = [id('n1:red'), id('skip:red')];
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildDiscardAll'), discard: 'red', color: 'green' });
    expect(s.players[0]!.hand).toEqual([id('n2:blue')]);
    expect(s.discardPile.at(-1)).toBe(id('wildDiscardAll'));
    expect([s.activeColor, s.current]).toEqual(['green', 1]);
    expect(events).toContainEqual({ type: 'CardsDiscarded', player: 0, cards: reds });
  });

  it('emptying the hand wins', () => {
    const { state, id } = setup(expansion, { hands: [['wildDiscardAll', 'n1:red'], ['n2:green'], ['n3:green']], top: 'n5:yellow' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildDiscardAll'), discard: 'red', color: 'red' });
    expect([s.phase, s.winner]).toEqual(['roundOver', 0]);
  });
});

describe('Wild Final Attack', () => {
  it('next player draws 1 per Action/Wild left in the hand (numbers do not count) and loses the turn', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildFinalAttack', 'skip:red', 'wildDraw6', 'n5:red', 'n6:blue'], ['n2:green'], ['n3:green']], top: 'n5:red', pile: numbers(5),
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildFinalAttack'), color: 'blue' });
    expect(sizes(s)).toEqual([4, 3, 1]);
    expect(s.current).toBe(2);
  });

  it('7+ Action/Wilds: next draws 25 (mercy-eliminated) and every other survivor draws 5 (EC-15)', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildFinalAttack', ...repeat('draw2', 7)], ['n1:green'], ['n2:green'], ['n3:green']], top: 'n5:red', pile: numbers(40),
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildFinalAttack'), color: 'blue' });
    expect(s.players[1]!.eliminated).toBe(true);
    expect(sizes(s)).toEqual([7, 0, 6, 6]);
    expect(s.current).toBe(2);
  });

  it('cannot reply to a pending stack', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildFinalAttack', 'n1:red'], ['n2:green'], ['n3:green']], top: 'draw2:red', pending: { total: 2, lastValue: 2 },
    });
    expect(turn(state, 0).some(a => a.type === 'play' && a.card === id('wildFinalAttack'))).toBe(false);
  });
});

describe('Wild Sudden Death', () => {
  it('everyone draws up to 24, never eliminates; 24+ draws nothing (EC-16)', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildSuddenDeath', ...numbers(21)], numbers(20), [...repeat('skip', 12), ...repeat('reverse', 12)]], top: 'n5:red', pile: repeat('discardAll', 10),
    });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildSuddenDeath'), color: 'red' });
    expect(sizes(s)).toEqual([24, 24, 24]);
    expect(s.players.some(p => p.eliminated)).toBe(false);
    expect(s.current).toBe(1);
  });
});

describe('Wild Reverse Draw 8 (EC-1)', () => {
  it('+8 stacks onto +6 in official mode', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildRevDraw8', 'n1:red'], ['n2:green'], ['n3:green']], top: 'wildDraw6', activeColor: 'red', pending: { total: 6, lastValue: 6 },
    });
    expect(turn(state, 0)).toContainEqual({ type: 'play', player: 0, card: id('wildRevDraw8'), color: 'red' });
  });
});
