// M1-E2-S03: core reducer — GDD §3.2 turn flow, matching per mode, draw rules, EC-8, EC-9, EC-14.
import { describe, expect, it } from 'vitest';
import { applyAction, buildDeck, legalActions, startRound } from '@numerouno/rules';
import { cfg, freeze, run, setup, turn } from './fixtures';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import allWild from '../../../data/config/modes/allWild.json';

describe('startRound', () => {
  it('deals handSize to each player and conserves every card', () => {
    const config = cfg(noMercy, { players: 4 });
    const { state, events } = startRound(config, 42, 2);
    expect(state.players.map(p => p.hand.length)).toEqual([7, 7, 7, 7]);
    expect(state.discardPile).toHaveLength(1);
    const all = [...state.drawPile, ...state.discardPile, ...state.players.flatMap(p => p.hand)].sort((a, b) => a - b);
    expect(all).toEqual(buildDeck(config).map(c => c.id));
    expect(state.current).toBe(2);
    expect(events[0]).toMatchObject({ type: 'RoundStarted', firstPlayer: 2 });
  });

  it('redraw puts action and wild start cards back until a number shows', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { state } = startRound(cfg(noMercy), seed, 0);
      const top = state.cards[state.discardPile[0]!]!;
      expect(top.type).toMatch(/^n\d+$/);
      expect(state.activeColor).toBe(top.color);
    }
  });

  it('is deterministic per seed', () => {
    expect(startRound(cfg(noMercy), 9, 0)).toEqual(startRound(cfg(noMercy), 9, 0));
    expect(startRound(cfg(noMercy), 9, 0).state.drawPile).not.toEqual(startRound(cfg(noMercy), 10, 0).state.drawPile);
  });

  it('rejects a first player outside the table', () => {
    expect(() => startRound(cfg(noMercy), 1, 3)).toThrow();
    expect(() => startRound(cfg(noMercy), 1, -1)).toThrow();
  });
});

