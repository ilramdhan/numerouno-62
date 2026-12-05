// M2-E5-S01 small ws client: validates every inbound frame, types every outbound one, keeps the resume token.
// Reconnect/resume is M2-E5-S02; here a dropped socket is just reported as status 'closed'.
import { PROTOCOL_VERSION, encodeClientMessage, parseServerMessage, type ClientMessage, type ServerMessage } from '@numerouno/protocol';

export type Status = 'connecting' | 'open' | 'closed';
export type NetEvent = { kind: 'status'; status: Status } | { kind: 'msg'; msg: ServerMessage };
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A client message without its `v` (added on send). */
export type Outgoing = DistOmit<ClientMessage, 'v'>;
export type Net = { send(m: Outgoing): void; on(fn: (e: NetEvent) => void): () => void; close(): void; readonly status: Status };

const TOKEN_KEY = 'nu62.resume';
/** The stored `{token, code}` from the last `joined` (sessionStorage; null if blocked or empty). Used by S02's resume. */
export function loadResume(): { token: string; code: string } | null {
  try { return JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null'); } catch { return null; }
}

/** Opens lazily on the first `send`; sends made before the socket is open are queued. */
export function createNet(url: string): Net {
  let ws: WebSocket | undefined, status: Status = 'closed';
  const subs = new Set<(e: NetEvent) => void>(), queue: string[] = [];
  const emit = (e: NetEvent): void => subs.forEach(f => f(e));
  const setStatus = (s: Status): void => { status = s; emit({ kind: 'status', status: s }); };
  function connect(): void {
    if (ws && ws.readyState <= WebSocket.OPEN) return;
    setStatus('connecting');
    let w: WebSocket;
    try { w = ws = new WebSocket(url); } catch { queue.length = 0; setStatus('closed'); return; }
    w.onopen = () => { setStatus('open'); for (const m of queue.splice(0)) w.send(m); };
    w.onmessage = e => {
      const r = parseServerMessage(String(e.data));
      if (!r.ok) return console.warn('bad server frame', r.reason, r.detail);
      if (r.msg.type === 'joined') { try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.msg.resumeToken, code: r.msg.code })); } catch { /* ponytail: blocked storage = no resume; S02 shows it */ } }
      emit({ kind: 'msg', msg: r.msg });
    };
    w.onclose = () => { if (ws === w) { queue.length = 0; setStatus('closed'); } };
  }
  return {
    send(m) {
      connect();
      const raw = encodeClientMessage({ v: PROTOCOL_VERSION, ...m } as ClientMessage);
      if (ws?.readyState === WebSocket.OPEN) ws.send(raw); else if (ws) queue.push(raw);
    },
    on(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
    close() { ws?.close(); },
    get status() { return status; },
  };
}
