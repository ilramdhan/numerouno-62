// M4-RULES-01: alignment with the official Mattel sheets (docs/research/official-rules-audit-2026-12-06.md, D1–D5, D7).
import { describe, expect, it } from 'vitest';
import { buildDeck, cardPoints, forcedAction, legalActions, targetPoints } from '@numerouno/rules';
import { cfg, numbers, run, setup, turn } from './fixtures';
import normal from '../../../data/config/modes/normal.json';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';

describe('official sheets (audit 2026-12-06)', () => {
  it('D1 [HWV18 "The next player chooses a color."] Roulette is played without a color and the victim names it', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRoulette', 'n1:blue'], ['n2:green'], ['n4:green']], top: 'n5:red', pile: ['n1:blue', 'n2:red', 'n3:red'] });
    expect(turn(state, 0).filter(a => a.type === 'play' && a.card === id('wildRoulette'))).toEqual([{ type: 'play', player: 0, card: id('wildRoulette') }]);
    const { state: s } = run(state, { type: 'play', player: 0, card: id('wildRoulette') });
    expect([s.current, s.pendingChoice]).toEqual([1, { kind: 'rouletteColor', player: 1 }]);
    expect(turn(s, 1).map(a => a.type === 'chooseColor' && a.color)).toEqual(['red', 'yellow', 'green', 'blue']);
    expect(turn(s, 0)).toEqual([]);
    const { state: done, events } = run(s, { type: 'chooseColor', player: 1, color: 'red' });
    expect(events).toContainEqual({ type: 'ColorChosen', player: 1, color: 'red' });
    expect([done.players[1]!.hand.length, done.activeColor, done.current, done.pendingChoice]).toEqual([3, 'red', 2, null]);
  });

  it('D1 a timed-out victim names the color it holds most of', () => {
    const { state, id } = setup(noMercy, { hands: [['wildRoulette', 'n1:blue'], ['n2:green', 'n3:green', 'n4:red'], ['n4:green']], top: 'n5:red', pile: ['n1:green'] });
    const s = run(state, { type: 'play', player: 0, card: id('wildRoulette') }).state;
    expect(forcedAction(s, 1)).toEqual({ type: 'chooseColor', player: 1, color: 'green' });
  });

  it('D2 [HWV18 "place the extra cards under the Discard All Card"] official presets keep the Discard All on top', () => {
    expect([noMercy.discardAllTop, expansion.discardAllTop]).toEqual(['self', 'self']);
  });

  it('D3a [W2087 "you may choose to draw a card instead of playing one, even if you have a playable card"] Normal allows a voluntary draw', () => {
    const { state } = setup(normal, { hands: [['n1:red'], ['n2:blue'], ['n3:blue']], top: 'n5:red', pile: ['n9:green'] });
    expect(legalActions(state, 0)).toContainEqual({ type: 'draw', player: 0 });
  });

  it('D3a No Mercy still draws only when nothing is playable [HWV18 draw until you can play]', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], ['n2:blue'], ['n3:blue']], top: 'n5:red', pile: ['n9:green'] });
    expect(legalActions(state, 0)).not.toContainEqual({ type: 'draw', player: 0 });
  });

  it('D3b [W2087 first to 500 points wins] Normal base target is 500', () => {
    expect([normal.baseTarget, targetPoints(normal.baseTarget, 6)]).toEqual([500, 500]);
  });

  it('D4 [JJB29 "the new value of the penalty applies even when stacking"] a coin-doubled Draw 4 needs an 8+ reply', () => {
    const { state, id } = setup(expansion, { hands: [['draw4:red', 'n1:red'], ['draw4:blue', 'wildDraw6', 'wildRevDraw8'], ['n3:green']], top: 'n5:red', coins: ['noMercy', null, null] });
    const { state: s } = run(state, { type: 'play', player: 0, card: id('draw4:red'), coin: true });
    expect(s.pendingDraw).toEqual({ total: 8, lastValue: 8 });
    const replies = new Set(turn(s, 1).flatMap(a => (a.type === 'play' ? [s.cards[a.card]!.type] : [])));
    expect([...replies]).toEqual(['wildRevDraw8']);
  });

  it('D5 [JJB29 Mercy coin is used "on your turn"] a knockout on another player\'s turn is not saved by the coin', () => {
    const { state, id } = setup(expansion, {
      hands: [['wildFinalAttack', 'skip:red', 'skip:blue', 'skip:green', 'reverse:red', 'reverse:blue', 'draw2:red', 'draw2:blue'], numbers(3), numbers(22)],
      top: 'n5:red', pile: numbers(30), coins: [null, null, 'mercy'],
    });
    const s = run(state, { type: 'play', player: 0, card: id('wildFinalAttack'), color: 'red' }).state;
    expect([s.players[2]!.eliminated, s.coins[2]]).toEqual([true, 'mercy']);
  });

  it('D5 a knockout while drawing on your own turn still spends the Mercy coin', () => {
    const { state } = setup(expansion, { hands: [numbers(24, ['blue', 'yellow']), ['n2:green'], ['n3:green']], top: 'skip:red', pile: ['n1:green', 'n2:red'], coins: ['mercy', null, null] });
    const s = run(state, { type: 'draw', player: 0 }).state;
    expect([s.players[0]!.eliminated, s.coins[0], s.players[0]!.hand.length]).toEqual([false, null, 7]);
  });

  it('D7 [GDJ85] Normal adds one Wild Shuffle Hands to the 108 classic cards (Wild Customizable omitted)', () => {
    const deck = buildDeck(cfg(normal));
    expect([deck.length, deck.filter(c => c.type === 'wildShuffle').length]).toEqual([109, 1]);
    expect(cardPoints(deck.find(c => c.type === 'wildShuffle')!, cfg(normal))).toBe(50);
  });

  it('D7 [GDJ85 collect every hand, shuffle, deal from your left, choose a color] Wild Shuffle Hands redeals every hand', () => {
    const { state, id } = setup(normal, { hands: [['wildShuffle', 'n1:red', 'n2:red'], ['n3:blue'], ['n4:green', 'n5:green']], top: 'n5:red' });
    const before = state.players.flatMap(p => p.hand).filter(c => c !== id('wildShuffle')).sort();
    const { state: s, events } = run(state, { type: 'play', player: 0, card: id('wildShuffle'), color: 'blue' });
    expect(s.players.map(p => p.hand.length)).toEqual([1, 2, 2]);
    expect(s.players.flatMap(p => p.hand).sort()).toEqual(before);
    expect([s.activeColor, s.current]).toEqual(['blue', 1]);
    expect(events).toContainEqual({ type: 'HandsShuffled', player: 0 });
  });
});
