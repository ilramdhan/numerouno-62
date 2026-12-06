// M4-FX-03 card select: picking a card of the own fan with a ray, the raise targets, the raised pose and its
// reduced-motion branch, plus the draw tween's endpoints, arc and stagger schedule. Every expected number is
// derived from the shipped motion profile or from the resting slots, never typed in.
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type OfflineView, type Seat } from '../../../src/client/offline/host';
import { createAnimator, stepsFor, type Step } from '../../../src/client/scene/animator';
import { EASES, EASE_NAMES } from '../../../src/client/scene/easing';
import { createHandLift, liftTarget, pickOwn, raise, type Selection } from '../../../src/client/scene/handSelect';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';
import { createSink, slot, STACK_GAP, TABLE, TABLE_Y, take, writeHand, type Pose } from '../../../src/client/scene/tablePoses';
import noMercy from '../../../data/config/modes/noMercy.json';
import shipped from '../../../data/config/motion.json';

const SEATS: Seat[] = ['human', 'santai', 'lihai', 'kejam'];
const motion = loadMotion(shipped).motion;
const NORMAL = profile(motion, 'normal'), REDUCED = profile(motion, 'reduced');
const start = createHost({ config: validateConfig({ ...noMercy, players: 4 }), seats: SEATS, seed: 7, first: 1 }).start();
if (start.type !== 'update') throw new Error(start.message);
const UPDATE = start, VIEW: OfflineView = start.view, ME = VIEW.me, N = VIEW.hand.length;
/** A hand padded to `n` cards with ids nobody is seen holding. */
const bigView = (n: number): OfflineView => {
  const hand = [...VIEW.hand];
  for (let id = 0; hand.length < n; id++) if (!hand.includes(id) && !VIEW.discardPile.includes(id)) hand.push(id);
  return { ...VIEW, hand };
};
const FRESH = VIEW.cards.map(c => c.id).filter(id => !VIEW.hand.includes(id) && !VIEW.discardPile.includes(id));
const EYE = { x: 0.2, y: TABLE_Y + 2.4, z: 3.1 }; // a camera-like point above and behind the own seat
const pose = (): Pose => take(createSink());
/** The hand index hit by a ray from EYE through world point (x, y, z). */
const aim = (v: OfflineView, x: number, y: number, z: number): number => pickOwn(v, EYE.x, EYE.y, EYE.z, x - EYE.x, y - EYE.y, z - EYE.z);
const sel = (o: Partial<Selection> = {}): Selection => ({ hover: -1, selected: -1, hoverPlayable: false, ...o });
const DT = 1 / 120, EPS = 1e-9;

describe('pickOwn', () => {
  it('hits the top card at its centre and every other card on its uncovered left edge', () => {
    for (const v of [VIEW, bigView(24)]) {
      const n = v.hand.length, top = slot(v, ME, n - 1, n, pose());
      expect(aim(v, top.x, top.y, top.z)).toBe(n - 1);
      for (let k = 0; k < n - 1; k++) {
        const a = slot(v, ME, k, n, pose()), b = slot(v, ME, k + 1, n, pose());
        // just inside card k's left edge: left of where card k + 1 starts
        const inset = Math.hypot(b.x - a.x, b.z - a.z) / 2, c = Math.cos(a.spin), s = Math.sin(a.spin);
        expect([k, aim(v, a.x - (TABLE.cardWidth / 2 - inset) * c, a.y, a.z + (TABLE.cardWidth / 2 - inset) * s * Math.cos(a.pitch))]).toEqual([k, k]);
      }
    }
  });
  it('misses beside the fan, from below the fan, with an empty hand and for a spectator', () => {
    const left = slot(VIEW, ME, 0, N, pose());
    expect(aim(VIEW, left.x - TABLE.cardWidth, left.y, left.z)).toBe(-1);
    expect(pickOwn(VIEW, left.x, TABLE_Y - 1, left.z, 0, 1, 0)).toBe(-1);
    expect(aim({ ...VIEW, hand: [] }, left.x, left.y, left.z)).toBe(-1);
    expect(aim({ ...VIEW, me: -1 }, left.x, left.y, left.z)).toBe(-1);
  });
});

describe('liftTarget', () => {
  it('raises the selected card fully, a hovered card by its share, an unplayable hovered card by the smaller share', () => {
    const [a, b] = VIEW.hand as [number, number];
    expect(liftTarget(a, sel({ selected: a, hover: a }), NORMAL)).toBe(1);
    expect(liftTarget(b, sel({ selected: a, hover: b, hoverPlayable: true }), NORMAL)).toBe(NORMAL.select.hover);
    expect(liftTarget(b, sel({ hover: b }), NORMAL)).toBe(NORMAL.select.unplayable);
    expect(NORMAL.select.unplayable).toBeLessThan(NORMAL.select.hover);
    expect(liftTarget(b, sel({ selected: a }), NORMAL)).toBe(0);
    expect(liftTarget(-1, sel({ hover: -1, selected: -1 }), NORMAL)).toBe(0);
  });
});

