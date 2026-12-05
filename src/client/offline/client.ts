// M1-E3-S04 main-thread side of the offline host (architecture §5/§7): sends messages, resolves each with the reply.
// Type imports only: rules and bots run in the worker, never here (enforced by tests/unit/offline/host.test.ts).
import type { Action } from '@numerouno/rules';
import type { FromWorker, Seat, ToWorker } from './host';
// `?worker&inline`, not `new Worker(new URL(...))`: the single-file build is opened from file://, where a separate
// worker file cannot load, so Vite inlines the worker bundle. M4-E3-S01: imported lazily, so rules + bots stay out of the boot chunk.
const loadWorker = () => import('./worker.ts?worker&inline');

/** A running offline game. The worker answers every message once, in order. */
export type OfflineClient = {
  /** Starts a round (config is validated in the worker); resolves with the first update for the human seat.
   * `seed` is a debug override for repeatable captures; leave it out and the worker draws a fresh one. */
  start(config: unknown, seats: readonly Seat[], first: number, seed?: number): Promise<FromWorker>;
  /** Sends one human action (normally an entry of the last view's `legal`); resolves once the bots have answered. */
  intent(action: Action): Promise<FromWorker>;
  /** Stops the worker. */
  stop(): void;
};

/** Spawns the offline host worker. */
export function createOfflineClient(): OfflineClient {
  const waiting: ((m: FromWorker) => void)[] = [];
  const ready = loadWorker().then(({ default: OfflineWorker }) => {
    const w = new OfflineWorker({ name: 'offline-host' });
    w.onmessage = (e: MessageEvent<FromWorker>) => waiting.shift()?.(e.data);
    w.onerror = e => waiting.shift()?.({ type: 'error', message: e.message });
    return w;
  });
  // Replies are matched in order; `ready` resolves once, so queued sends keep their order.
  const send = (m: ToWorker) => new Promise<FromWorker>(resolve => { waiting.push(resolve); void ready.then(w => w.postMessage(m)); });
  return {
    start: (config, seats, first, seed) => send(seed === undefined ? { type: 'start', config, seats, first } : { type: 'start', config, seats, first, seed }),
    intent: action => send({ type: 'intent', action }),
    stop: () => void ready.then(w => w.terminate()),
  };
}
