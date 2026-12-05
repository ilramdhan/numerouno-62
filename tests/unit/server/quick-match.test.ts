// M2-E4-S01 quick match: FIFO per rule mode, room at 4, bot backfill after the wait, ranked flag (ADR-007).
// Manual clock + scheduler: nothing here waits on real time.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { validateConfig, type RoomConfig } from '@numerouno/rules';
import type { Conn } from '../../../src/server/index';
import { QUICK_MATCH_SEATS, RoomManager, type QueueMode } from '../../../src/server/rooms';

const preset = (m: QueueMode): RoomConfig => validateConfig({ ...JSON.parse(readFileSync(new URL(`../../../data/config/modes/${m}.json`, import.meta.url), 'utf8')), players: QUICK_MATCH_SEATS });
const WAIT_MS = 30_000;

function bytes(seed = 1) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}
type FakeConn = Conn & { inbox: ServerMessage[]; last<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }> | undefined };
let nextId = 1;
function conn(): FakeConn {
  const inbox: ServerMessage[] = [];
  return { id: nextId++, inbox, send: (m) => inbox.push(m), close: () => {}, last: (t) => inbox.filter(m => m.type === t).at(-1) as any };
}

function setup() {
  let now = 1_000_000;
  const timers: { fn: () => void; at: number }[] = [];
  const rooms = new RoomManager({
    randomBytes: bytes(), botDelayMs: 5, now: () => now,
    schedule: (fn, ms) => timers.push({ fn, at: now + ms }),
    quickMatch: { presets: { noMercy: preset('noMercy'), normal: preset('normal') }, waitMs: WAIT_MS },
  });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const queue = (mode: QueueMode = 'noMercy', name?: string) => {
    const c = conn();
    if (name) send(c, { type: 'hello', name });
    send(c, { type: 'queue', mode });
    return c;
  };
  /** Advances the clock, firing due timers in order (only the queue's matter here; bots/turns stay idle until due). */
  const advance = (ms: number) => {
    now += ms;
    for (let t = timers.findIndex(t => t.at <= now); t >= 0; t = timers.findIndex(t => t.at <= now)) timers.splice(t, 1)[0]!.fn();
  };
  return { rooms, send, queue, advance, roomOf: (c: FakeConn) => rooms.roomFor(c) };
}