describe('raise', () => {
  const rest = (k = 1): Pose => slot(VIEW, ME, k, N, pose());
  it('at full raise lifts the card, slides it away from the player and tilts it toward the camera by the knobs', () => {
    const r = rest(), q = raise(rest(), 1, 0, NORMAL), s = NORMAL.select;
    expect(q.pitch - r.pitch).toBeCloseTo(s.tiltDeg * Math.PI / 180, 12);
    expect(Math.hypot(q.x - r.x, q.y - s.lift - r.y, q.z - r.z)).toBeCloseTo(s.rise, 12); // the slide, once the lift is taken out
    expect(q.z).toBeLessThan(r.z); // away from the player (the own seat is at +z)
    expect(q.y - r.y).toBeGreaterThan(s.lift); // the tilted fan plane adds a little height to the slide
    expect([q.spin, q.yaw, q.roll, q.scale]).toEqual([r.spin, r.yaw, r.roll, r.scale]);
  });
  it('is the resting pose at zero and scales linearly in between', () => {
    const r = rest(), half = raise(rest(), 0.5, 0, NORMAL), full = raise(rest(), 1, 0, NORMAL);
    expect(raise(rest(), 0, 0, NORMAL)).toEqual(r);
    for (const f of ['x', 'y', 'z', 'pitch'] as const) expect(half[f] - r[f]).toBeCloseTo((full[f] - r[f]) / 2, 12);
  });
  it('parts a neighbour sideways along its own width, in the plane of the fan', () => {
    const r = rest(2), q = raise(rest(2), 0, NORMAL.select.part, NORMAL);
    expect(Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z)).toBeCloseTo(NORMAL.select.part, 12);
    expect(q.x).toBeGreaterThan(r.x);
    expect(q.pitch).toBe(r.pitch);
  });
  it('a flat raise (unplayable card) only slides in the plane of the fan: no lift over its neighbours, no tilt', () => {
    const r = rest(), q = raise(rest(), 1, 0, NORMAL, true);
    expect(q.pitch).toBe(r.pitch);
    expect((q.y - r.y) * Math.cos(r.pitch) + (q.z - r.z) * Math.sin(r.pitch)).toBeCloseTo(0, 12); // nothing along the fan normal
    expect(Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z)).toBeCloseTo(NORMAL.select.rise, 12);
  });
  it('reduced motion keeps the raise and drops the tilt', () => {
    const r = rest(), q = raise(rest(), 1, 0, REDUCED);
    expect(q.pitch).toBe(r.pitch);
    expect(q.y - r.y).toBeGreaterThan(REDUCED.select.lift);
  });
});

