// M1-E3-S04 offline host core (architecture §5, ADR-003): the authoritative offline "server". It runs in the
// Web Worker (worker.ts); it has no Worker API itself, so tests drive it directly. Deterministic: the seed comes in.
import { applyAction, legalActions, startRound, type Action, type CardId, type GameEvent, type GameState, type RoomConfig } from '@numerouno/rules';
import { kejam, kejamMemory, kejamObserve, lihai, observe, santai, type KejamMemory, type KejamView } from '@numerouno/bots';

/** Who sits in a seat. Exactly one seat is the human. */
export type Seat = 'human' | 'santai' | 'lihai' | 'kejam';

/** A rules event as the human may see it: an opponent's `CardsDrawn` carries the count only (architecture §3). */
export type OfflineEvent =
  | Exclude<GameEvent, { type: 'CardsDrawn' | 'RoundStarted' | 'HandsSwapped' | 'HandsRotated' }>
  | { readonly type: 'CardsDrawn'; readonly player: number; readonly count: number; readonly cards?: readonly CardId[] }
  /** `hand`: the human's hand right after the action that dealt / swapped / rotated it (their own cards, never an opponent's). */
  | (Extract<GameEvent, { type: 'RoundStarted' | 'HandsSwapped' | 'HandsRotated' }> & { readonly hand?: readonly CardId[] });

/**
 * The human seat's redacted view: own hand, other seats' counts, the public piles, no draw-pile contents, no RNG,
 * plus the human's legal actions right now.
 * ponytail: reuses Kejam's `observe` as the redaction; replaced by ADR-004's PlayerView in M2-E1-S02.
 */
export type OfflineView = KejamView & { readonly legal: readonly Action[] };

/** Worker → main thread. Every `ToWorker` message gets exactly one reply. */
export type FromWorker =
  | { readonly type: 'update'; readonly view: OfflineView; readonly events: readonly OfflineEvent[] }
  | { readonly type: 'error'; readonly message: string };

/** Main thread → worker. `config` is untrusted input; the worker validates it. */
export type ToWorker =
  | { readonly type: 'start'; readonly config: unknown; readonly seats: readonly Seat[]; readonly first: number;
      /** Debug only (`?seed=`, evidence captures): a caller-supplied round seed. Absent ⇒ the worker draws one from the CSPRNG (ADR-005 §3). */
      readonly seed?: number }
  | { readonly type: 'intent'; readonly action: Action };
// ponytail: message types live with the client, not in @numerouno/protocol, because the view type comes from
// @numerouno/bots, which protocol may not import (ADR-001). Move them with PlayerView in M2-E1-S02.

/** `createHost` input. `seed` is drawn by the caller (ADR-005), never here. */
export type HostOptions = { readonly config: RoomConfig; readonly seats: readonly Seat[]; readonly seed: number; readonly first: number };

/** One offline round. `start()` once, then `intent()` per human action; each returns what to post to the main thread. */
export type Host = {
  /** The full authoritative state. Worker-side only; never posted. */
  readonly state: GameState;
  /** Deals, runs bots until the human must act (or the round ends), returns the first update. */
  start(): FromWorker;
  /** Validates `action` against the human's legal actions; illegal ⇒ error, state unchanged. Then runs the bots. */
  intent(action: unknown): FromWorker;
};

/** Safety stop for a bot loop; a round that runs this long is a rules bug, not a long game. */
const MAX_BOT_STEPS = 10_000;

/** Matches an intent to a legal action. ponytail: key-order sensitive; fine while the client echoes `view.legal` entries. */
const same = (a: Action, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Creates the host for one round. Throws RangeError unless `seats` has one entry per player and exactly one human. */
export function createHost({ config, seats, seed, first }: HostOptions): Host {
  if (seats.length !== config.players || seats.filter(s => s === 'human').length !== 1) {
    throw new RangeError(`seats: need ${config.players} seats with exactly one human`);
  }
  const me = seats.indexOf('human');
  let state: GameState, memo: KejamMemory = kejamMemory(seats.length), out: OfflineEvent[] = [];

  // ponytail: `hand` is the hand after the whole action, so a later draw in the same action shows a beat early.
  const redact = (e: GameEvent): OfflineEvent => {
    if (e.type === 'RoundStarted' || e.type === 'HandsRotated' || (e.type === 'HandsSwapped' && (e.a === me || e.b === me))) return { ...e, hand: [...state.players[me]!.hand] };
    return e.type !== 'CardsDrawn' ? e : e.player === me ? { ...e, count: e.cards.length } : { type: 'CardsDrawn', player: e.player, count: e.cards.length };
  };

  function apply(a: Action): void {
    const r = applyAction(state, a);
    memo = kejamObserve(memo, state, a, r.events); // Kejam's inference sees every applied action (ADR-008)
    state = r.state;
    out.push(...r.events.map(redact));
  }

  /** A bot's choice from its legal actions. Kejam's seed derives from the round seed, the seat and `seq`, so a replay repeats it. */
  function decide(seat: number, legal: Action[]): Action {
    const tier = seats[seat]!;
    if (tier === 'kejam') return kejam(state, legal, (seed ^ Math.imul(state.seq * seats.length + seat + 1, 0x9e3779b9)) >>> 0, memo);
    return tier === 'lihai' ? lihai(state, legal) : santai(legal);
  }

  /**
   * Off-turn moves after every step: each bot calls MERCY when it may; Lihai/Kejam catch an open window.
   * ponytail: no `catchWindowSec` clock offline, so a bot catches at once and before the human could; the human
   * must call before dropping to 1 card. Add the timed window with the animation queue (M1-E4).
   */
  function offTurn(): boolean {
    for (let s = 0; s < seats.length && state.phase === 'playing'; s++) {
      if (s === me || s === state.current) continue;
      const legal = legalActions(state, s);
      const a = legal.find(x => x.type === 'call') ?? (seats[s] !== 'santai' ? legal.find(x => x.type === 'catch') : undefined);
      if (a) { apply(a); return true; }
    }
    return false;
  }

  // ponytail: bots act instantly; Santai's ~1.2 s pace belongs to the client's animation queue (architecture §7).
  function runBots(): void {
    for (let n = 0; state.phase === 'playing'; n++) {
      if (n > MAX_BOT_STEPS) throw new Error('offline host: bot loop did not end');
      if (offTurn()) continue;
      if (state.current === me) return;
      apply(decide(state.current, legalActions(state, state.current)));
    }
  }

  function update(): FromWorker {
    const events = out;
    out = [];
    return { type: 'update', view: { ...observe(state, me), legal: legalActions(state, me) }, events };
  }

  return {
    get state() { return state; },
    start() {
      const r = startRound(config, seed, first);
      state = r.state;
      out = r.events.map(redact);
      runBots();
      return update();
    },
    intent(action) {
      if (!state) return { type: 'error', message: 'round not started' };
      const a = legalActions(state, me).find(x => same(x, action));
      if (!a) return { type: 'error', message: `illegal action ${JSON.stringify(action)}` };
      apply(a);
      runBots();
      return update();
    },
  };
}
