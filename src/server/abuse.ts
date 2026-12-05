// M3-E4-S03 anti-abuse anomaly flags (PRD §5 leaderboard row): win-trading pairs and shared-IP pools in ranked matches
// queue for human review in `abuse_flags`. Nothing here bans, blocks or changes stats: flags are review leads only.
import { createHmac } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Sql } from './db';

/** Thresholds, from data/config/abuse.json. */
export interface AbuseConfig {
  /** Look-back window over ranked matches; also the ip_hash retention (older hashes are nulled by the scan). */
  windowDays: number;
  winTrading: {
    /** Ranked matches a pair must share before either pattern is judged. */
    minMatches: number;
    /** Share of shared matches where one of the pair is 1st and the other last (table's highest placement). */
    firstLastRatio: number;
    /** Longest run of alternating wins (A, B, A, ...) among the pair's shared matches that one of them won. */
    alternatingRun: number;
  };
  sharedIp: {
    /** Distinct users on one ip_hash in the same match. */
    minUsers: number;
    /** Ranked matches where that happened. */
    minMatches: number;
  };
}

/** One ranked (or not: non-ranked input is ignored) match as the detector sees it. Bots have userId null. */
export interface ScanMatch {
  id: string; endedAt: Date; ranked: boolean;
  players: { userId: string | null; placement: number; ipHash: string | null }[];
}

/** A flag to queue. `subjectKey` = kind + sorted user ids, the open-flag dedupe key. */
export interface AbuseFlag {
  kind: 'win_trading' | 'shared_ip';
  userIds: string[];
  subjectKey: string;
  /** Latest contributing match: a flag dismissed after this is not re-raised. */
  lastAt: Date;
  /** Counts and match ids only; never an IP or ip_hash. */
  evidence: Record<string, unknown>;
}

const MAX_EVIDENCE_IDS = 20;
const flag = (kind: AbuseFlag['kind'], ids: Iterable<string>, ms: ScanMatch[], extra: Record<string, unknown>): AbuseFlag => {
  const userIds = [...new Set(ids)].sort();
  return {
    kind, userIds, subjectKey: `${kind}:${userIds.join(',')}`, lastAt: ms[ms.length - 1]!.endedAt,
    evidence: { matches: ms.length, matchIds: ms.slice(-MAX_EVIDENCE_IDS).map(m => m.id), ...extra },
  };
};

/**
 * Pure detector. Only ranked matches and human seats count (private rooms and bot games are never ranked).
 * Output is deterministic: sorted by subjectKey; matches are ordered by (endedAt, id) internally.
 */
export function detectAbuse(input: readonly ScanMatch[], cfg: AbuseConfig): AbuseFlag[] {
  const ms = input.filter(m => m.ranked)
    .sort((a, b) => a.endedAt.getTime() - b.endedAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const out = new Map<string, AbuseFlag>();
  const add = (f: AbuseFlag) => { if (!out.has(f.subjectKey)) out.set(f.subjectKey, f); };

  // Win trading: every human pair per match.
  const pairs = new Map<string, ScanMatch[]>();
  for (const m of ms) {
    const ids = [...new Set(m.players.flatMap(p => p.userId ? [p.userId] : []))].sort();
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = `${ids[i]},${ids[j]}`;
      pairs.set(k, [...(pairs.get(k) ?? []), m]);
    }
  }
  const w = cfg.winTrading;
  for (const [k, shared] of pairs) {
    if (shared.length < w.minMatches) continue;
    const [a, b] = k.split(',') as [string, string];
    let firstLast = 0, run = 0, best = 0, prev: string | null = null;
    for (const m of shared) {
      const last = Math.max(...m.players.map(p => p.placement));
      const pa = m.players.find(p => p.userId === a)!.placement, pb = m.players.find(p => p.userId === b)!.placement;
      if ((pa === 1 && pb === last) || (pb === 1 && pa === last)) firstLast++;
      const winner = pa === 1 ? a : pb === 1 ? b : null;
      if (winner) { run = winner !== prev ? run + 1 : 1; prev = winner; best = Math.max(best, run); }
    }
    const ratio = firstLast / shared.length;
    if (ratio >= w.firstLastRatio || best >= w.alternatingRun) add(flag('win_trading', [a, b], shared, { firstLast, ratio, alternatingRun: best }));
  }

  // Shared IP: per hash, matches where 2+ distinct users sat on it. Pool = every such user.
  // Indonesian mobile carriers put many subscribers behind one CGNAT address, and families/net cafes share one too:
  // this is a weak signal, so it only queues for review and never blocks anyone.
  const byHash = new Map<string, { ms: ScanMatch[]; users: Set<string> }>();
  for (const m of ms) {
    const groups = new Map<string, Set<string>>();
    for (const p of m.players) if (p.userId && p.ipHash) groups.set(p.ipHash, (groups.get(p.ipHash) ?? new Set()).add(p.userId));
    for (const [h, us] of groups) {
      if (us.size < cfg.sharedIp.minUsers) continue;
      const e = byHash.get(h) ?? { ms: [], users: new Set<string>() };
      e.ms.push(m); us.forEach(u => e.users.add(u)); byHash.set(h, e);
    }
  }
  for (const e of byHash.values()) if (e.ms.length >= cfg.sharedIp.minMatches) add(flag('shared_ip', e.users, e.ms, {}));

  return [...out.values()].sort((x, y) => (x.subjectKey < y.subjectKey ? -1 : 1));
}

