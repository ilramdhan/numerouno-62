// Real-Postgres check for Google identity create/link (M3-E1-S03). Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('signInGoogle (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS google_test CASCADE; CREATE SCHEMA google_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dgoogle_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS google_test CASCADE'); await sql.end(); });

  it('upgrades a guest, is idempotent, links a verified email to a magic account, merges a later guest', async () => {
    const users = pgUsers(sql), now = Date.now();
    const g = await users.findOrCreateGuest('gk', 'G');
    const a = await users.signInGoogle({ subject: 's1', email: 'u@x.co', emailVerified: true }, g.id);
    expect(a).toMatchObject({ id: g.id, isGuest: false });
    expect(await users.signInGoogle({ subject: 's1', email: 'u@x.co', emailVerified: true }, null)).toMatchObject({ id: g.id });

    await users.createMagicLink('mm', 'm@x.co', null, now + 60_000);
    const m = (await users.redeemMagicLink('mm', now))!;
    const linked = await users.signInGoogle({ subject: 's2', email: 'm@x.co', emailVerified: true }, null);
    expect(linked.id).toBe(m.id);
    const g2 = await users.findOrCreateGuest('gk2', 'G2');
    expect(await users.signInGoogle({ subject: 's2', email: 'm@x.co', emailVerified: false }, g2.id)).toMatchObject({ id: m.id, mergedFrom: g2.id });
    expect(await sql`SELECT provider FROM auth_identities WHERE user_id = ${m.id} ORDER BY provider`).toEqual([{ provider: 'google' }, { provider: 'magic_link' }]);
  });
});
