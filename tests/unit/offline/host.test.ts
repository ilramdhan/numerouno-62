// M1-E3-S04: offline host core (architecture §5). AC: client plays vs 3 tiers through the worker;
// main thread never runs game logic. The Worker glue is covered by tests/integration/offline.spec.ts.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { validateConfig, type Action, type GameState } from '@numerouno/rules';
import { createHost, type FromWorker, type OfflineView, type Seat } from '../../../src/client/offline/host';
import noMercy from '../../../data/config/modes/noMercy.json';

const SEED = 20261204;
const MAX_INTENTS = 2000;
const config = (players: number) => validateConfig({ ...noMercy, players });

/** Plays the human seat with the first legal turn action every time it is its turn; returns every update. */
function playRound(seats: Seat[], seed = SEED) {
  const host = createHost({ config: config(seats.length), seats, seed, first: 0 });
  const updates: FromWorker[] = [host.start()];
  let last = updates[0]!;
  for (let n = 0; n < MAX_INTENTS && last.type === 'update' && last.view.phase === 'playing'; n++) {
    const v = last.view;
    expect(v.current).toBe(v.me); // the host only hands back control when the human must act
    last = host.intent(v.legal[0]!);
    updates.push(last);
  }
  return { host, updates, last };
}

/** Every card id the human may legitimately see in a field other than the public deck catalog `cards`. */
function leakedIds(view: OfflineView, state: GameState): number[] {
  const hidden = new Set([...state.drawPile, ...state.players.flatMap((p, i) => (i === view.me ? [] : p.hand))]);
  const out: number[] = [];
  const walk = (x: unknown, key: string): void => {
    if (Array.isArray(x)) x.forEach(y => walk(y, key));
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { if (!(key === '' && k === 'cards') && k !== 'config') walk(y, k); }
    else if (typeof x === 'number' && ['hand', 'discardPile', 'outOfPlay', 'drawn', 'card', 'top', 'legal'].includes(key) && hidden.has(x)) out.push(x);
  };
  walk(view, '');
  return out;
}

const keysDeep = (x: unknown): string[] => (Array.isArray(x) ? x.flatMap(keysDeep) : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, y]) => [k, ...keysDeep(y)]) : []);

const TABLES: Record<string, Seat[]> = {
  santai: ['human', 'santai', 'santai', 'santai'],
  lihai: ['human', 'lihai', 'lihai', 'lihai'],
  kejam: ['human', 'kejam', 'kejam', 'kejam'],
  mixed: ['human', 'santai', 'lihai', 'kejam'],
};

describe.each(Object.entries(TABLES))('human vs %s bots', (_name, seats) => {
  it('plays a full round to roundOver, never leaking hidden cards', () => {
    const { host, updates, last } = playRound(seats);
    expect(last.type).toBe('update');
    if (last.type !== 'update') return;
    expect(last.view.phase).toBe('roundOver');
    expect(host.state.phase).toBe('roundOver');
    expect(last.view.winner).toBe(host.state.winner);
    for (const u of updates) {
      if (u.type !== 'update') continue;
      expect(keysDeep(u.view)).not.toContain('rng');
      expect(keysDeep(u.view)).not.toContain('drawPile');
      expect(u.view.players.every(p => !('hand' in p))).toBe(true);
      for (const e of u.events) if (e.type === 'CardsDrawn' && e.player !== u.view.me) expect(e).not.toHaveProperty('cards');
    }
    expect(leakedIds(last.view, host.state)).toEqual([]);
  });
});

it('never leaks hidden ids mid-round', () => {
  const host = createHost({ config: config(4), seats: TABLES.mixed!, seed: SEED, first: 0 });
  let u = host.start();
  for (let n = 0; n < 40 && u.type === 'update' && u.view.phase === 'playing'; n++) {
    expect(leakedIds(u.view, host.state)).toEqual([]);
    u = host.intent(u.view.legal[0]!);
  }
});

it('rejects an illegal or foreign intent with an error and leaves the state unchanged', () => {
  const host = createHost({ config: config(4), seats: TABLES.santai!, seed: SEED, first: 0 });
  const u = host.start();
  if (u.type !== 'update') throw new Error('no start view');
  const before = host.state;
  const notInHand = before.drawPile[0]!;
  const bad: unknown[] = [
    { type: 'play', player: 0, card: notInHand },
    { type: 'draw', player: 1 }, // a bot's seat
    null,
    'draw',
  ];
  for (const a of bad) {
    const r = host.intent(a as Action);
    expect(r.type).toBe('error');
    expect(host.state).toBe(before);
  }
});

it('same seed and same human intents give the same event stream', () => {
  const a = playRound(TABLES.mixed!).updates, b = playRound(TABLES.mixed!).updates;
  expect(b).toEqual(a);
  expect(playRound(TABLES.mixed!, SEED + 1).updates).not.toEqual(a);
});

it('rejects a table without exactly one human seat', () => {
  expect(() => createHost({ config: config(4), seats: ['santai', 'santai', 'santai', 'santai'], seed: 1, first: 0 })).toThrow(RangeError);
  expect(() => createHost({ config: config(4), seats: ['human', 'santai', 'santai'], seed: 1, first: 0 })).toThrow(RangeError);
});

// AC "main thread never runs game logic": main-thread client files may import rules/bots/host as types only.
it('main-thread client code has no value import of @numerouno/rules, @numerouno/bots or the host core', () => {
  const dir = join(import.meta.dirname, '../../../src/client');
  const workerSide = new Set(['offline/host.ts', 'offline/worker.ts', 'menu/rulesConfig.ts', 'net/online.ts']); // online.ts: buildDeck only (card faces) // rulesConfig: KNOBS + validateConfig only (config validation, no game logic)
  const files = (d: string): string[] => readdirSync(d).flatMap(n => {
    const p = join(d, n);
    return n === 'node_modules' ? [] : statSync(p).isDirectory() ? files(p) : /\.ts$/.test(n) && n !== 'vite.config.ts' ? [p] : [];
  });
  const offenders: string[] = [];
  for (const f of files(dir)) {
    const rel = f.slice(dir.length + 1).split('\\').join('/');
    if (workerSide.has(rel)) continue;
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/^\s*(import|export)\s+([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
      const spec = m[3]!, clause = m[2]!;
      const logic = /^@numerouno\/(rules|bots)$/.test(spec) || /(^|\/)host$/.test(spec);
      if (logic && !/^type\b/.test(clause)) offenders.push(`${rel}: ${m[0].trim()}`);
    }
    for (const m of text.matchAll(/import\s*\(\s*['"](@numerouno\/(?:rules|bots)|[^'"]*\/host)['"]/g)) offenders.push(`${rel}: ${m[0]}`);
  }
  expect(offenders).toEqual([]);
});