describe('createHandLift', () => {
  const HOVER = VIEW.hand[1]!, PICK = VIEW.hand[2]!;
  const frame = (v: OfflineView = VIEW): Pose[] => { const s = createSink(); writeHand(v, ME, s); return s.pool.slice(0, s.n); };
  it('eases a hovered card up over select.dur, holds a selected card raised, and lets go when the selection ends', () => {
    const l = createHandLift(), steps = Math.ceil(NORMAL.select.dur / DT) + 1;
    l.tick(DT, VIEW, sel({ hover: HOVER, hoverPlayable: true }), NORMAL);
    expect(l.amount(HOVER)).toBeCloseTo(NORMAL.select.hover * EASES[NORMAL.select.ease](DT / NORMAL.select.dur), 6); // one step in: on the curve, not there yet
    for (let i = 0; i < steps; i++) l.tick(DT, VIEW, sel({ hover: HOVER, hoverPlayable: true }), NORMAL);
    expect(l.amount(HOVER)).toBeCloseTo(NORMAL.select.hover, 6);
    for (let i = 0; i < steps; i++) l.tick(DT, VIEW, sel({ selected: PICK }), NORMAL); // the pointer left, another card is selected
    expect([l.amount(HOVER), l.amount(PICK)]).toEqual([0, 1]);
    for (let i = 0; i < 4 * steps; i++) l.tick(DT, VIEW, sel({ selected: PICK }), NORMAL);
    expect(l.amount(PICK)).toBe(1); // stays raised
    for (let i = 0; i < steps; i++) l.tick(DT, VIEW, sel(), NORMAL);
    expect(l.amount(PICK)).toBe(0);
  });
  it('rewrites the selected pose to the full raise and parts its neighbours away from it, the nearest most', () => {
    const l = createHandLift(), k = VIEW.hand.indexOf(PICK);
    for (let i = 0; i <= NORMAL.select.dur / DT + 1; i++) l.tick(DT, VIEW, sel({ selected: PICK }), NORMAL);
    const rest = frame(), got = frame();
    l.apply(got, NORMAL);
    expect(got[k]).toEqual(raise({ ...rest[k]! }, 1, 0, NORMAL));
    expect(got[k - 1]!.x).toBeLessThan(rest[k - 1]!.x);
    expect(got[k + 1]!.x).toBeGreaterThan(rest[k + 1]!.x);
    expect(got[k + 1]!.x - rest[k + 1]!.x).toBeGreaterThan(got[k + 2]!.x - rest[k + 2]!.x);
    expect(got[k + 1]!.pitch).toBe(rest[k + 1]!.pitch); // a neighbour steps aside, it does not rise
  });
  it('an unplayable hovered card peeks flat and parts nobody; selecting it later would raise it properly', () => {
    const l = createHandLift(), k = VIEW.hand.indexOf(HOVER);
    for (let i = 0; i <= NORMAL.select.dur / DT + 1; i++) l.tick(DT, VIEW, sel({ hover: HOVER }), NORMAL);
    expect(l.amount(HOVER)).toBeCloseTo(NORMAL.select.unplayable, 6);
    const rest = frame(), got = frame();
    l.apply(got, NORMAL);
    expect(got[k]).toEqual(raise({ ...rest[k]! }, l.amount(HOVER), 0, NORMAL, true)); // amount: the knob as a float32
    expect(got[k]!.pitch).toBe(rest[k]!.pitch);
    expect(got[k + 1]).toEqual(rest[k + 1]);
    for (let i = 0; i <= NORMAL.select.dur / DT + 1; i++) l.tick(DT, VIEW, sel({ hover: HOVER, selected: HOVER, hoverPlayable: true }), NORMAL);
    const up = frame();
    l.apply(up, NORMAL);
    expect(up[k]).toEqual(raise({ ...rest[k]! }, 1, 0, NORMAL));
  });
  it('reduced motion: the raise is instant, with no tilt and no parting', () => {
    const l = createHandLift(), k = VIEW.hand.indexOf(PICK);
    l.tick(DT, VIEW, sel({ selected: PICK }), REDUCED);
    expect(l.amount(PICK)).toBe(1); // one tick, however short
    const rest = frame(), got = frame();
    l.apply(got, REDUCED);
    expect(got[k]!.pitch).toBe(rest[k]!.pitch);
    expect(got[k]!.y).toBeGreaterThan(rest[k]!.y + REDUCED.select.lift);
    expect(got[k + 1]).toEqual(rest[k + 1]);
    l.tick(DT, VIEW, sel(), REDUCED);
    expect(l.amount(PICK)).toBe(0);
  });
  it('a card that left the hand loses its raise and unknown / anonymous poses are left alone', () => {
    const l = createHandLift();
    for (let i = 0; i <= NORMAL.select.dur / DT + 1; i++) l.tick(DT, VIEW, sel({ selected: PICK }), NORMAL);
    const gone = { ...VIEW, hand: VIEW.hand.filter(id => id !== PICK) };
    for (let i = 0; i <= NORMAL.select.dur / DT + 1; i++) l.tick(DT, gone, sel({ selected: PICK }), NORMAL);
    expect(l.amount(PICK)).toBe(0);
    const back = pose(), before = { ...back };
    l.apply([back], NORMAL);
    expect(back).toEqual(before);
    l.tick(DT, null, sel(), NORMAL);
    expect(l.amount(PICK)).toBe(0);
  });
});

describe('ease names', () => {
  it('motion.json names a known curve, and a bad name falls back to the default', () => {
    expect(EASE_NAMES).toContain(NORMAL.select.ease);
    for (const name of EASE_NAMES) { expect(EASES[name](0)).toBeCloseTo(0, 12); expect(EASES[name](1)).toBeCloseTo(1, 12); }
    const bad = loadMotion({ ...shipped, select: { ...shipped.select, ease: 'table' } }); // a shot target is not an ease
    expect(bad.defaulted).toEqual(['select.ease']);
    expect(bad.motion.select.ease).toBe(shipped.select.ease);
  });
});

