// M1-E2-S07 + M4-RULES-01 (D1): Wild Color Roulette — GDD §3.1, §3.4; AC-7; EC-6, EC-8. [HWV18] "The next player chooses a color."
import { describe, expect, it } from 'vitest';
import type { GameState } from '@numerouno/rules';
import { freeze, numbers, run, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';

/** Moves player `from`'s hand (except its first card) under the discard top, emptying the draw pile. */
const intoDiscards = (s: GameState, from: number): GameState => {
  const [keep, ...rest] = s.players[from]!.hand;
  return freeze({
    ...s, drawPile: [], discardPile: [...rest, ...s.discardPile],
    players: s.players.map((p, i) => (i === from ? { ...p, hand: [keep!] } : p)),
  });
};

describe('Wild Color Roulette', () => {
  it('the next player draws until the chosen color shows, keeps all and loses the turn; wilds never match', () => {
    const { state, id } = setup(noMercy, {
      hands: [['wildRoulette', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red', pile: ['n1:blue', 'wildDraw6', 'n2:red', 'n3:red'],
    });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildRoulette') }, { type: 'chooseColor', player: 1, color: 'red' });
    expect(s.players[1]!.hand).toHaveLength(4);
    expect(s.drawPile).toEqual([id('n3:red', 'pile')]);
    expect([s.activeColor, s.current, s.pendingDraw]).toEqual(['red', 2, null]);
    expect(events).toContainEqual({ type: 'CardsDrawn', player: 1, cards: [id('n1:blue', 'pile'), id('wildDraw6', 'pile'), id('n2:red', 'pile')] });
  });

  it('an empty draw pile reshuffles the discards under the top card and keeps going (EC-6)', () => {
    const base = setup(noMercy, { hands: [['wildRoulette', 'n1:blue'], ['n2:green'], ['n4:green', 'n6:red']], top: 'n5:blue' });
    const state = intoDiscards(base.state, 2);
    const { state: s, events } = run(state, { type: 'play', player: 0, card: base.id('wildRoulette') }, { type: 'chooseColor', player: 1, color: 'red' });
    expect(events).toContainEqual({ type: 'DeckReshuffled', count: 2 });
    expect(s.players[1]!.hand).toContain(base.id('n6:red', 'hand', 2));
    expect(s.discardPile).toEqual([base.id('wildRoulette')]);
  });

  it('with no card of the color anywhere, drawing stops once the deck is exhausted after one reshuffle (AC-7)', () => {
    const base = setup(noMercy, {
      hands: [['wildRoulette', 'n1:blue'], ['n2:green'], ['n4:green', 'n3:yellow']], top: 'n5:blue', pile: ['n1:green', 'n2:yellow'],
    });
    const state = freeze({ ...intoDiscards(base.state, 2), drawPile: base.state.drawPile });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: base.id('wildRoulette') }, { type: 'chooseColor', player: 1, color: 'red' });
    expect(s.players[1]!.hand).toHaveLength(5);
    expect([s.drawPile.length, s.discardPile.length, s.activeColor, s.current]).toEqual([0, 1, 'red', 2]);
    expect(events.filter(e => e.type === 'DeckReshuffled')).toHaveLength(1);
  });

  it('stops at the mercy limit without changing the color; play passes the eliminated seat', () => {
    const { state, id } = setup(noMercy, {
      hands: [['wildRoulette', 'n1:blue'], numbers(23), ['n4:green']], top: 'n5:red', pile: ['n1:green', 'n2:green', 'n3:red'],
    });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildRoulette') }, { type: 'chooseColor', player: 1, color: 'red' });
    expect(s.players[1]!.eliminated).toBe(true);
    expect([s.drawPile, s.activeColor, s.current]).toEqual([[id('n3:red', 'pile')], 'red', 2]);
    expect(events).toContainEqual({ type: 'PlayerEliminated', player: 1 });
  });

  it('with 2 players a roulette elimination ends the round', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRoulette', 'n1:blue'], numbers(23)], top: 'n5:red', pile: ['n1:green', 'n2:green'] });
    const s = run(state, { type: 'play', player: 0, card: id('wildRoulette') }, { type: 'chooseColor', player: 1, color: 'red' }).state;
    expect([s.phase, s.winner]).toEqual(['roundOver', 0]);
  });

  it('as the last card it wins and nobody draws (EC-8)', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRoulette'], ['n2:green'], ['n4:green']], top: 'n5:red', pile: ['n3:red'] });
    const s = run(state, { type: 'play', player: 0, card: id('wildRoulette') }).state;
    expect([s.winner, s.players[1]!.hand.length, s.drawPile.length]).toEqual([0, 1, 1]);
  });
});
