import { describe, expect, it } from 'vitest';
import { botNames, matchChampion, rankStandings } from '../../../src/client/hud/standings';

const base = { names: ['A', 'B', 'C'], counts: [0, 4, 2], eliminated: [false, false, true], winner: 0, me: 1 };
describe('rankStandings', () => {
  it('ranks by total, ties share a place, winner first in a tie', () => {
    const r = rankStandings({ ...base, totals: [10, 30, 10] });
    expect(r.map(x => [x.seat, x.place])).toEqual([[1, 1], [0, 2], [2, 2]]);
    expect(r[1]!.winner).toBe(true); expect(r[0]!.me).toBe(true); expect(r[2]!.eliminated).toBe(true);
  });
  it('uses server places when given', () => {
    const r = rankStandings({ ...base, totals: [0, 0, 0], places: [{ player: 2, place: 1 }, { player: 0, place: 2 }, { player: 1, place: 3 }] });
    expect(r.map(x => x.seat)).toEqual([2, 0, 1]);
  });
});
describe('matchChampion', () => {
  it('needs the target, highest wins', () => {
    expect(matchChampion([100, 90], 200)).toBeNull();
    expect(matchChampion([210, 250], 200)).toBe(1);
  });
});
describe('botNames', () => {
  it('numbers repeated levels only', () => {
    expect(botNames(['human', 'santai', 'santai', 'kejam'], l => `Bot ${l}`)).toEqual([undefined, 'Bot santai 1', 'Bot santai 2', 'Bot kejam']);
  });
});
