// Postgres access (M3-E2-S01): connect + a minimal forward-only SQL migration runner.
import { readdirSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

/** The postgres.js client type. */
export type Sql = postgres.Sql;

/** Opens a postgres.js client (lazy: connects on first query). Error notices are muted. */
export function connect(url: string): Sql {
  return postgres(url, { onnotice: () => {} });
}

// Arbitrary constant key for the migration advisory lock.
const LOCK_KEY = 7_265_001;

/**
 * Applies every unapplied `NNN_name.sql` in `dir` (default: ./migrations), in filename order, each in its own
 * transaction, and records it in `schema_migrations`. A session advisory lock serialises concurrent starters.
 * Idempotent: a second run applies nothing. Returns the versions applied by this call.
 */
export async function migrate(sql: Sql, dir: URL = new URL('./migrations/', import.meta.url)): Promise<string[]> {
  const files = readdirSync(dir).filter(f => /^\d+_.+\.sql$/.test(f)).sort();
  const applied: string[] = [];
  // Advisory locks are per-session, so pin one connection for lock, checks and unlock.
  await sql.reserve().then(async (conn) => {
    try {
      await conn`SELECT pg_advisory_lock(${LOCK_KEY})`;
      await conn`CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
      const done = new Set((await conn`SELECT version FROM schema_migrations`).map(r => r.version as string));
      for (const f of files) {
        if (done.has(f)) continue;
        const body = readFileSync(new URL(f, dir), 'utf8');
        await conn.unsafe('BEGIN');
        try {
          await conn.unsafe(body);
          await conn`INSERT INTO schema_migrations (version) VALUES (${f})`;
          await conn.unsafe('COMMIT');
        } catch (e) {
          await conn.unsafe('ROLLBACK');
          throw new Error(`migration ${f} failed: ${(e as Error).message}`);
        }
        applied.push(f);
      }
    } finally {
      await conn`SELECT pg_advisory_unlock(${LOCK_KEY})`.catch(() => {});
      conn.release();
    }
  });
  return applied;
}
