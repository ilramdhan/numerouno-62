// WebSocket server skeleton (M2-E2-S01, ADR-002): connections, per-connection rate limit,
// frame size cap, strike-based disconnect, heartbeat, /healthz, /metrics (M4-E4-S01). No rooms — callers plug in via onMessage.
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import {
  MAX_CLIENT_MESSAGE_CHARS, PROTOCOL_VERSION, encodeServerMessage, parseClientMessage,
  type ClientMessage, type ServerMessage,
} from '@numerouno/protocol';

/** The server package's version. */
export const SERVER_VERSION = 0;

/** Netcode knobs. Every field is overridable per server (tests, env in main.ts). */
export interface Limits {
  /** Token refill rate per connection, messages per second. */
  ratePerSec: number;
  /** Bucket capacity: the burst a connection may send at once. */
  burst: number;
  /** Rejected frames (malformed, oversize, rate-limited) before close 1008. */
  maxStrikes: number;
  /** Interval between ws pings; a socket that missed the previous pong is dropped. */
  heartbeatMs: number;
  /** ws-level frame cap in bytes; larger frames close the socket with 1009 before parsing. */
  maxPayloadBytes: number;
}

// ponytail: strikes never decay; a long session with rare bursts could accumulate them.
// Add decay (e.g. -1 per minute clean) if real clients ever get kicked.
export const DEFAULT_LIMITS: Readonly<Limits> = {
  ratePerSec: 10,
  burst: 10,
  maxStrikes: 10,
  heartbeatMs: 30_000,
  // A UTF-16 code unit is at most 3 UTF-8 bytes, so this never cuts a frame the protocol's char cap accepts.
  maxPayloadBytes: MAX_CLIENT_MESSAGE_CHARS * 3,
};

/** Token bucket state; mutate only through takeToken. */
export interface Bucket { tokens: number; at: number }

/** A full bucket at time `now` (ms). */
export const newBucket = (capacity: number, now: number): Bucket => ({ tokens: capacity, at: now });

/** Refills by elapsed time (a clock going backwards refills nothing), then takes one token if available. */
export function takeToken(b: Bucket, now: number, perSec: number, capacity: number): boolean {
  b.tokens = Math.min(capacity, b.tokens + Math.max(0, now - b.at) * perSec / 1000);
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** One client connection as seen by the message hook. */
export interface Conn {
  readonly id: number;
  /** Session user id bound at connect (ADR-009); null/absent = anonymous. */
  readonly userId?: string | null;
  /** Keyed hash of the client IP at connect (abuse.ts `ipHasher`); absent when no hasher is configured. Never the raw IP. */
  readonly ipHash?: string | null;
  send(m: ServerMessage): void;
  close(code: number, reason: string): void;
}

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  host?: string;
  limits?: Partial<Limits>;
  /** Called for every valid, rate-allowed message except `ping` (answered here). */
  onMessage?: (conn: Conn, msg: ClientMessage) => void;
  /** Called once when a connection opens (presence). */
  onOpen?: (conn: Conn) => void;
  /** Called once when a connection's socket closes (after its last onMessage). */
  onClose?: (conn: Conn) => void;
  /** `GET /r/{code}` → 302 to the returned URL, or 404 when it returns null (unknown code). Unset ⇒ 404. */
  inviteRedirect?: (code: string) => string | null;
  /** HTTP hook tried first (the /api/* routes); returns true when it handled the request. */
  api?: (req: IncomingMessage, res: ServerResponse) => boolean;
  /** Session user id of a WS upgrade request (cookie), or null. */
  userIdOf?: (req: IncomingMessage) => string | null;
  /** Pseudonymous IP key of a WS upgrade request (M3-E4-S03 shared-IP flags), or null. */
  ipHashOf?: (req: IncomingMessage) => string | null;
  /** The client's origin. A socket whose `Origin` differs connects anonymously (no cookie binding). Unset = any. */
  allowedOrigin?: string;
  /** Milliseconds clock for the rate limiter; defaults to Date.now. */
  clock?: () => number;
}

/** WebSocket counters served as JSON on `GET /metrics` (read by deploy/ops.sh; Caddy never routes it). */
export interface WsMetrics {
  /** Sockets open now. */
  wsOpen: number;
  /** Successful upgrades since start. */
  wsConnects: number;
  /** Upgrade requests ws rejected (bad key/version/headers) since start. */
  wsUpgradeFailures: number;
  /** Socket errors (oversize frames, protocol errors) since start. */
  wsErrors: number;
}

export interface RunningServer {
  address: AddressInfo;
  /** Live counters (the same object `/metrics` serialises). */
  metrics: Readonly<WsMetrics>;
  /** Closes every socket with 1001, then the listener. Idempotent. */
  close(): Promise<void>;
}