describe('quick match', () => {
  it('queue ack: position, size and backfill deadline', () => {
    const { queue } = setup();
    const a = queue(), b = queue();
    expect(a.last('queueStatus')).toMatchObject({ mode: 'noMercy', position: 1, size: 2, backfillAt: 1_000_000 + WAIT_MS });
    expect(b.last('queueStatus')).toMatchObject({ mode: 'noMercy', position: 2, size: 2 });
  });

  it('4th player forms a started room at once, seated in FIFO order, ranked', () => {
    const { queue, roomOf } = setup();
    const cs = ['A', 'B', 'C', 'D'].map(n => queue('noMercy', n));
    const room = roomOf(cs[0]!)!;
    expect(room).toBeDefined();
    expect(cs.map(c => roomOf(c))).toEqual([room, room, room, room]);
    expect(room.phase).toBe('playing');
    expect(room.seats.map(s => s?.name)).toEqual(['A', 'B', 'C', 'D']);
    expect(room.seats.every(s => s && !s.bot)).toBe(true);
    expect(room.config.mode).toBe('noMercy');
    expect(room.ranked).toBe(true);
    expect(cs[3]!.last('snapshot')).toBeDefined();
  });

  it('FIFO: a 5th player waits for the next room, now at the head', () => {
    const { queue, roomOf } = setup();
    const cs = Array.from({ length: 5 }, () => queue());
    expect(roomOf(cs[4]!)).toBeUndefined();
    expect(cs[4]!.last('queueStatus')).toMatchObject({ position: 1, size: 1 });
  });

  it('modes never mix', () => {
    const { queue, roomOf } = setup();
    const nm = [queue('noMercy'), queue('noMercy'), queue('noMercy')];
    const n = [queue('normal'), queue('normal'), queue('normal')];
    expect([...nm, ...n].every(c => !roomOf(c))).toBe(true);
    const last = queue('normal');
    expect(roomOf(last)!.config.mode).toBe('normal');
    expect(n.every(c => roomOf(c) === roomOf(last))).toBe(true);
    expect(nm.every(c => !roomOf(c))).toBe(true);
  });

  it('backfill: after the wait, bots fill the seats; not before', () => {
    const { queue, advance, roomOf } = setup();
    const a = queue(), b = queue();
    advance(WAIT_MS - 1);
    expect(roomOf(a)).toBeUndefined();
    advance(1);
    const room = roomOf(a)!;
    expect(roomOf(b)).toBe(room);
    expect(room.phase).toBe('playing');
    expect(room.seats.map(s => s?.bot ?? null)).toEqual([null, null, 'lihai', 'lihai']);
    expect(room.ranked).toBe(true); // 2+ humans
  });

  it('the wait is measured from the head: a later joiner does not restart it', () => {
    const { queue, advance, roomOf } = setup();
    const a = queue();
    advance(20_000);
    const b = queue();
    advance(10_000);
    expect(roomOf(b)).toBe(roomOf(a));
  });

  it('a lone player gets a bot game: started, but never ranked', () => {
    const { queue, advance, roomOf } = setup();
    const a = queue();
    advance(WAIT_MS);
    expect(roomOf(a)!.seats.filter(s => s?.bot)).toHaveLength(3);
    expect(roomOf(a)!.ranked).toBe(false);
  });

  it('leave while queued: removed, gets mode null, the next head gets a fresh wait', () => {
    const { queue, send, advance, roomOf } = setup();
    const a = queue();
    advance(20_000);
    const b = queue();
    send(a, { type: 'leave' });
    expect(a.last('queueStatus')).toMatchObject({ mode: null, position: 0, size: 0, backfillAt: null });
    expect(b.last('queueStatus')).toMatchObject({ position: 1, size: 1, backfillAt: 1_020_000 + WAIT_MS });
    advance(10_000); // a's old deadline: nothing forms
    expect(roomOf(b)).toBeUndefined();
    advance(20_000);
    expect(roomOf(b)).toBeDefined();
    expect(roomOf(a)).toBeUndefined();
  });

  it('disconnect while queued: dropped from the queue, never seated', () => {
    const { rooms, queue, advance, roomOf } = setup();
    const a = queue(), b = queue(), c = queue();
    rooms.disconnect(b);
    const d = queue(); // only 3 left queued: no room yet
    expect(roomOf(a)).toBeUndefined();
    const e = queue();
    const room = roomOf(a)!;
    expect([c, d, e].every(x => roomOf(x) === room)).toBe(true);
    expect(roomOf(b)).toBeUndefined();
    advance(WAIT_MS);
    expect(roomOf(b)).toBeUndefined();
  });

  it('cannot queue twice, from a room, or for a mode without a preset', () => {
    const { send, queue } = setup();
    const a = queue();
    send(a, { type: 'queue', mode: 'normal' });
    expect(a.last('error')).toMatchObject({ code: 'invalidRequest' });
    const h = conn();
    send(h, { type: 'create', config: preset('noMercy'), private: false });
    send(h, { type: 'queue', mode: 'noMercy' });
    expect(h.last('error')).toMatchObject({ code: 'invalidRequest' });
    expect(queue('allWild').last('error')).toMatchObject({ code: 'invalidRequest' });
  });

  it('ranked is never set on created rooms, public or private', () => {
    const { rooms, send } = setup();
    for (const priv of [true, false]) {
      const h = conn();
      send(h, { type: 'create', config: preset('noMercy'), private: priv });
      expect(rooms.roomFor(h)!.ranked).toBe(false);
    }
  });
});