/**
 * One scan: nulls ip_hash outside the window (retention), loads the window's ranked matches, inserts new flags.
 * Skips a subject with an open flag (partial unique index) or one reviewed after its latest evidence. Returns inserts.
 */
export async function scanAbuse(sql: Sql, cfg: AbuseConfig, now: Date = new Date()): Promise<number> {
  const since = new Date(now.getTime() - cfg.windowDays * 86_400_000);
  await sql`UPDATE match_players SET ip_hash = NULL WHERE ip_hash IS NOT NULL
    AND match_id IN (SELECT id FROM matches WHERE ended_at < ${since})`;
  const rows = await sql`
    SELECT m.id, m.ended_at, mp.user_id, mp.placement, mp.ip_hash FROM matches m JOIN match_players mp ON mp.match_id = m.id
    WHERE m.ranked AND m.ended_at >= ${since} AND mp.placement IS NOT NULL`;
  const byId = new Map<string, ScanMatch>();
  for (const r of rows) {
    const m = byId.get(r.id) ?? { id: r.id as string, endedAt: r.ended_at as Date, ranked: true, players: [] };
    m.players.push({ userId: r.user_id, placement: r.placement, ipHash: r.ip_hash });
    byId.set(m.id, m);
  }
  let inserted = 0;
  for (const f of detectAbuse([...byId.values()], cfg)) {
    const res = await sql`
      INSERT INTO abuse_flags (kind, user_ids, subject_key, evidence)
      SELECT ${f.kind}, ${f.userIds}::uuid[], ${f.subjectKey}, ${sql.json({ ...f.evidence, lastAt: f.lastAt.toISOString() } as never)}
      WHERE NOT EXISTS (SELECT 1 FROM abuse_flags WHERE subject_key = ${f.subjectKey} AND status <> 'open'
                        AND COALESCE(reviewed_at, created_at) >= ${f.lastAt})
      ON CONFLICT (subject_key) WHERE status = 'open' DO NOTHING`;
    inserted += res.count;
  }
  return inserted;
}

/**
 * Keyed IP pseudonym for a WS upgrade: HMAC-SHA256(key, client IP), 128 bits hex. Raw IPs are never stored. The key
 * must stay secret (the IPv4 space is small enough to brute-force an unkeyed hash). Client IP rule = auth.ts `ipOf`:
 * Caddy overwrites X-Forwarded-For, last entry wins. ponytail: same spoofing caveat as auth.ts if exposed without Caddy.
 */
export function ipHasher(key: string): (req: IncomingMessage) => string | null {
  return (req) => {
    const ip = String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress;
    return ip ? createHmac('sha256', key).update(`abuse-ip\u0000${ip}`).digest('hex').slice(0, 32) : null;
  };
}