describe('own draw tween', () => {
  const drawStep = (count: number, P = NORMAL): Extract<Step, { kind: 'draw' }> => stepsFor({ type: 'CardsDrawn', player: ME, count, cards: FRESH.slice(0, count) }, ME, P, VIEW)[0] as Extract<Step, { kind: 'draw' }>;
  /** Films a draw of `count` cards: the fresh cards' poses at every tick, by time. */
  const film = (count: number, P = NORMAL) => {
    const a = createAnimator(P), ids = FRESH.slice(0, count), frames: { t: number; cards: (Pose | undefined)[]; first: Pose }[] = [];
    a.push(UPDATE); a.skip();
    a.push({ view: { ...VIEW, seq: VIEW.seq + 1, hand: [...VIEW.hand, ...ids] }, events: [{ type: 'CardsDrawn', player: ME, count, cards: ids }] });
    a.tick(0);
    for (let t = 0; !a.idle; t += DT, a.tick(DT)) {
      const poses = a.frame().poses;
      frames.push({ t, cards: ids.map(id => { const p = poses.find(q => q.id === id); return p && { ...p }; }), first: { ...poses.find(q => q.id === VIEW.hand[0])! } });
    }
    const end = a.frame().poses;
    return { frames, ids, end: ids.map(id => ({ ...end.find(q => q.id === id)! })), firstEnd: { ...end.find(q => q.id === VIEW.hand[0])! } };
  };
  it('starts face-down on the draw pile and ends face-up in its new fan slot', () => {
    const { frames, end } = film(1), from = frames[0]!.cards[0]!, to = slot(VIEW, ME, N, N + 1, pose());
    expect([from.x, from.z, from.roll]).toEqual([TABLE.drawPile.x, TABLE.drawPile.z, Math.PI]);
    expect(from.y).toBeCloseTo(TABLE_Y + Math.min(VIEW.drawCount, TABLE.maxBacks) * STACK_GAP, 9);
    for (const f of ['x', 'y', 'z', 'pitch', 'spin', 'roll'] as const) expect([f, end[0]![f]]).toEqual([f, to[f]]);
    expect(end[0]!.face.type).not.toBe('back');
  });
  it('bows above the straight glide by draw.arcHeight at mid-glide', () => {
    const d = NORMAL.draw, mid = d.lift + d.glide / 2, to = slot(VIEW, ME, N, N + 1, pose());
    const f = film(1).frames.reduce((b, x) => (Math.abs(x.t - mid) < Math.abs(b.t - mid) ? x : b)).cards[0]!;
    const top = TABLE_Y + Math.min(VIEW.drawCount, TABLE.maxBacks) * STACK_GAP + d.liftHeight;
    expect(f.y).toBeCloseTo((top + to.y) / 2 + d.arcHeight, 2);
  });
  it('re-spreads the held cards smoothly while the new card travels', () => {
    const { frames, firstEnd } = film(1), xs = frames.map(f => f.first.x), from = slot(VIEW, ME, 0, N, pose()), to = slot(VIEW, ME, 0, N + 1, pose());
    expect(xs[0]).toBeCloseTo(from.x, 9);
    expect(firstEnd.x).toBeCloseTo(to.x, 9);
    const stepMax = Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]!)));
    expect(stepMax).toBeLessThan(Math.abs(to.x - from.x) * 0.05); // no jump: many small moves
  });
  it('a stack penalty leaves the pile one card at a time, each a stagger after the last', () => {
    for (const count of [2, 4, 6]) {
      const s = drawStep(count), { frames } = film(count);
      expect(s.gap).toBeGreaterThan(0);
      expect(s.gap).toBeCloseTo(Math.min(NORMAL.bigDraw.stagger, NORMAL.bigDraw.cap / (count - 1)), 12);
      for (let j = 0; j < count; j++) {
        const first = frames.find(f => f.cards[j])!.t;
        expect(Math.abs(first - j * s.gap)).toBeLessThanOrEqual(DT + EPS); // card j appears at j × gap
      }
      const mid = frames.find(f => f.t >= s.landAt / 2)!; // mid-stream the cards are strung out, not a block
      const ys = mid.cards.filter(Boolean).map(c => `${c!.x.toFixed(4)},${c!.y.toFixed(4)}`);
      expect(new Set(ys).size).toBe(ys.length);
    }
  });
  it('reduced motion: no flight and no flip, the cards fade in face-up in their slots', () => {
    const { frames } = film(2, REDUCED), s = drawStep(2, REDUCED);
    expect(s.dur).toBe(REDUCED.reduced.fade);
    for (const f of frames) f.cards.forEach((c, j) => {
      const to = slot(VIEW, ME, N + j, N + 2, pose());
      expect([c!.x, c!.y, c!.z, c!.roll]).toEqual([to.x, to.y, to.z, 0]);
    });
    expect(frames[0]!.cards[0]!.opacity).toBeLessThan(1);
  });
});
