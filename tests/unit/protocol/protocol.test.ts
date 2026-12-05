// M2-E1-S01: wire schemas + runtime validation — arch §3 (reject on failure), §4 (discriminated unions); ADR-010.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAX_CLIENT_MESSAGE_CHARS, MAX_EVENTS_PER_BATCH, PROTOCOL_VERSION, ROOM_CODE_ALPHABET,
  encodeClientMessage, encodeServerMessage, parseClientMessage, parseServerMessage, viewFor,
  type ClientMessage, type ServerMessage,
} from '@numerouno/protocol';
import { startRound, validateConfig } from '@numerouno/rules';
import normal from '../../../data/config/modes/normal.json';

const config = { ...normal, players: 4 };
const v = PROTOCOL_VERSION;
const token = 'AAAAAAAAAAAAAAAAAAAAAA';

/** One valid sample per message type. */
const clientSamples: ClientMessage[] = [
  { v, type: 'hello', name: 'Budi' },
  { v, type: 'hello', name: 'Siti 🃏', auth: 'opaque' },
  { v, type: 'resume', token, lastSeq: 12 },
  { v, type: 'create', config: config as never, private: true },
  { v, type: 'join', code: 'ABC234' },
  { v, type: 'leave' }, { v, type: 'start' }, { v, type: 'ready' },
  { v, type: 'queue', mode: 'noMercy' },
  { v, type: 'kick', seat: 3 }, { v, type: 'transfer', seat: 1 },
  { v, type: 'addBot', level: 'kejam' },
  { v, type: 'setPrivate', private: false },
  { v, type: 'intent', id: 7, action: { type: 'play', player: 2, card: 41, color: 'red', target: 0 } },
  { v, type: 'intent', id: 8, action: { type: 'catch', player: 1 } },
  { v, type: 'emote', emote: 3 },
  { v, type: 'ping', t: 123.5 },
];
const serverSamples: ServerMessage[] = [
  { v, type: 'welcome', rulesVersion: 0 },
  { v, type: 'joined', code: 'ZZZ999', seat: 0, resumeToken: token },
  { v, type: 'roomUpdate', code: 'ABC234', host: 0, private: true, started: false, config: config as never, seats: [{ name: 'Budi', bot: false, connected: true, reconnecting: false, ready: false }, null] },
  { v, type: 'ack', id: 7 },
  { v, type: 'events', seq: 3, events: [{ type: 'CardsDrawn', player: 1, count: 2, cards: [1, 2] }, { type: 'CardsDrawn', player: 2, count: 3 }, { type: 'HandsRotated', direction: -1 }, { type: 'RoundEnded', winner: 2 }] },
  { v, type: 'snapshot', view: viewFor(startRound(validateConfig(config), 7, 0).state, 1) },
  { v, type: 'snapshot', view: viewFor(startRound(validateConfig(config), 7, 0).state, 'spectator') },
  { v, type: 'emote', seat: 2, emote: 0 },
  { v, type: 'emote', seat: null, name: 'Penonton', emote: 0 },
  { v, type: 'queueStatus', mode: 'noMercy', position: 1, size: 3, backfillAt: 1_030_000 },
  { v, type: 'queueStatus', mode: null, position: 0, size: 0, backfillAt: null },
  { v, type: 'error', code: 'illegalAction', id: 7 },
  { v, type: 'invite', code: 'ABCDEF', from: 'Ana' },
  { v, type: 'pong', t: 1 },
];

const reject = (m: unknown) => parseClientMessage(JSON.stringify(m));

describe('valid samples', () => {
  it.each(clientSamples.map(m => [m.type, m] as const))('client %s round-trips', (_, m) => {
    expect(parseClientMessage(encodeClientMessage(m))).toEqual({ ok: true, msg: m });
  });
  it.each(serverSamples.map(m => [m.type, m] as const))('server %s round-trips', (_, m) => {
    expect(parseServerMessage(encodeServerMessage(m))).toEqual({ ok: true, msg: m });
  });
});

