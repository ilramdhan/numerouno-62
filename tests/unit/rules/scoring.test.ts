// M1-E2-S11: scoring, match target, standings — GDD §4.1–4.3; AC-11, AC-12, AC-13; EC-11, EC-12, EC-13.
import { describe, expect, it } from 'vitest';
import { buildDeck, cardPoints, matchWinner, roundScore, standings, targetPoints, type CardType, type GameState } from '@numerouno/rules';
import { cfg, setup } from './fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';
import expansion from '../../../data/config/modes/expansion.json';
import allWild from '../../../data/config/modes/allWild.json';

const pointsOf = (preset: object, type: CardType, extra: object = {}) => {
  const config = cfg(preset, extra);
  return cardPoints(buildDeck(config).find(c => c.type === type)!, config);
};
const over = (s: GameState, winner: number): GameState => ({ ...s, phase: 'roundOver', winner });

describe('card points (GDD §4.1)', () => {
  it.each([
    ['n0', 0, noMercy], ['n9', 9, noMercy], ['n10', 10, expansion],
    ['skip', 20, noMercy], ['discardAll', 20, noMercy], ['wildDraw10', 50, noMercy], ['wildRoulette', 50, noMercy],
    ['awWild', 20, allWild], ['awSkip', 50, allWild], ['awSwap', 50, allWild],
  ] as const)('%s scores %i', (type, pts, preset) => {
    expect(pointsOf(preset, type)).toBe(pts);
  });

  it('colored actions use actionPointValue (Custom 10)', () => {
    expect(pointsOf(noMercy, 'draw2', { mode: 'custom', actionPointValue: 10 })).toBe(10);
  });
});

describe('round score (AC-11, EC-11)', () => {
  it('winner takes surviving hands plus 250 per elimination; eliminated hands do not count', () => {
    const { state } = setup(noMercy, {
      hands: [[], ['n3:red', 'n9:blue', 'skip:green'], ['wildDraw10', 'wildDraw6'], []], eliminated: [3], top: 'n5:red',
    });
    expect(roundScore(over(state, 0))).toBe(382);
  });

  it('rejects a round that is not over', () => {
    const { state } = setup(noMercy, { hands: [['n1:red'], ['n2:red']], top: 'n5:red' });
    expect(() => roundScore(state)).toThrow();
  });
});

describe('match target (AC-12, EC-12)', () => {
  it.each([
    [1000, [333, 500, 667, 833, 1000, 1167, 1333, 1500, 1667]],
    [500, [167, 250, 333, 417, 500, 583, 667, 750, 833]],
  ])('base %i over N = 2..10', (base, row) => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => targetPoints(base, n))).toEqual(row);
  });

  it('no winner until someone reaches the target', () => {
    expect(matchWinner([100, 666, 0, 300], 667)).toBeNull();
  });

  it('several crossing in one round: highest total wins', () => {
    expect(matchWinner([700, 900, 667, 10], 667)).toBe(1);
  });
});

describe('standings (AC-13, EC-13)', () => {
  const row = (player: number, points: number, roundWins = 0, bestRound = 0, left = false) => ({ player, points, roundWins, bestRound, left });

  it('ranks by points, then round wins, then best round, then shares the place (dense)', () => {
    const table = standings([
      row(0, 500, 1, 400), row(1, 800, 2, 500), row(2, 500, 2, 300), row(3, 500, 1, 400), row(4, 100, 0, 0),
    ]);
    expect(table).toEqual([
      { player: 1, place: 1 }, { player: 2, place: 2 }, { player: 0, place: 3 }, { player: 3, place: 3 }, { player: 4, place: 4 },
    ]);
  });

  it('players who left rank below every finisher, by points', () => {
    const table = standings([row(0, 900, 3, 500, true), row(1, 10), row(2, 50, 0, 0, true), row(3, 20)]);
    expect(table.map(r => r.player)).toEqual([3, 1, 0, 2]);
  });
});