describe('matching (GDD §3.2.3)', () => {
  it('allows same color or same symbol and refuses the rest', () => {
    const { state, id } = setup(noMercy, { hands: [['n5:blue', 'n3:red', 'skip:green', 'n9:green'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    const played = legalActions(state, 0).filter(a => a.type === 'play').map(a => a.type === 'play' && a.card);
    expect(played.sort()).toEqual([id('n5:blue'), id('n3:red')].sort());
  });

  it('offers each wild once per color and requires the color', () => {
    const { state, id } = setup(noMercy, { hands: [['wildDraw6'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    const plays = legalActions(state, 0).filter(a => a.type === 'play');
    expect(plays).toHaveLength(4);
    expect(() => applyAction(state, { type: 'play', player: 0, card: id('wildDraw6') })).toThrow();
  });

  it('a wild sets the chosen color for the next player', () => {
    const { state, id } = setup(normal, { hands: [['wild', 'n1:red'], ['n2:blue', 'n2:red'], ['n1:red']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wild'), color: 'blue' });
    expect(s.activeColor).toBe('blue');
    expect(legalActions(s, 1).filter(a => a.type === 'play')).toHaveLength(1);
  });

  it('normal Wild Draw 4 is only legal without a card of the active color', () => {
    const holding = setup(normal, { hands: [['wildDraw4', 'n3:red'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    expect(legalActions(holding.state, 0).some(a => a.type === 'play' && a.card === holding.id('wildDraw4'))).toBe(false);
    const free = setup(normal, { hands: [['wildDraw4', 'n3:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    expect(legalActions(free.state, 0).some(a => a.type === 'play' && a.card === free.id('wildDraw4'))).toBe(true);
  });

  it('all wild plays anything on anything without a color', () => {
    const { state, id } = setup(allWild, { hands: [['awSkip', 'awWild'], ['awWild'], ['awWild']], top: 'awDraw4' });
    const plays = legalActions(state, 0).filter(a => a.type === 'play');
    expect(plays).toEqual([
      { type: 'play', player: 0, card: id('awSkip') },
      { type: 'play', player: 0, card: id('awWild') },
    ]);
  });
});

describe('turn order', () => {
  it('only the current player has actions and others are refused', () => {
    const { state, id } = setup(noMercy, { hands: [['n5:blue'], ['n5:green'], ['n1:red']], top: 'n5:red' });
    expect(turn(state, 1)).toEqual([]);
    expect(() => applyAction(state, { type: 'play', player: 1, card: id('n5:green', 'hand', 1) })).toThrow();
  });

  it('a number card passes the turn in the current direction', () => {
    const { state, id } = setup(noMercy, { hands: [['n5:blue', 'n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('n5:blue') });
    expect(s.current).toBe(1);
    expect(events.map(e => e.type)).toEqual(['CardPlayed', 'TurnChanged']);
  });

  it('skip jumps one player', () => {
    const { state, id } = setup(noMercy, { hands: [['skip:red', 'n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    expect(run(state, { type: 'play', player: 0, card: id('skip:red') }).state.current).toBe(2);
  });

  it('reverse flips direction with 3 players', () => {
    const { state, id } = setup(noMercy, { hands: [['reverse:red', 'n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('reverse:red') });
    expect([s.direction, s.current]).toEqual([-1, 2]);
  });

  it('reverse with 2 players acts as a skip (EC-9)', () => {
    const { state, id } = setup(noMercy, { hands: [['reverse:red', 'n1:blue'], ['n1:red']], top: 'n5:red' });
    expect(run(state, { type: 'play', player: 0, card: id('reverse:red') }).state.current).toBe(0);
  });

  it('skip everyone gives the same player another turn with 2 or 4 players (EC-9)', () => {
    const two = setup(noMercy, { hands: [['skipAll:red', 'n1:blue'], ['n1:red']], top: 'n5:red' });
    expect(run(two.state, { type: 'play', player: 0, card: two.id('skipAll:red') }).state.current).toBe(0);
    const four = setup(noMercy, { hands: [['skipAll:red', 'n1:blue'], ['n1:red'], ['n2:red'], ['n3:red']], top: 'n5:red' });
    expect(run(four.state, { type: 'play', player: 0, card: four.id('skipAll:red') }).state.current).toBe(0);
  });
});

describe('draw cards without stacking', () => {
  it('the next player draws the penalty and loses the turn', () => {
    const { state, id } = setup(normal, {
      hands: [['draw2:red', 'n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n7:green', 'n8:green'],
    });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('draw2:red') });
    expect(s.players[1]!.hand).toHaveLength(3);
    expect(s.current).toBe(2);
    expect(events.map(e => e.type)).toEqual(['CardPlayed', 'CardsDrawn', 'TurnChanged']);
  });
});

describe('draw cards with stacking on (pending draw, replies in S04)', () => {
  it('the victim must take the penalty and then loses the turn', () => {
    const { state, id } = setup(noMercy, {
      hands: [['draw2:red', 'n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n7:green', 'n8:green'],
    });
    const { state: s1 } = run(state, { type: 'play', player: 0, card: id('draw2:red') });
    expect(s1.pendingDraw).toEqual({ total: 2, lastValue: 2 });
    expect(s1.current).toBe(1);
    expect(turn(s1, 1)).toEqual([{ type: 'draw', player: 1 }]);
    const { state: s2 } = run(s1, { type: 'draw', player: 1 });
    expect([s2.players[1]!.hand.length, s2.current, s2.pendingDraw]).toEqual([3, 2, null]);
  });
});

describe('draw rules (GDD §3.2.4)', () => {
  it('drawing is refused while a playable card is in hand (colored modes)', () => {
    const { state } = setup(noMercy, { hands: [['n5:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n1:green'] });
    expect(legalActions(state, 0).some(a => a.type === 'draw')).toBe(false);
  });

  it('untilPlayable draws until a playable card and then must play exactly that card', () => {
    const { state, id } = setup(noMercy, {
      hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n2:green', 'n3:green', 'n4:red', 'n6:red'],
    });
    const { state: s, events } = run(state, { type: 'draw', player: 0 });
    expect(s.players[0]!.hand).toHaveLength(4);
    expect(events).toEqual([{ type: 'CardsDrawn', player: 0, cards: [id('n2:green', 'pile'), id('n3:green', 'pile'), id('n4:red', 'pile')] }]);
    expect(turn(s, 0)).toEqual([{ type: 'play', player: 0, card: id('n4:red', 'pile') }]);
  });

  it('a drawn draw card must be played and starts a pending draw (EC-14)', () => {
    const { state, id } = setup(noMercy, {
      hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n2:green', 'wildDraw6'],
    });
    const { state: s1 } = run(state, { type: 'draw', player: 0 });
    expect(legalActions(s1, 0).every(a => a.type === 'play' && a.card === id('wildDraw6', 'pile'))).toBe(true);
    const { state: s2 } = run(s1, { type: 'play', player: 0, card: id('wildDraw6', 'pile'), color: 'green' });
    expect([s2.pendingDraw?.total, s2.current]).toEqual([6, 1]);
  });

  it('drawOne with an unplayable card ends the turn', () => {
    const { state } = setup(normal, { hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n2:green'] });
    const { state: s } = run(state, { type: 'draw', player: 0 });
    expect([s.players[0]!.hand.length, s.current]).toEqual([2, 1]);
  });

  it('drawOne with a playable card lets the player play it or pass', () => {
    const { state, id } = setup(normal, { hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n2:red'] });
    const { state: s } = run(state, { type: 'draw', player: 0 });
    expect(turn(s, 0)).toEqual([{ type: 'play', player: 0, card: id('n2:red', 'pile') }, { type: 'pass', player: 0 }]);
    expect(run(s, { type: 'pass', player: 0 }).state.current).toBe(1);
  });

  it('all wild draws voluntarily with playable cards, then plays the drawn card or passes', () => {
    const { state, id } = setup(allWild, { hands: [['awWild'], ['awWild'], ['awWild']], top: 'awSkip', pile: ['awReverse'] });
    expect(legalActions(state, 0).some(a => a.type === 'draw')).toBe(true);
    const { state: s } = run(state, { type: 'draw', player: 0 });
    expect(turn(s, 0)).toEqual([{ type: 'play', player: 0, card: id('awReverse', 'pile') }, { type: 'pass', player: 0 }]);
  });

  it('an empty draw pile reshuffles the discards under the top card', () => {
    const { state } = setup(normal, { hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    const withDiscards = { ...state, drawPile: [], discardPile: [...state.players[2]!.hand, ...state.discardPile], players: state.players.map((p, i) => i === 2 ? { ...p, hand: [] } : p) };
    const top = withDiscards.discardPile.at(-1);
    const { state: s, events } = run(freeze(withDiscards), { type: 'draw', player: 0 });
    expect(events[0]).toEqual({ type: 'DeckReshuffled', count: 1 });
    expect(s.discardPile).toEqual([top]);
  });

  it('with nothing left to draw and nothing playable the player passes', () => {
    const { state } = setup(noMercy, { hands: [['n1:blue'], ['n1:red'], ['n1:red']], top: 'n5:red' });
    expect(turn(state, 0)).toEqual([{ type: 'pass', player: 0 }]);
  });
});

describe('round end', () => {
  it('playing the last card wins and its draw effect does not execute (EC-8)', () => {
    const { state, id } = setup(noMercy, { hands: [['draw2:red'], ['n1:red'], ['n1:red']], top: 'n5:red', pile: ['n1:green', 'n2:green'] });
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('draw2:red') });
    expect([s.phase, s.winner, s.players[1]!.hand.length, s.pendingDraw]).toEqual(['roundOver', 0, 1, null]);
    expect(events.at(-1)).toEqual({ type: 'RoundEnded', winner: 0 });
    expect(turn(s, 1)).toEqual([]);
  });
});

describe('purity', () => {
  it('applyAction never mutates its input and counts seq', () => {
    const { state } = startRound(cfg(noMercy), 3, 0);
    const a = legalActions(freeze(state), 0)[0]!;
    const { state: s } = applyAction(state, a);
    expect(s.seq).toBe(state.seq + 1);
  });

  it('folding the same actions twice gives equal states', () => {
    const fold = () => {
      let s = startRound(cfg(noMercy), 77, 0).state;
      for (let i = 0; i < 40 && s.phase === 'playing'; i++) s = applyAction(s, legalActions(s, s.current)[0]!).state;
      return s;
    };
    expect(fold()).toEqual(fold());
  });
});
