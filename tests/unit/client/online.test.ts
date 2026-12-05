// M2-E5-S02: online adapter maps events+snapshot to the shared OfflineView stream, buffers events, resumes after a close.
import { describe, expect, it, vi } from 'vitest';
import { startRound, validateConfig } from '@numerouno/rules';
import { viewFor, type ServerMessage } from '@numerouno/protocol';
import { createOnline } from '../../../src/client/net/online';
import type { FromWorker } from '../../../src/client/offline/host';
import type { NetEvent } from '../../../src/client/net/net';
import noMercy from '../../../data/config/modes/noMercy.json';

const setup = () => {
  const subs = new Set<(e: NetEvent) => void>(), sent: unknown[] = [], out: FromWorker[] = [];
  const net = { send: (m: unknown) => sent.push(m), on: (f: (e: NetEvent) => void) => (subs.add(f), () => subs.delete(f)), close() {}, status: 'open' as const };
  const on = createOnline(net as never, { onMessage: m => out.push(m), idle: () => true }, { ui: false });
  const emit = (e: NetEvent) => subs.forEach(f => f(e));
  return { on, sent, out, emit };
};
const { state } = startRound(validateConfig({ ...noMercy, players: 3 }), 7, 0);
const snap = (seat = 0): ServerMessage => ({ v: 1, type: 'snapshot', view: viewFor(state, seat) }) as ServerMessage;

describe('online adapter', () => {
  it('first snapshot becomes an update with a RoundStarted event, discard seeded, legal kept', () => {
    const { on, out } = setup();
    on.handle(snap());
    const u = out[0]!;
    if (u.type !== 'update') throw new Error('expected update');
    expect(u.events[0]).toMatchObject({ type: 'RoundStarted', top: state.discardPile.at(-1) });
    expect(u.view.discardPile).toEqual([state.discardPile.at(-1)]);
    expect(u.view.me).toBe(0);
    expect(u.view.cards.length).toBe(state.cards.length);
  });
  it('buffers events until the snapshot and sends intents with rising ids', () => {
    const { on, out, sent } = setup();
    on.handle(snap());
    on.handle({ v: 1, type: 'events', seq: 1, events: [{ type: 'TurnChanged', player: 1 }] } as ServerMessage);
    expect(out).toHaveLength(1);
    on.handle(snap());
    expect(out).toHaveLength(2);
    on.intent({ type: 'draw', player: 0 }); on.intent({ type: 'draw', player: 0 });
    expect(sent.map(s => (s as { id: number }).id)).toEqual([1, 2]);
  });
  it('socket close retries with resume {token,lastSeq}', async () => {
    vi.useFakeTimers();
    const { on, sent, emit } = setup();
    await Promise.resolve();
    vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify({ token: 'tok', code: 'ABCDEF' }) });
    on.handle(snap());
    emit({ kind: 'status', status: 'closed' });
    vi.advanceTimersByTime(600);
    expect(sent).toContainEqual({ type: 'resume', token: 'tok', lastSeq: 0 });
    on.stop(); vi.useRealTimers();
  });
});
