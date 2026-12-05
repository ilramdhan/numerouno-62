// M3-E2-S03 history API: 401 / 503, limit clamp, shape, memory repo order.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createAuthApi, SESSION_COOKIE } from '../../../src/server/auth';
import { memoryHistory, type HistoryEntry } from '../../../src/server/history';
import { memoryMatches } from '../../../src/server/matches';
import { memoryUsers } from '../../../src/server/users';
import { createServer, type RunningServer } from '../../../src/server/index';

const SECRET = 'x'.repeat(32);
const entry = (i: number): HistoryEntry => ({ matchId: `m${i}`, mode: 'noMercy', ranked: false, placement: 2, score: 10, durationSec: 90, players: 3,
  endedAt: new Date(2026, 0, 1, 0, i).toISOString(), opponents: [{ displayName: 'Bot', botLevel: 'lihai', placement: 1, isYou: false }] });
let server: RunningServer | undefined;
afterEach(async () => { await server?.close(); server = undefined; });

async function start(withHistory = true, withStats = false) {
  const users = memoryUsers(), u = await users.findOrCreateGuest(createHash('sha256').update('k'.repeat(22)).digest('hex'), 'Ana');
  const seed = { [u.id]: Array.from({ length: 60 }, (_, i) => entry(i)) };
  const auth = createAuthApi({ users, secret: SECRET, ...(withHistory ? { history: memoryHistory(seed) } : {}), ...(withStats ? { matches: memoryMatches() } : {}) });
  server = await createServer({ port: 0, host: '127.0.0.1', api: auth.http, userIdOf: auth.userIdOf });
  const base = `http://127.0.0.1:${server.address.port}`;
  const g = await fetch(`${base}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceKey: 'k'.repeat(22) }) });
  const cookie = `${SESSION_COOKIE}=${/nu_session=([^;]*)/.exec(g.headers.get('set-cookie')!)![1]}`;
  return { get: (q = '') => fetch(`${base}/api/history${q}`, { headers: { cookie } }), anon: () => fetch(`${base}/api/history`), stats: (c: string | null = cookie) => fetch(`${base}/api/stats/me`, c ? { headers: { cookie: c } } : {}), base };
}

describe('GET /api/history', () => {
  it('401 without a session, 503 without history', async () => {
    const s = await start();
    expect((await s.anon()).status).toBe(401);
    await server!.close();
    expect((await (await start(false)).get()).status).toBe(503);
  });
  it('returns newest first, default and max 50, clamps limit', async () => {
    const s = await start();
    const body = await (await s.get()).json();
    expect(body.matches).toHaveLength(50);
    expect(body.matches[0]).toEqual(entry(59));
    expect((await (await s.get('?limit=500')).json()).matches).toHaveLength(50);
    expect((await (await s.get('?limit=0')).json()).matches).toHaveLength(1);
    expect((await (await s.get('?limit=3')).json()).matches.map((m: HistoryEntry) => m.matchId)).toEqual(['m59', 'm58', 'm57']);
    expect((await (await s.get('?limit=abc')).json()).matches).toHaveLength(50);
  });
  it('memory repo: unknown user is empty', async () => { expect(await memoryHistory().recent('nobody', 5)).toEqual([]); });
});

describe('GET /api/stats/me', () => {
  it('401 without a session, 503 without matches', async () => {
    const s = await start(true, true);
    expect((await s.stats(null)).status).toBe(401);
    await server!.close();
    expect((await (await start(true, false)).stats()).status).toBe(503);
  });
  it('200 with { stats: [] } for a user with no games', async () => {
    const s = await start(true, true), r = await s.stats();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ stats: [] });
  });
});