describe('every client schema rejects malformed input', () => {
  it.each(clientSamples.map(m => [m.type, m] as const))('%s: extra key, wrong version, missing v', (_, m) => {
    expect(reject({ ...m, extra: 1 })).toMatchObject({ ok: false, reason: 'schema' });
    expect(reject({ ...m, v: 2 })).toMatchObject({ ok: false, reason: 'version' });
    const { v: _v, ...noV } = m;
    expect(reject(noV)).toMatchObject({ ok: false, reason: 'version' });
  });
  it.each(clientSamples.filter(m => Object.keys(m).length > 2).map(m => [m.type, m] as const))('%s: each required field missing', (_, m) => {
    for (const k of Object.keys(m).filter(k => k !== 'v' && k !== 'type' && k !== 'auth')) {
      const copy: Record<string, unknown> = { ...m }; delete copy[k];
      expect(reject(copy), k).toMatchObject({ ok: false, reason: 'schema' });
    }
  });
  it('wrong type tags', () => {
    for (const type of ['nope', 'Hello', '', 1, null]) expect(reject({ v, type })).toMatchObject({ ok: false, reason: 'schema' });
    expect(reject({ v, type: 'pong', t: 1 })).toMatchObject({ ok: false }); // server-only type
  });
  it('non-JSON, non-object and oversized frames', () => {
    expect(parseClientMessage('{')).toMatchObject({ ok: false, reason: 'json' });
    for (const raw of ['null', '1', '"x"', '[]']) expect(parseClientMessage(raw)).toMatchObject({ ok: false, reason: 'version' });
    expect(parseClientMessage(' '.repeat(MAX_CLIENT_MESSAGE_CHARS + 1))).toMatchObject({ ok: false, reason: 'tooLarge' });
  });
  it('bounds: names, room codes, tokens, seats, cards, emotes', () => {
    for (const name of ['', 'x'.repeat(25), 'a\u0000b', 'a‮b', 7]) expect(reject({ v, type: 'hello', name }), String(name)).toMatchObject({ ok: false });
    for (const code of ['ABC23', 'ABC2345', 'abc234', 'ABC0O1', 'ABCI23']) expect(reject({ v, type: 'join', code }), code).toMatchObject({ ok: false });
    for (const t of [token + 'A', 'A'.repeat(21), 'A'.repeat(21) + '=']) expect(reject({ v, type: 'resume', token: t, lastSeq: 0 })).toMatchObject({ ok: false });
    for (const seat of [-1, 10, 1.5, '1']) expect(reject({ v, type: 'kick', seat })).toMatchObject({ ok: false });
    expect(reject({ v, type: 'emote', emote: 16 })).toMatchObject({ ok: false });
    expect(reject({ v, type: 'hello', name: 'a', auth: 'x'.repeat(2049) })).toMatchObject({ ok: false });
    expect(reject({ v, type: 'ping', t: null })).toMatchObject({ ok: false });
  });
  it('intent: action must match a rules Action exactly', () => {
    const bad = [
      { type: 'play', player: 0 }, { type: 'play', player: 0, card: -1 }, { type: 'play', player: 0, card: 1024 },
      { type: 'play', player: 0, card: 1, color: 'purple' }, { type: 'play', player: 0, card: 1, coin: false },
      { type: 'draw', player: 0, card: 1 }, { type: 'startRound', player: 0 }, { type: 'pass' }, null, [],
    ];
    for (const action of bad) expect(reject({ v, type: 'intent', id: 1, action }), JSON.stringify(action)).toMatchObject({ ok: false, reason: 'schema' });
  });
  it('create: config goes through rules validateConfig (AC-14)', () => {
    expect(reject({ v, type: 'create', private: true, config: { ...config, players: 11 } })).toMatchObject({ ok: false, detail: expect.stringContaining('players') });
    expect(reject({ v, type: 'create', private: true, config: { ...config, bogus: 1 } })).toMatchObject({ ok: false, detail: expect.stringContaining('unknown knob') });
  });
});

