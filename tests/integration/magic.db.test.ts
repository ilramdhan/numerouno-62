// Real-Postgres check for magic-link redemption (M3-E1-S02). Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('magic link repo (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS magic_test CASCADE; CREATE SCHEMA magic_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dmagic_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS magic_test CASCADE'); await sql.end(); });

  it('two concurrent redeems: exactly one wins; the guest is upgraded in place', async () => {
    const users = pgUsers(sql), now = Date.now();
    const guest = await users.findOrCreateGuest('mk', 'Ana');
    await users.createMagicLink('h1', 'a@b.co', guest.id, now + 60_000);
    const res = await Promise.all([users.redeemMagicLink('h1', now), users.redeemMagicLink('h1', now)]);
    expect(res.filter(Boolean)).toHaveLength(1);
    expect(res.find(Boolean)).toEqual({ ...guest, isGuest: false });
    const [c] = await sql`SELECT count(*)::int AS n FROM auth_identities WHERE provider_subject = 'a@b.co'`;
    expect(c!.n).toBe(1);
  });
  it('expired token fails; existing identity signs into its account; no requester creates a user', async () => {
    const users = pgUsers(sql), now = Date.now();
    await users.createMagicLink('h2', 'a@b.co', null, now - 1);
    expect(await users.redeemMagicLink('h2', now)).toBeNull();
    const other = await users.findOrCreateGuest('mk2', 'B');
    await users.createMagicLink('h3', 'a@b.co', other.id, now + 60_000);
    const u = await users.redeemMagicLink('h3', now);
    expect(u!.id).not.toBe(other.id);
    await users.createMagicLink('h4', 'new@b.co', null, now + 60_000);
    expect(await users.redeemMagicLink('h4', now)).toMatchObject({ isGuest: false });
  });
});
