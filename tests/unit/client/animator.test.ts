// M1-E4-S03 event-queue animator: GDD events → tween steps; the shown snapshot only ever comes from the host.
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type FromWorker, type OfflineEvent, type Seat } from '../../../src/client/offline/host';
import { createAnimator, HAND_PITCH, MOTION, poses, restingPoses, STACK_GAP, stepsFor, type Update } from '../../../src/client/scene/animator';
import noMercy from '../../../data/config/modes/noMercy.json';

const SEATS: Seat[] = ['human', 'santai', 'lihai', 'kejam'];
const asUpdate = (m: FromWorker): Update => { if (m.type !== 'update') throw new Error(m.message); return m; };

/** A real offline round (bots open, first = 1), so updates carry real events. */
function realUpdates(count: number, seed = 7): Update[] {
  const host = createHost({ config: validateConfig({ ...noMercy, players: 4 }), seats: SEATS, seed, first: 1 });
  const out = [asUpdate(host.start())];
  while (out.length < count && out.at(-1)!.view.phase === 'playing') out.push(asUpdate(host.intent(out.at(-1)!.view.legal[0])));
  return out;
}
const total = (u: Update) => u.events.flatMap(e => stepsFor(e, u.view.me)).reduce((s, x) => s + x.dur, 0);

describe('stepsFor: GDD events → tween steps (vfx-audio-cues §1)', () => {
  const me = 0;
  it('maps play, draw, stack, elimination; quiet events have no step', () => {
    expect(stepsFor({ type: 'CardPlayed', player: 2, card: 5 }, me).map(s => s.kind)).toEqual(['arc']);
    const mine = stepsFor({ type: 'CardsDrawn', player: 0, count: 2, cards: [1, 2] }, me)[0]!;
    const theirs = stepsFor({ type: 'CardsDrawn', player: 3, count: 2 }, me)[0]!;
    expect([mine.kind, mine.faceUp, theirs.faceUp]).toEqual(['draw', true, false]);
    expect(stepsFor({ type: 'StackGrew', total: 4 }, me).map(s => s.kind)).toEqual(['pulse']);
    expect(stepsFor({ type: 'PlayerEliminated', player: 1 }, me)[0]!.dur).toBe(MOTION.eliminate.beat);
    expect(stepsFor({ type: 'TurnChanged', player: 1 }, me)).toEqual([]);
  });
  it('an unknown event kind falls through with no step', () => {
    expect(stepsFor({ type: 'Bogus' } as unknown as OfflineEvent, me)).toEqual([]);
  });
  it('a big draw is capped (stream total ≤ cap, ≤ maxInFlight cards)', () => {
    const s = stepsFor({ type: 'CardsDrawn', player: 1, count: 25 }, me)[0]!;
    const d = MOTION.draw;
    expect(s.count).toBe(d.maxInFlight);
    expect(s.dur).toBeCloseTo(d.lift + d.glide + d.cap, 9);
  });
});

describe('restingPoses: no card cuts through another', () => {
  it('own hand shares one tilted plane, each card one gap up the normal; piles step by the gap', () => {
    const v = realUpdates(1)[0]!.view;
    const hand = restingPoses(v).filter(p => v.hand.includes(p.id));
    expect(STACK_GAP).toBeGreaterThanOrEqual(0.003 + 0.001); // card thickness + 1 mm
    const n = [0, Math.cos(HAND_PITCH), Math.sin(HAND_PITCH)];
    hand.forEach((p, k) => {
      expect([p.yaw, p.pitch]).toEqual([0, HAND_PITCH]); // parallel planes never intersect
      if (k) {
        const q = hand[k - 1]!, d = [p.x - q.x, p.y - q.y, p.z - q.z].reduce((s, c, i) => s + c * n[i]!, 0);
        expect(d).toBeCloseTo(STACK_GAP, 9); // later card on top, in index order
      }
    });
  });
});

describe('createAnimator: UI never leads state', () => {
  it('shows nothing until the first snapshot is applied', () => {
    const a = createAnimator();
    expect(poses(a.frame())).toEqual([]);
  });

  it('a queued update does not change the layout before its tween starts, and its snapshot waits for the tweens', () => {
    const [u0, u1] = realUpdates(2);
    const a = createAnimator();
    a.push(u0!); a.skip();
    const before = poses(a.frame());
    expect(before).toEqual(restingPoses(u0!.view));
    a.push(u1!);
    expect(poses(a.frame())).toEqual(before); // queued, nothing started
    expect(total(u1!)).toBeGreaterThan(0);
    a.tick(total(u1!) - 1e-3);
    expect(a.frame().view).toBe(u0!.view); // still animating: old snapshot shown
    expect(a.idle).toBe(false);
    a.tick(2e-3);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(u1!.view);
  });

  it('after draining, the layout equals the layout of the latest snapshot', () => {
    const us = realUpdates(6);
    const a = createAnimator();
    for (const u of us) { a.push(u); a.tick(0.05); }
    for (let n = 0; n < 10_000 && !a.idle; n++) a.tick(1 / 60);
    expect(poses(a.frame())).toEqual(restingPoses(us.at(-1)!.view));
  });

  it('unknown events do not block: the snapshot applies on the next tick', () => {
    const [u0] = realUpdates(1);
    const a = createAnimator();
    a.push({ view: u0!.view, events: [{ type: 'Bogus' } as unknown as OfflineEvent] });
    a.tick(0);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(u0!.view);
  });

  it('overflow fast-forwards to the latest snapshot', () => {
    const [u0] = realUpdates(1);
    const a = createAnimator();
    const busy: Update = { view: u0!.view, events: [{ type: 'StackGrew', total: 2 }] };
    for (let i = 0; i <= MOTION.queue.maxPending; i++) a.push(busy);
    const last: Update = { view: { ...u0!.view, seq: -1 }, events: [{ type: 'StackGrew', total: 3 }] };
    a.push(last);
    a.tick(0);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(last.view);
  });
});