describe('server schemas reject malformed input', () => {
  const bad = (m: unknown) => parseServerMessage(JSON.stringify(m));
  it.each(serverSamples.map(m => [m.type, m] as const))('%s: extra key and wrong version', (_, m) => {
    expect(bad({ ...m, extra: 1 })).toMatchObject({ ok: false, reason: 'schema' });
    expect(bad({ ...m, v: 0 })).toMatchObject({ ok: false, reason: 'version' });
  });
  it('events: unknown event, bad field, batch cap', () => {
    expect(bad({ v, type: 'events', seq: 0, events: [{ type: 'Nope' }] })).toMatchObject({ ok: false });
    expect(bad({ v, type: 'events', seq: 0, events: [{ type: 'HandsRotated', direction: 0 }] })).toMatchObject({ ok: false });
    const many = Array.from({ length: MAX_EVENTS_PER_BATCH + 1 }, () => ({ type: 'TurnChanged', player: 0 }));
    expect(bad({ v, type: 'events', seq: 0, events: many })).toMatchObject({ ok: false });
    expect(bad({ v, type: 'events', seq: 0, events: many.slice(1) })).toMatchObject({ ok: true });
    expect(bad({ v, type: 'error', code: 'whatever' })).toMatchObject({ ok: false });
  });
});

describe('property: generated valid messages round-trip', () => {
  const seat = fc.integer({ min: 0, max: 9 });
  const card = fc.integer({ min: 0, max: 1023 });
  const color = fc.constantFrom('red', 'yellow', 'green', 'blue' as const);
  const code = fc.string({ unit: fc.constantFrom(...ROOM_CODE_ALPHABET), minLength: 6, maxLength: 6 });
  const name = fc.string({ unit: fc.constantFrom(...'abcXYZ019 _-éß漢'), minLength: 1, maxLength: 24 });
  const action = fc.oneof(
    fc.record({ type: fc.constant('play' as const), player: seat, card, color, top: card, target: seat, discard: color, coin: fc.constant(true as const) }, { requiredKeys: ['type', 'player', 'card'] }),
    fc.record({ type: fc.constantFrom('draw', 'pass', 'coin', 'call', 'catch' as const), player: seat }),
  );
  const client: fc.Arbitrary<ClientMessage> = fc.oneof(
    fc.record({ v: fc.constant(v), type: fc.constant('hello' as const), name }),
    fc.record({ v: fc.constant(v), type: fc.constant('join' as const), code }),
    fc.record({ v: fc.constant(v), type: fc.constant('intent' as const), id: fc.nat({ max: 100_000 }), action }),
    fc.record({ v: fc.constant(v), type: fc.constantFrom('kick', 'transfer' as const), seat }),
  ) as fc.Arbitrary<ClientMessage>;
  const event = fc.oneof(
    fc.record({ type: fc.constant('CardsDiscarded' as const), player: seat, cards: fc.array(card, { maxLength: 30 }) }),
    fc.record({ type: fc.constant('CardsDrawn' as const), player: seat, count: fc.nat({ max: 30 }), cards: fc.array(card, { maxLength: 30 }) }, { requiredKeys: ['type', 'player', 'count'] }),
    fc.record({ type: fc.constant('CallCaught' as const), by: seat, offender: seat }),
    fc.record({ type: fc.constant('CardPlayed' as const), player: seat, card, color }, { requiredKeys: ['type', 'player', 'card'] }),
  );
  const server = fc.record({ v: fc.constant(v), type: fc.constant('events' as const), seq: fc.nat({ max: 100_000 }), events: fc.array(event, { maxLength: 20 }) }) as fc.Arbitrary<ServerMessage>;

  it('client', () => fc.assert(fc.property(client, m => { expect(parseClientMessage(encodeClientMessage(m))).toEqual({ ok: true, msg: m }); }), { seed: 62 }));
  it('server', () => fc.assert(fc.property(server, m => { expect(parseServerMessage(encodeServerMessage(m))).toEqual({ ok: true, msg: m }); }), { seed: 62 }));
  it('arbitrary strings never throw', () => fc.assert(fc.property(fc.string({ maxLength: 200 }), raw => { expect(parseClientMessage(raw).ok).toBe(false); }), { seed: 62 }));
});