/** Starts an HTTP + WebSocket server and resolves once it is listening. */
export async function createServer(opts: ServerOptions): Promise<RunningServer> {
  const limits: Limits = { ...DEFAULT_LIMITS, ...opts.limits };
  const clock = opts.clock ?? Date.now;
  const onMessage = opts.onMessage ?? (() => {});
  const metrics: WsMetrics = { wsOpen: 0, wsConnects: 0, wsUpgradeFailures: 0, wsErrors: 0 };

  const http = createHttpServer((req, res) => {
    if (opts.api?.(req, res)) return;
    const invite = req.method === 'GET' ? /^\/r\/([A-Za-z0-9]{1,16})\/?(?:\?.*)?$/.exec(req.url ?? '') : null;
    const location = invite ? opts.inviteRedirect?.(invite[1]!.toUpperCase()) : null;
    if (req.method === 'GET' && req.url === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    } else if (req.method === 'GET' && req.url === '/metrics') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(metrics));
    } else if (location) {
      res.writeHead(302, { location, 'cache-control': 'no-store' }).end();
    } else {
      res.writeHead(404).end();
    }
  });
  const wss = new WebSocketServer({ server: http, maxPayload: limits.maxPayloadBytes });
  const alive = new WeakMap<WebSocket, boolean>();
  let nextId = 1;

  // With this listener ws no longer answers a bad upgrade itself, so reply 400 here.
  wss.on('wsClientError', (_err, socket) => {
    metrics.wsUpgradeFailures++;
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  });

  wss.on('connection', (ws, req) => {
    metrics.wsConnects++;
    metrics.wsOpen++;
    // Cross-site WebSocket hijacking guard: a foreign page may open a socket, but never as the cookie's user.
    // A missing Origin is a non-browser client, which holds any cookie it sends anyway.
    const origin = req.headers.origin;
    const userId = !origin || !opts.allowedOrigin || origin === opts.allowedOrigin ? opts.userIdOf?.(req) ?? null : null;
    const bucket = newBucket(limits.burst, clock());
    let strikes = 0;
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('error', () => { metrics.wsErrors++; ws.terminate(); }); // 1009 oversize and protocol errors land here; ws already closes.
    const conn: Conn = {
      id: nextId++,
      userId,
      ipHash: opts.ipHashOf?.(req) ?? null,
      send: (m) => { if (ws.readyState === ws.OPEN) ws.send(encodeServerMessage(m)); },
      close: (code, reason) => ws.close(code, reason),
    };
    const reject = (code: 'badMessage' | 'badVersion' | 'rateLimited', message: string) => {
      strikes++;
      if (strikes >= limits.maxStrikes) {
        ws.close(1008, 'too many rejected messages');
        return;
      }
      conn.send({ v: PROTOCOL_VERSION, type: 'error', code, message: message.slice(0, 200) });
    };

    opts.onOpen?.(conn);
    ws.on('close', () => { metrics.wsOpen--; opts.onClose?.(conn); });

    ws.on('message', (data: RawData, isBinary: boolean) => {
      if (ws.readyState !== ws.OPEN) return;
      if (!takeToken(bucket, clock(), limits.ratePerSec, limits.burst)) return reject('rateLimited', 'slow down');
      if (isBinary) return reject('badMessage', 'binary frames not accepted');
      const r = parseClientMessage(rawToString(data));
      if (!r.ok) return reject(r.reason === 'version' ? 'badVersion' : 'badMessage', `${r.reason}: ${r.detail}`);
      if (r.msg.type === 'ping') return conn.send({ v: PROTOCOL_VERSION, type: 'pong', t: r.msg.t });
      try {
        onMessage(conn, r.msg);
      } catch {
        conn.send({ v: PROTOCOL_VERSION, type: 'error', code: 'internal' });
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) { ws.terminate(); continue; }
      alive.set(ws, false);
      ws.ping();
    }
  }, limits.heartbeatMs);
  heartbeat.unref();

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(opts.port, opts.host, () => { http.off('error', reject); resolve(); });
  });

  let closing: Promise<void> | undefined;
  return {
    address: http.address() as AddressInfo,
    metrics,
    close: () => closing ??= new Promise<void>((resolve) => {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1001, 'server shutting down');
      wss.close();
      http.close(() => resolve());
      // Sockets that ignore the close handshake are cut after a grace period.
      setTimeout(() => { for (const ws of wss.clients) ws.terminate(); http.closeAllConnections(); }, 2000).unref();
    }),
  };
}

function rawToString(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data as ArrayBuffer).toString('utf8');
}
