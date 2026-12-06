// M4-E4-S01: /metrics WS counters that deploy/ops.sh alerts on (connects, open, failed upgrades, socket errors).
import { afterEach, beforeEach, expect, it } from 'vitest';
import { connect as tcp } from 'node:net';
import { createServer, type RunningServer } from '../../../src/server/index';

let server: RunningServer;
beforeEach(async () => { server = await createServer({ port: 0, host: '127.0.0.1', limits: { maxPayloadBytes: 64 } }); });
afterEach(async () => { await server.close(); });

const url = (p = '') => `http://127.0.0.1:${server.address.port}${p}`;
const metrics = async () => (await fetch(url('/metrics'))).json();
const until = async (ok: () => boolean) => { while (!ok()) await new Promise((r) => setTimeout(r, 5)); };

/** Sends a raw upgrade request with an unsupported Sec-WebSocket-Version; resolves with the status line. */
const badUpgrade = () => new Promise<string>((resolve, reject) => {
  const s = tcp(server.address.port, '127.0.0.1', () => s.write(
    'GET / HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n'
    + 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 99\r\n\r\n'));
  let buf = '';
  s.on('data', (d) => { buf += d; });
  s.on('close', () => resolve(buf.split('\r\n')[0]!));
  s.on('error', reject);
});

it('starts at zero and serves JSON on GET /metrics', async () => {
  expect(await metrics()).toEqual({ wsOpen: 0, wsConnects: 0, wsUpgradeFailures: 0, wsErrors: 0 });
});

it('counts connects and open sockets, and decrements on close', async () => {
  const ws = new WebSocket(url().replace('http', 'ws'));
  await new Promise((r) => ws.addEventListener('open', r));
  await until(() => server.metrics.wsOpen === 1);
  expect(await metrics()).toMatchObject({ wsOpen: 1, wsConnects: 1 });
  ws.close();
  await until(() => server.metrics.wsOpen === 0);
  expect(server.metrics.wsConnects).toBe(1);
});

it('counts a rejected upgrade and still answers it with 400', async () => {
  expect(await badUpgrade()).toBe('HTTP/1.1 400 Bad Request');
  expect(server.metrics.wsUpgradeFailures).toBe(1);
});

it('counts a socket error (oversize frame)', async () => {
  const ws = new WebSocket(url().replace('http', 'ws'));
  await new Promise((r) => ws.addEventListener('open', r));
  ws.send('x'.repeat(200));
  await until(() => server.metrics.wsErrors === 1);
  await until(() => server.metrics.wsOpen === 0);
});
