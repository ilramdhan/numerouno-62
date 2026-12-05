// Real-Postgres check for the users repo (M3-E1-S01). Skipped without DATABASE_URL.
// Run: DATABASE_URL=postgres://... pnpm exec vitest run auth.db
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('users repo (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS auth_test CASCADE; CREATE SCHEMA auth_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dauth_test,public`);
    await migrate(sql);
  });
  afterAll(async () => {
    await sql.unsafe('DROP SCHEMA IF EXISTS auth_test CASCADE');
    await sql.end();
  });

  it('findOrCreateGuest is idempotent per device key, also under concurrency', async () => {
    const users = pgUsers(sql);
    const all = await Promise.all(Array.from({ length: 5 }, (_, i) => users.findOrCreateGuest('key-a', `N${i}`)));
    expect(new Set(all.map(u => u.id)).size).toBe(1);
    expect(all[0]!.isGuest).toBe(true);
    const other = await users.findOrCreateGuest('key-b', 'B');
    expect(other.id).not.toBe(all[0]!.id);
    expect(await users.getUser(other.id)).toEqual(other);
    expect(await users.getUser('00000000-0000-0000-0000-000000000000')).toBeNull();
    const [r] = await sql`SELECT handle FROM users WHERE id = ${other.id}`;
    expect(r!.handle).toMatch(/^tamu-[a-z2-7]{8}$/);
  });
});
