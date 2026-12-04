// M1-E3-S04 main-thread side of the offline host (architecture §5/§7): sends messages, resolves each with the reply.
// Type imports only: rules and bots run in the worker, never here (enforced by tests/unit/offline/host.test.ts).
import type { Action } from '@numerouno/rules';
import type { FromWorker, Seat, ToWorker } from './host';
// `?worker&inline`, not `new Worker(new URL(...))`: the single-file build is opened from file://, where a separate
// worker file cannot load, so Vite inlines the worker bundle into the page.
import OfflineWorker from './worker.ts?worker&inline';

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
  const worker = new OfflineWorker({ name: 'offline-host' });
  const waiting: ((m: FromWorker) => void)[] = [];
  const send = (m: ToWorker) => new Promise<FromWorker>(resolve => { waiting.push(resolve); worker.postMessage(m); });
  worker.onmessage = (e: MessageEvent<FromWorker>) => waiting.shift()?.(e.data);
  worker.onerror = e => waiting.shift()?.({ type: 'error', message: e.message });
  return {
    start: (config, seats, first, seed) => send(seed === undefined ? { type: 'start', config, seats, first } : { type: 'start', config, seats, first, seed }),
    intent: action => send({ type: 'intent', action }),
    stop: () => worker.terminate(),
  };
}
