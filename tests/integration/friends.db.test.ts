// Real-Postgres check for pgFriends (M3-E3-S01), both user_a<user_b orderings. Skipped without DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, migrate, type Sql } from '../../src/server/db';
import { pgFriends } from '../../src/server/friends';
import { pgUsers } from '../../src/server/users';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('pgFriends (postgres)', () => {
  let sql: Sql;
  beforeAll(async () => {
    const boot = connect(url!);
    await boot.unsafe('DROP SCHEMA IF EXISTS friends_test CASCADE; CREATE SCHEMA friends_test');
    await boot.end();
    sql = connect(`${url}${url!.includes('?') ? '&' : '?'}options=-csearch_path%3Dfriends_test,public`);
    await migrate(sql);
  });
  afterAll(async () => { await sql.unsafe('DROP SCHEMA IF EXISTS friends_test CASCADE'); await sql.end(); });

  it('request/accept/block/remove work whichever id is smaller', async () => {
    const users = pgUsers(sql), f = pgFriends(sql);
    const ids = [(await users.findOrCreateGuest('fr-key-aaaaaaaaaaaaaaaa', 'A')).id, (await users.findOrCreateGuest('fr-key-bbbbbbbbbbbbbbbb', 'B')).id].sort();
    const [lo, hi] = ids as [string, string];
    const handle = async (id: string) => (await f.list(id))!.handle;
    for (const [from, to] of [[lo, hi], [hi, lo]] as const) {
      expect(await f.request(from, await handle(to))).toBe('pending');
      expect(await f.request(from, await handle(to))).toBe('already');
      expect((await f.list(to))!.incoming.map(p => p.id)).toEqual([from]);
      expect(await f.accept(from, to)).toBe(false);
      expect(await f.accept(to, from)).toBe(true);
      const l = (await f.list(from, () => ({ online: true, inGame: false })))!;
      expect(l.friends[0]).toMatchObject({ id: to, online: true });
      expect(await f.block(from, to)).toBe(true);
      expect(await f.request(to, (await handle(from)).toUpperCase())).toBe('unknown'); // citext, and the block hides
      expect((await f.list(to))!.friends).toEqual([]);
      expect((await f.list(from))!.blocked.map(p => p.id)).toEqual([to]);
      await f.remove(to, from); // not the blocker: stays
      expect((await f.list(from))!.blocked).toHaveLength(1);
      await f.remove(from, to);
      expect((await sql`SELECT 1 FROM friendships`).length).toBe(0);
    }
    expect(await f.request(lo, 'nobody')).toBe('unknown');
    expect(await f.request(lo, await handle(lo))).toBe('self');
    expect(await f.block(lo, '00000000-0000-0000-0000-000000000000')).toBe(false);
  });
});
