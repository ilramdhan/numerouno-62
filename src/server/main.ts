// Process entry: reads PORT/HOST from env, starts the server, shuts down gracefully on SIGTERM/SIGINT.
import { randomBytes } from 'node:crypto';
import { PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@numerouno/protocol';
import { createServer } from './index';
import { connect, migrate } from './db';
import { createAuthApi, loadJwtSecret } from './auth';
import { pgUsers } from './users';
import { mailerFromEnv } from './mailer';
import { oauthFromEnv } from './oauth';
import { leaderboardHttp, pgMatches } from './matches';
import { pgHistory } from './history';
import { ipHasher, scanAbuse, type AbuseConfig } from './abuse';
import { createPresence, pgFriends } from './friends';
import { readFileSync } from 'node:fs';
import { validateConfig } from '@numerouno/rules';
import { QUICK_MATCH_SEATS, RoomManager, type QueueMode } from './rooms';

const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`bad PORT: ${process.env.PORT}`);

// Where `/r/{code}` sends a browser: the client app, which reads `?room=CODE` and joins.
const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:5173/';
// Quick-match presets: the shipped mode files at a 4-seat table (ADR-007). QUICK_MATCH_WAIT_MS overrides the 30 s backfill.
const QUEUE_MODES: QueueMode[] = ['normal', 'noMercy', 'expansion', 'allWild'];
const presets = Object.fromEntries(QUEUE_MODES.map(m => [m, validateConfig({
  ...JSON.parse(readFileSync(new URL(`../../data/config/modes/${m}.json`, import.meta.url), 'utf8')), players: QUICK_MATCH_SEATS,
})]));
const waitMs = process.env.QUICK_MATCH_WAIT_MS ? Number(process.env.QUICK_MATCH_WAIT_MS) : undefined;
if (waitMs !== undefined && !(Number.isFinite(waitMs) && waitMs >= 0)) throw new Error(`bad QUICK_MATCH_WAIT_MS: ${process.env.QUICK_MATCH_WAIT_MS}`);
const { chips, ...emotes } = JSON.parse(readFileSync(new URL('../../data/config/emotes.json', import.meta.url), 'utf8')) as { chips: string[]; burst: number; perSec: number; maxSpectators: number };
// Persistence is optional: without DATABASE_URL (unit tests, e2e, bare dev) the server runs in-memory as before.
const jwtSecret = loadJwtSecret(process.env); // throws before any DB work when DATABASE_URL lacks a JWT_SECRET
const db = process.env.DATABASE_URL ? connect(process.env.DATABASE_URL) : null;
if (db) {
  const applied = await migrate(db);
  console.log(`postgres: connected, migrations applied: ${applied.length ? applied.join(', ') : 'none (up to date)'}`);
} else console.log('postgres: DATABASE_URL not set, persistence is off');
const matches = db ? pgMatches(db) : null;
// Leaderboard matview refresh (M3-E4-S02): once at start, then every LEADERBOARD_REFRESH_SEC (default 300).
const refreshSec = Number(process.env.LEADERBOARD_REFRESH_SEC ?? 300);
if (!(Number.isFinite(refreshSec) && refreshSec > 0)) throw new Error(`bad LEADERBOARD_REFRESH_SEC: ${process.env.LEADERBOARD_REFRESH_SEC}`);
const refreshLeaderboard = () => void db?.unsafe('REFRESH MATERIALIZED VIEW CONCURRENTLY leaderboard')
  .catch((e: unknown) => console.error('leaderboard refresh failed:', (e as Error).message));
const refreshTimer = db ? setInterval(refreshLeaderboard, refreshSec * 1000).unref() : null;
refreshLeaderboard();
// Anti-abuse scan (M3-E4-S03): once at start, then every ABUSE_SCAN_SEC (default 3600). Flags queue for review only.
// IP pseudonyms are HMAC(ABUSE_SALT or JWT_SECRET, ip); off without persistence.
const abuseCfg = JSON.parse(readFileSync(new URL('../../data/config/abuse.json', import.meta.url), 'utf8')) as AbuseConfig;
const scanSec = Number(process.env.ABUSE_SCAN_SEC ?? 3600);
if (!(Number.isFinite(scanSec) && scanSec > 0)) throw new Error(`bad ABUSE_SCAN_SEC: ${process.env.ABUSE_SCAN_SEC}`);
const runAbuseScan = () => void (db && scanAbuse(db, abuseCfg)
  .then(n => { if (n) console.log(`abuse scan: ${n} new flag(s) queued for review`); })
  .catch((e: unknown) => console.error('abuse scan failed:', (e as Error).message)));
const abuseTimer = db ? setInterval(runAbuseScan, scanSec * 1000).unref() : null;
runAbuseScan();
const ipHashOf = db && jwtSecret ? ipHasher(process.env.ABUSE_SALT || jwtSecret) : undefined;
const leaderboardApi = leaderboardHttp(matches, (req) => auth.userIdOf(req));
const rooms = new RoomManager({
  ...(matches ? { matches } : {}),
  emotes: { count: chips.length, ...emotes },
  randomBytes: (n) => randomBytes(n),
  ...(process.env.BOT_DELAY_MS ? { botDelayMs: Number(process.env.BOT_DELAY_MS) } : {}), // BOT_DELAY_MS: fast bots for e2e
  quickMatch: { presets, ...(waitMs !== undefined ? { waitMs } : {}) },
});
const presence = createPresence(rooms.inGame.bind(rooms));
const mailer = mailerFromEnv(process.env); // throws (server refuses to start) for any transport but unset/log
const auth = createAuthApi({ users: db ? pgUsers(db) : null, secret: jwtSecret, mailer, clientUrl, google: oauthFromEnv(process.env), onMerge: rooms.rebindUser, ...(db ? { history: pgHistory(db), ...(matches ? { matches } : {}), friends: pgFriends(db), presence: presence.get, invite: (from, to) => {
  const code = rooms.lobbyCodeOf(from.id);
  return !code ? 'noRoom' : presence.push(to, { v: PROTOCOL_VERSION, type: 'invite', code, from: from.displayName }) ? 'ok' : 'offline';
} } : {}) });
const codeRe = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);
const server = await createServer({
  port, host: process.env.HOST,
  onMessage: rooms.handle,
  onOpen: (c) => { if (c.userId) presence.up(c.userId, c); },
  onClose: (c) => { if (c.userId) presence.down(c.userId, c); rooms.disconnect(c); },
  api: (req, res) => leaderboardApi(req, res) || auth.http(req, res),
  userIdOf: auth.userIdOf,
  ...(ipHashOf ? { ipHashOf } : {}),
  allowedOrigin: new URL(clientUrl).origin,
  inviteRedirect: (code) => {
    if (!codeRe.test(code) || !rooms.get(code)) return null;
    const url = new URL(clientUrl);
    url.searchParams.set('room', code);
    return url.href;
  },
});
console.log(`numerouno server listening on ${server.address.address}:${server.address.port}`);

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    console.log(`${sig}: closing`);
    if (refreshTimer) clearInterval(refreshTimer);
    if (abuseTimer) clearInterval(abuseTimer);
    void server.close().then(() => db?.end({ timeout: 5 })).then(() => process.exit(0));
  });
}
