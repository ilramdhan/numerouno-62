// M1-E3-S04 Web Worker entry (architecture §5): postMessage glue around host.ts. The seed is drawn here from a
// CSPRNG (ADR-005), so the host core stays deterministic. One reply per message.
import { validateConfig } from '@numerouno/rules';
import { createHost, type FromWorker, type Host, type ToWorker } from './host';

const scope = self as unknown as { onmessage: ((e: MessageEvent<ToWorker>) => void) | null; postMessage(m: FromWorker): void };
let host: Host | null = null;

scope.onmessage = ({ data }) => {
  let reply: FromWorker;
  try {
    if (data?.type === 'start') {
      // ponytail: a caller-supplied seed is a debug door for repeatable captures (?seed=); offline only, the
      // online server never accepts one (ADR-005 §3). Remove or gate behind a dev build if offline results ever rank.
      const seed = typeof data.seed === 'number' && Number.isFinite(data.seed) ? data.seed >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0]!;
      host = createHost({ config: validateConfig(data.config), seats: data.seats, seed, first: data.first });
      reply = host.start();
    } else if (data?.type === 'intent') {
      reply = host ? host.intent(data.action) : { type: 'error', message: 'round not started' };
    } else reply = { type: 'error', message: 'unknown message' };
  } catch (e) {
    reply = { type: 'error', message: e instanceof Error ? e.message : String(e) };
  }
  scope.postMessage(reply);
};
