// M3-E4-S03: pure anti-abuse detector (win-trading pairs, alternating wins, shared-IP pools) and the IP hasher.
import { describe, expect, it } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { readFileSync } from 'node:fs';
import { detectAbuse, ipHasher, type AbuseConfig, type ScanMatch } from '../../../src/server/abuse';

const CFG = JSON.parse(readFileSync(new URL('../../../data/config/abuse.json', import.meta.url), 'utf8')) as AbuseConfig;
const T0 = Date.UTC(2026, 11, 1);
type P = [userId: string | null, placement: number, ipHash?: string];
const m = (i: number, players: P[], ranked = true): ScanMatch =>
  ({ id: `m${String(i).padStart(3, '0')}`, endedAt: new Date(T0 + i * 60_000), ranked, players: players.map(([userId, placement, ipHash]) => ({ userId, placement, ipHash: ipHash ?? null })) });
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('detectAbuse', () => {
  it('config thresholds are the documented defaults', () => {
    expect(CFG).toEqual({ windowDays: 30, winTrading: { minMatches: 5, firstLastRatio: 0.8, alternatingRun: 6 }, sharedIp: { minUsers: 2, minMatches: 3 } });
  });

  it('pair 1st/last in >= 80% of >= 5 shared matches -> one win_trading flag', () => {
    // A always 1st, B always 4th (last), 4 of 5 times; one normal game.
    const ms = [...range(4).map(i => m(i, [['b', 4], ['a', 1], ['c', 2], [null, 3]])), m(4, [['a', 2], ['b', 3], ['c', 1], [null, 4]])];
    const f = detectAbuse(ms, CFG);
    expect(f.map(x => x.subjectKey)).toEqual(['win_trading:a,b']);
    expect(f[0]).toMatchObject({ userIds: ['a', 'b'], lastAt: ms[4]!.endedAt, evidence: { matches: 5, firstLast: 4, ratio: 0.8 } });
  });

  it('below thresholds: 4 shared matches, or 3/5 first-last -> nothing', () => {
    expect(detectAbuse(range(4).map(i => m(i, [['a', 1], ['b', 2]])), CFG)).toEqual([]);
    const ms = range(5).map(i => m(i, i < 3 ? [['a', 1], ['b', 3], ['c', 2]] : [['a', 2], ['b', 1], ['c', 3]]));
    expect(detectAbuse(ms, CFG)).toEqual([]);
  });

  it('alternating wins A,B,A,B,A,B -> flag even when no one is last', () => {
    const ms = range(6).map(i => m(i, [['a', i % 2 ? 2 : 1], ['b', i % 2 ? 1 : 2], ['c', 3], ['d', 4]]));
    const f = detectAbuse(ms, CFG);
    expect(f.map(x => x.subjectKey)).toEqual(['win_trading:a,b']);
    expect(f[0]!.evidence).toMatchObject({ alternatingRun: 6, firstLast: 0 });
    // Five alternations is under the run; matches are ordered by time, not input order.
    expect(detectAbuse(ms.slice(0, 5).reverse(), CFG)).toEqual([]);
  });

  it('shared_ip: 2 users on one hash in 3 ranked matches -> pool flag; 2 matches -> nothing', () => {
    const ms = range(3).map(i => m(i, [['a', 1, 'h1'], ['b', 2, 'h1'], ['c', 3, 'h2'], [null, 4]]));
    expect(detectAbuse(ms, CFG)).toEqual([expect.objectContaining({ kind: 'shared_ip', userIds: ['a', 'b'], subjectKey: 'shared_ip:a,b' })]);
    expect(detectAbuse(ms.slice(0, 2), CFG)).toEqual([]);
    // Evidence never carries the hash.
    expect(JSON.stringify(detectAbuse(ms, CFG))).not.toContain('h1');
  });

  it('shared_ip pool collects every user seen on the hash', () => {
    const ms = [m(0, [['a', 1, 'h'], ['b', 2, 'h']]), m(1, [['a', 1, 'h'], ['c', 2, 'h']]), m(2, [['b', 1, 'h'], ['c', 2, 'h']])];
    expect(detectAbuse(ms, CFG).map(f => f.subjectKey)).toEqual(['shared_ip:a,b,c']);
  });

  it('casual/private matches and bot seats never count', () => {
    const casual = range(10).map(i => m(i, [['a', 1, 'h'], ['b', 2, 'h']], false));
    expect(detectAbuse(casual, CFG)).toEqual([]);
    const bots = range(10).map(i => m(i, [['a', 1, 'h'], [null, 2, 'h'], [null, 3, 'h']]));
    expect(detectAbuse(bots, CFG)).toEqual([]);
  });

  it('deterministic: same flags for shuffled input', () => {
    const ms = [...range(6).map(i => m(i, [['a', i % 2 ? 2 : 1], ['b', i % 2 ? 1 : 2]])), ...range(3).map(i => m(10 + i, [['x', 1, 'h'], ['y', 2, 'h']]))];
    expect(detectAbuse([...ms].reverse(), CFG)).toEqual(detectAbuse(ms, CFG));
  });
});

describe('ipHasher', () => {
  const req = (xff: string | undefined, remote = '10.0.0.1') => ({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress: remote } }) as unknown as IncomingMessage;
  it('keyed, stable, last X-Forwarded-For entry, no raw IP', () => {
    const h = ipHasher('k'.repeat(32));
    expect(h(req('1.2.3.4, 5.6.7.8'))).toBe(h(req('5.6.7.8')));
    expect(h(req('5.6.7.8'))).not.toBe(ipHasher('j'.repeat(32))(req('5.6.7.8')));
    expect(h(req(undefined))).toBe(h(req('10.0.0.1')));
    expect(h(req('5.6.7.8'))).toMatch(/^[0-9a-f]{32}$/);
  });
});
