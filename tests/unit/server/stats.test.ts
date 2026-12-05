// M3-E4-S01: per-mode stats aggregation (mercy attribution, stack survival, upsert math, derived rates).
import { describe, expect, it } from 'vitest';
import { foldMercyStats, memoryMatches, type FinishedMatch, type FinishedPlayer } from '../../../src/server/matches';
import { numbers, setup } from '../rules/fixtures';
import noMercy from '../../../data/config/modes/noMercy.json';

/** Non-red filler numbers (never playable on a red n0), each spec unique within the deck's 2 copies per color. */
const cold = (n: number) => Array.from({ length: n }, (_, i) => `n${1 + (i % 9)}:${['blue', 'green', 'yellow'][Math.floor(i / 9) % 3]}`);
const pending = (total: number) => ({ total, lastValue: total });

describe('foldMercyStats', () => {
  it('dealer = last seat that grew the stack; the victim is marked, nobody deals to self', () => {
    const { state, id } = setup(noMercy, { hands: [['draw2:red', 'n1:blue'], numbers(23), ['n2:green']], top: 'n5:red', pile: numbers(4) });
    // P0 stacks +2, P1 (at 23) stacks nothing and draws 2 -> out, dealt by P0.
    const r = foldMercyStats(state, [{ type: 'play', player: 0, card: id('draw2:red') }, { type: 'draw', player: 1 }], 3);
    expect(r.mercy).toEqual([false, true, false]);
    expect(r.dealt).toEqual([1, 0, 0]);
    expect(r.stack).toEqual([0, 0, 0]);
  });

  it('a survived stack counts for the drawer; own-draw knockout deals nothing', () => {
    const a = setup(noMercy, { hands: [['n1:red'], cold(5), ['n2:red']], top: 'n0:red', current: 1, pending: pending(6), pile: ['n5:red', 'n6:red', 'n7:red', 'n8:red', 'n9:red', 'n3:red'] });
    expect(foldMercyStats(a.state, [{ type: 'draw', player: 1 }], 3)).toEqual({ dealt: [0, 0, 0], mercy: [false, false, false], stack: [0, 6, 0] });
    const b = setup(noMercy, { hands: [['n1:red'], cold(24), ['n2:red']], top: 'n0:red', current: 1, pile: ['n5:red', 'n6:red'] });
    const r = foldMercyStats(b.state, [{ type: 'draw', player: 1 }], 3);
    expect([r.mercy[1], r.dealt]).toEqual([true, [0, 0, 0]]);
  });
});

const p = (seat: number, userId: string | null, placement: number, o: Partial<FinishedPlayer> = {}): FinishedPlayer => ({
  seat, userId, displayName: 'x', botLevel: userId ? null : 'lihai', placement, score: 0, eliminationsDealt: 0, eliminatedByMercy: false, leftEarly: false, largestStackSurvived: 0, ...o,
});
const match = (players: FinishedPlayer[], ruleMode = 'noMercy') =>
  ({ ruleMode, config: {}, ranked: false, startedAt: new Date(0), endedAt: new Date(1), seed: '1', rounds: [], players }) as FinishedMatch;

describe('memoryMatches stats', () => {
  it('sums two matches, GREATEST stack, derived rates, bots excluded', async () => {
    const m = memoryMatches();
    await m.record(match([p(0, 'u1', 1, { eliminationsDealt: 2, largestStackSurvived: 8 }), p(1, null, 2), p(2, 'u2', 3, { eliminatedByMercy: true })]));
    await m.record(match([p(0, 'u1', 3, { largestStackSurvived: 4, eliminatedByMercy: true }), p(1, 'u2', 1)]));
    await m.record(match([p(0, 'u1', 2)], 'classic'));
    expect(await m.stats('u1')).toEqual([
      { ruleMode: 'classic', games: 1, wins: 0, winRate: 0, mercyDealt: 0, mercySuffered: 0, largestStackSurvived: 0, avgPlacement: 2 },
      { ruleMode: 'noMercy', games: 2, wins: 1, winRate: 0.5, mercyDealt: 2, mercySuffered: 1, largestStackSurvived: 8, avgPlacement: 2 },
    ]);
    expect((await m.stats('u2')).map(s => s.games)).toEqual([2]);
    expect(await m.stats('nobody')).toEqual([]);
  });
});
