// M2-E2-S01: real server on port 0, Node's built-in WebSocket as client. Clock frozen so rate limiting is deterministic.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_CLIENT_MESSAGE_CHARS, PROTOCOL_VERSION, encodeClientMessage, parseServerMessage, type ServerMessage } from '@numerouno/protocol';
import { DEFAULT_LIMITS, createServer, type RunningServer } from '../../../src/server/index';

let server: RunningServer;
let now = 0;
const seen: string[] = [];
const sockets: WebSocket[] = [];

beforeEach(async () => {
  now = 0;
  seen.length = 0;
  server = await createServer({ port: 0, host: '127.0.0.1', clock: () => now, onMessage: (_c, m) => seen.push(m.type) });
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server.close();
});

/** Opens a client that queues every server message and records the close code. */
async function connect() {
  const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}`);
  sockets.push(ws);
  const inbox: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  const closed = new Promise<number>((r) => ws.addEventListener('close', (e) => r(e.code)));
  ws.addEventListener('message', (e) => {
    const r = parseServerMessage(String(e.data));
    if (!r.ok) throw new Error(r.detail);
    inbox.push(r.msg);
    waiters.splice(0).forEach((w) => w());
  });
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const next = async (): Promise<ServerMessage> => {
    while (!inbox.length) await new Promise<void>((r) => waiters.push(r));
    return inbox.shift()!;
  };
  return { ws, inbox, next, closed };
}
const ping = (t: number) => encodeClientMessage({ v: PROTOCOL_VERSION, type: 'ping', t });

describe('ws server skeleton', () => {
  it('GET /healthz → 200', async () => {
    const res = await fetch(`http://127.0.0.1:${server.address.port}/healthz`);
    expect(res.status).toBe(200);
  });

  it('ping → pong with the same t', async () => {
    const c = await connect();
    c.ws.send(ping(42));
    expect(await c.next()).toEqual({ v: PROTOCOL_VERSION, type: 'pong', t: 42 });
  });

  it('valid non-ping messages reach the dispatch hook', async () => {
    const c = await connect();
    c.ws.send(encodeClientMessage({ v: PROTOCOL_VERSION, type: 'ready' }));
    c.ws.send(ping(1));
    await c.next();
    expect(seen).toEqual(['ready']);
  });

  it('malformed JSON / bad version → error, connection stays open', async () => {
    const c = await connect();
    c.ws.send('{nope');
    expect(await c.next()).toMatchObject({ type: 'error', code: 'badMessage' });
    c.ws.send(JSON.stringify({ v: 99, type: 'ping', t: 0 }));
    expect(await c.next()).toMatchObject({ type: 'error', code: 'badVersion' });
    c.ws.send(ping(7));
    expect(await c.next()).toMatchObject({ type: 'pong', t: 7 });
  });

  it('frame over the protocol char cap → error (not dispatched)', async () => {
    const c = await connect();
    c.ws.send(JSON.stringify({ v: PROTOCOL_VERSION, type: 'ping', t: 0, pad: 'x'.repeat(MAX_CLIENT_MESSAGE_CHARS) }));
    expect(await c.next()).toMatchObject({ type: 'error', code: 'badMessage' });
  });

  it('frame over ws maxPayload → closed with 1009', async () => {
    const c = await connect();
    c.ws.send('x'.repeat(DEFAULT_LIMITS.maxPayloadBytes + 1));
    expect(await c.closed).toBe(1009);
  });

  it('flood at a frozen clock: burst passes, then rateLimited, then close 1008', async () => {
    const c = await connect();
    const { burst, maxStrikes } = DEFAULT_LIMITS;
    for (let i = 0; i < burst + maxStrikes + 5; i++) c.ws.send(ping(i));
    expect(await c.closed).toBe(1008);
    expect(c.inbox.filter((m) => m.type === 'pong')).toHaveLength(burst);
    expect(c.inbox.filter((m) => m.type === 'error' && m.code === 'rateLimited')).toHaveLength(maxStrikes - 1);
  });

  it('refills over time: after 1 s another burst is allowed', async () => {
    const c = await connect();
    for (let i = 0; i < DEFAULT_LIMITS.burst; i++) c.ws.send(ping(i));
    for (let i = 0; i < DEFAULT_LIMITS.burst; i++) await c.next();
    now += 1000;
    c.ws.send(ping(99));
    expect(await c.next()).toMatchObject({ type: 'pong', t: 99 });
  });
});
