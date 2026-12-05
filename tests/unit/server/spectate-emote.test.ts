// M2-E4-S02: late joiners spectate (all-hands-hidden view, no acting), emotes (validation, rate limit, broadcast), client mute filter.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, parseClientMessage, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { validateConfig } from '@numerouno/rules';
import type { Conn } from '../../../src/server/index';
import { RoomManager } from '../../../src/server/rooms';
import { EMOTE_IDS, isMuted, senderKey } from '../../../src/client/net/emotes';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const emotesCfg = JSON.parse(readFileSync(new URL('../../../data/config/emotes.json', import.meta.url), 'utf8'));
let x = 5;
const bytes = (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
type Fake = Conn & { inbox: ServerMessage[]; of<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }>[] };
let id = 1;
const conn = (): Fake => { const inbox: ServerMessage[] = []; return { id: id++, inbox, send: m => inbox.push(m), close() {}, of: t => inbox.filter(m => m.type === t) as never }; };

function setup() {
  let now = 0;
  const rooms = new RoomManager({ randomBytes: bytes, schedule: () => {}, now: () => now, emotes: { count: EMOTE_IDS.length, burst: emotesCfg.burst, perSec: emotesCfg.perSec } });
  const send = (c: Fake, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const a = conn(), b = conn();
  send(a, { type: 'create', config: validateConfig({ ...preset, players: 2 }), private: false });
  const code = a.of('joined')[0]!.code;
  send(b, { type: 'join', code });
  send(a, { type: 'start' });
  const late = conn();
  send(late, { type: 'hello', name: 'Penonton' });
  send(late, { type: 'join', code });
  return { rooms, send, a, b, late, code, tick: (ms: number) => { now += ms; } };
}
const err = (c: Fake) => c.of('error').at(-1);

describe('spectators', () => {
  it('late joiner of a started room gets a seatless, handless, actionless snapshot and no joined/token', () => {
    const { late, a } = setup();
    expect(late.of('joined')).toHaveLength(0);
    const view = late.of('snapshot')[0]!.view;
    expect(view).toMatchObject({ seat: null, hand: [], legal: [], drawn: null });
    expect(JSON.stringify(view)).not.toContain(JSON.stringify(a.of('snapshot')[0]!.view.hand)); // no hand leaked
    expect(late.of('roomUpdate').at(-1)!.seats).toHaveLength(2);
  });
  it('every act intent from a spectator is rejected with illegalAction and changes nothing', () => {
    const { late, send, rooms, code } = setup();
    const seq = rooms.get(code)!.game!.seq;
    for (const t of ['play', 'draw', 'pass', 'call', 'catch', 'forfeit'] as const)
      send(late, { type: 'intent', id: 1, action: (t === 'play' ? { type: t, player: 0, card: 0 } : { type: t, player: 0 }) as never });
    expect(late.of('error').map(e => e.code)).toEqual(Array(6).fill('illegalAction'));
    expect(rooms.get(code)!.game!.seq).toBe(seq);
  });
  it('a spectator cannot ready (round running); the next action reaches it as events + spectator snapshot', () => {
    const { late, send, a, b, rooms, code } = setup();
    send(late, { type: 'ready' });
    expect(err(late)).toMatchObject({ code: 'roomStarted' });
    const g = rooms.get(code)!.game!, who = g.current === 0 ? a : b;
    const before = late.of('snapshot').length;
    send(who, { type: 'intent', id: 1, action: who.of('snapshot').at(-1)!.view.legal[0]! });
    expect(late.of('snapshot').length).toBe(before + 1);
    expect(late.of('snapshot').at(-1)!.view.seat).toBeNull();
  });
  it('a ranked room is closed to late joiners', () => {
    const { rooms, send, code, a } = setup();
    rooms.get(code)!.ranked = true;
    const c = conn(); send(c, { type: 'join', code });
    expect(err(c)).toMatchObject({ code: 'roomNotFound' });
    void a;
  });
});

describe('emotes', () => {
  it('data: ~12 unique chip ids', () => { expect(EMOTE_IDS).toHaveLength(12); expect(new Set(EMOTE_IDS).size).toBe(12); });
  it('wire: an id past the list is a schema error', () => {
    expect(parseClientMessage(JSON.stringify({ v, type: 'emote', emote: 3 })).ok).toBe(true);
    expect(parseClientMessage(JSON.stringify({ v, type: 'emote', emote: 99 })).ok).toBe(false);
    expect(parseClientMessage(JSON.stringify({ v, type: 'emote', emote: -1 })).ok).toBe(false);
  });
  it('server: id beyond the configured chips is rejected; valid ones broadcast with seat / spectator name to all', () => {
    const { a, b, late, send } = setup();
    send(a, { type: 'emote', emote: 12 });
    expect(err(a)).toMatchObject({ code: 'invalidRequest' });
    send(a, { type: 'emote', emote: 2 }); send(late, { type: 'emote', emote: 5 });
    for (const c of [a, b, late]) expect(c.of('emote')).toEqual([{ v, type: 'emote', seat: 0, emote: 2 }, { v, type: 'emote', seat: null, name: 'Penonton', emote: 5 }]);
  });
  it('rate limit: burst then rateLimited, refills with the injected clock, per connection', () => {
    const { a, b, send, tick } = setup();
    for (let i = 0; i < emotesCfg.burst; i++) send(a, { type: 'emote', emote: 0 });
    expect(a.of('error')).toHaveLength(0);
    send(a, { type: 'emote', emote: 0 });
    expect(err(a)).toMatchObject({ code: 'rateLimited' });
    send(b, { type: 'emote', emote: 0 }); // other connection unaffected
    expect(err(b)).toBeUndefined();
    tick(1000 / emotesCfg.perSec - 1); send(a, { type: 'emote', emote: 0 });
    expect(a.of('error')).toHaveLength(2);
    tick(1); send(a, { type: 'emote', emote: 0 });
    expect(a.of('error')).toHaveLength(2);
  });
  it('emote outside a room ⇒ notInRoom', () => {
    const { send } = setup(); const c = conn();
    send(c, { type: 'emote', emote: 0 });
    expect(err(c)).toMatchObject({ code: 'notInRoom' });
  });
});

describe('client mute filter', () => {
  it('drops muted seats / spectator names and unknown ids only', () => {
    const muted = new Set([senderKey({ seat: 1 }), senderKey({ seat: null, name: 'Jahil' })]);
    expect(isMuted(muted, { seat: 1, emote: 0 })).toBe(true);
    expect(isMuted(muted, { seat: 2, emote: 0 })).toBe(false);
    expect(isMuted(muted, { seat: null, name: 'Jahil', emote: 0 })).toBe(true);
    expect(isMuted(muted, { seat: null, name: 'Lain', emote: 0 })).toBe(false);
    expect(isMuted(muted, { seat: 2, emote: 40 })).toBe(true);
  });
});
