// M4-FX-02 held fans: the pure pose math (heldFan.ts), how it hangs on the seat placement at every table size
// (tablePoses.ts), and that play / draw tweens start and end on a held-fan slot (animator.ts).
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type OfflineView, type Seat } from '../../../src/client/offline/host';
import { createAnimator, poses, stepsFor, type Pose } from '../../../src/client/scene/animator';
import { AVATAR_DEFAULTS, DEFAULT_AVATAR_CONFIG, loadAvatarConfig, seatPlacement } from '../../../src/client/scene/avatarConfig';
import { heldAnchor, heldShown, heldShrink, heldSlot, heldStep, type HeldAnchor, type HeldPose } from '../../../src/client/scene/heldFan';
import { seatAnchors, WARUNG_TUNING } from '../../../src/client/scene/layout';
import { DEFAULT_PROFILE } from '../../../src/client/scene/motionConfig';
import { createSink, discardPose, HELD, heldOf, slot, STACK_GAP, TABLE, TABLE_Y, take, writeHand } from '../../../src/client/scene/tablePoses';
import noMercy from '../../../data/config/modes/noMercy.json';
import shipped from '../../../data/config/avatars.json';

const CFG = DEFAULT_AVATAR_CONFIG.heldFan, EPS = 1e-9;
/** Fixtures: a seat at 12 o'clock facing the camera (+z), full size; hand sizes around every breakpoint of the fan. */
const ORIGIN_SEAT = { x: 0, y: 0, z: -WARUNG_TUNING.seat.ovalZ, yaw: 0, scale: 1 };
const SMALL = 5, BIG = 27, SIZES = [1, 2, SMALL, CFG.shrinkFrom, BIG, CFG.maxCards, CFG.maxCards + 5];
const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Head and chin of a seated avatar above its root, at scale 1 (looked up in the m4-fx-02 close shots): the fan must stay under the chin. */
const CHIN_Y = 1.15;
const blank = (): HeldPose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, roll: 0, scale: 0 });
const fan = (a: HeldAnchor, n: number): HeldPose[] => Array.from({ length: heldShown(n, CFG) }, (_, k) => heldSlot(a, CFG, k, n, STACK_GAP, blank()));
const width = (ps: HeldPose[]): number => Math.hypot(ps.at(-1)!.x - ps[0]!.x, ps.at(-1)!.z - ps[0]!.z);
const view = (players: number): OfflineView => {
  const seats: Seat[] = ['human', ...Array.from({ length: players - 1 }, () => 'santai' as const)];
  const m = createHost({ config: validateConfig({ ...noMercy, players }), seats, seed: 1, first: 1 }).start();
  if (m.type !== 'update') throw new Error(m.message);
  return m.view;
};
/** `v` with opponent `p` holding `n` cards (the host never deals 25+: the fixture sets the count). */
const holding = (v: OfflineView, p: number, n: number): OfflineView => ({ ...v, players: v.players.map((q, i) => (i === p ? { ...q, count: n } : q)) });

describe('avatars.json heldFan', () => {
  it('ships every knob inside its safe range, in step with the built-in defaults', () => {
    const loaded = loadAvatarConfig(shipped);
    expect(loaded.clamped).toEqual([]); expect(loaded.defaulted).toEqual([]);
    expect(loaded.config.heldFan).toEqual(CFG);
    expect(Object.keys((shipped as { heldFan: object }).heldFan).sort()).toEqual(Object.keys(AVATAR_DEFAULTS.heldFan).sort());
    expect(HELD).toEqual(loaded.config.heldFan); // what the table uses
  });
});

describe('held fan pose math', () => {
  const a = heldAnchor(ORIGIN_SEAT, CFG);
  it('hangs in front of the seat at chest height, scaled with the avatar', () => {
    expect([a.x, a.y, a.z]).toEqual([0, CFG.height, ORIGIN_SEAT.z + CFG.forward]);
    const small = heldAnchor({ ...ORIGIN_SEAT, scale: WARUNG_TUNING.seat.crowdedScale }, CFG);
    expect(small.y).toBeCloseTo(CFG.height * WARUNG_TUNING.seat.crowdedScale, 12);
    expect(small.z - ORIGIN_SEAT.z).toBeCloseTo(CFG.forward * WARUNG_TUNING.seat.crowdedScale, 12);
  });
  it('writes into the caller\'s pose: one standing plane, backs to the table, leaning back by `tilt`', () => {
    for (const n of SIZES) {
      const out = blank();
      expect(heldSlot(a, CFG, 0, n, STACK_GAP, out)).toBe(out);
      for (const p of fan(a, n)) expect([p.yaw, p.pitch, p.roll]).toEqual([ORIGIN_SEAT.yaw, Math.PI / 2 - CFG.tilt, Math.PI]);
    }
  });
  it('is symmetric about the anchor, each card one gap further along the plane normal', () => {
    for (const n of SIZES) {
      const ps = fan(a, n), m = ps.length, size = ps[0]!.scale;
      for (let k = 0; k < m; k++) {
        const p = ps[k]!, q = ps[m - 1 - k]!;
        expect(p.x - a.x).toBeCloseTo(-(q.x - a.x), 12);
        expect(p.spin).toBeCloseTo(-q.spin, 12);
        if (k > 0) { // step along the normal (0, sin tilt, cos tilt) between neighbours
          const d = (p.y - ps[k - 1]!.y) * Math.sin(CFG.tilt) + (p.z - ps[k - 1]!.z) * Math.cos(CFG.tilt);
          expect(d).toBeCloseTo(STACK_GAP * size, 12);
        }
      }
      const mid = heldSlot(a, CFG, (m - 1) / 2, n, STACK_GAP, blank());
      expect([mid.x, mid.y, mid.z, mid.spin]).toEqual([a.x, a.y, a.z, -0]);
    }
  });
  it('grows by `maxStep` per card while small, then compresses: the whole fan never spans more than `maxSpread`', () => {
    expect(heldStep(SMALL, CFG)).toBe(CFG.maxStep);
    for (const n of SIZES) {
      const ps = fan(a, n), span = Math.abs(ps.at(-1)!.spin - ps[0]!.spin);
      expect(span).toBeLessThanOrEqual(CFG.maxSpread + EPS);
      expect(span).toBeCloseTo(Math.min(CFG.maxStep * (ps.length - 1), CFG.maxSpread), 12);
    }
    expect(heldStep(BIG, CFG)).toBeCloseTo(CFG.maxSpread / (BIG - 1), 12);
    expect(heldStep(BIG, CFG)).toBeLessThan(heldStep(SMALL, CFG));
  });
  it('a 25+ card hand is no wider than a spread-capped one and its cards shrink, never below `shrinkTo`', () => {
    const capped = Math.floor(CFG.maxSpread / CFG.maxStep) + 2; // the first size past the spread cap
    expect(width(fan(a, BIG))).toBeLessThanOrEqual(width(fan(a, capped)) + EPS);
    expect(width(fan(a, CFG.maxCards))).toBeLessThanOrEqual(width(fan(a, BIG)) + EPS);
    expect(heldShrink(SMALL, CFG)).toBe(1); expect(heldShrink(CFG.shrinkFrom, CFG)).toBe(1);
    expect(heldShrink(BIG, CFG)).toBeLessThan(1); expect(heldShrink(BIG, CFG)).toBeGreaterThan(CFG.shrinkTo);
    expect(heldShrink(CFG.maxCards, CFG)).toBeCloseTo(CFG.shrinkTo, 12);
    expect(fan(a, BIG)[0]!.scale).toBeCloseTo(CFG.cardScale * heldShrink(BIG, CFG), 12);
  });
  it('shows every card up to `maxCards`; a slot past the cap is the last shown one', () => {
    expect(SIZES.map(n => heldShown(n, CFG))).toEqual(SIZES.map(n => Math.min(n, CFG.maxCards)));
    const over = CFG.maxCards + 5;
    expect(heldSlot(a, CFG, over - 1, over, STACK_GAP, blank())).toEqual(heldSlot(a, CFG, CFG.maxCards - 1, over, STACK_GAP, blank()));
  });
  it('`spread` 0 closes the fan onto its centre line', () => {
    for (const p of Array.from({ length: BIG }, (_, k) => heldSlot(a, CFG, k, BIG, STACK_GAP, blank(), 0))) { expect(p.x).toBeCloseTo(a.x, 12); expect(p.spin).toBeCloseTo(0, 12); }
  });
});

describe('held fans at the table', () => {
  it('every opponent fan follows its seat placement, at 2-10 players (0.85-scale seats included)', () => {
    for (const n of PLAYER_COUNTS) {
      const v = view(n), anchors = seatAnchors(n);
      for (let p = 1; p < n; p++) {
        const seat = seatPlacement(anchors[p]!, p, DEFAULT_AVATAR_CONFIG), a = heldOf(v, p);
        expect(a).toEqual(heldAnchor(seat, CFG));
        expect(heldOf(v, p)).toBe(a); // cached: nothing is built per frame
        expect(a.scale).toBe(anchors[p]!.scale);
        expect(Math.hypot(a.x, a.z)).toBeLessThan(Math.hypot(seat.x, seat.z)); // in front of the avatar, toward the table
      }
    }
  });
  it('a full fan stays outside the table rim and below the chin, even with 25+ cards', () => {
    const { ovalX, ovalZ } = WARUNG_TUNING.table, half = (TABLE.cardWidth * 1.4) / 2; // card length = 1.4 widths (cards.ts)
    for (const n of PLAYER_COUNTS) for (const cards of [SMALL, BIG]) {
      const v = holding(view(n), 1, cards), sink = createSink();
      for (let p = 1; p < n; p++) {
        sink.n = 0; writeHand(v, p, sink);
        const scale = heldOf(v, p).scale;
        for (let i = 0; i < sink.n; i++) {
          const q = sink.pool[i]!, reach = half * q.scale;
          expect(q.y + reach).toBeLessThan(CHIN_Y * scale);
          const r = Math.hypot(q.x, q.z), k = (r - reach) / r; // even a card laid flat toward the centre would stay outside the rim
          expect(Math.hypot((q.x * k) / ovalX, (q.z * k) / ovalZ)).toBeGreaterThan(1);
        }
      }
    }
  });
  it('writes a hand into the sink\'s own poses: a second pass allocates nothing', () => {
    const v = holding(view(10), 1, BIG), sink = createSink();
    for (let p = 0; p < 10; p++) writeHand(v, p, sink);
    const first = sink.pool.slice(), used = sink.n;
    sink.n = 0;
    for (let p = 0; p < 10; p++) writeHand(v, p, sink);
    expect(sink.n).toBe(used); expect(sink.pool.length).toBe(first.length);
    sink.pool.forEach((q, i) => expect(q).toBe(first[i]));
  });
});

describe('tweens start and end on the held fan', () => {
  const OPP = 1, DT = 1 / 240;
  const frames = (v: OfflineView, events: Parameters<typeof stepsFor>[0][]): { first: Pose[]; last: Pose[] } => {
    const a = createAnimator(DEFAULT_PROFILE);
    a.push({ type: 'update', view: v, events: [] }); a.tick(0);
    const dur = events.flatMap(e => stepsFor(e, v.me, DEFAULT_PROFILE, v)).reduce((s, x) => s + x.dur, 0);
    a.push({ type: 'update', view: v, events }); a.tick(0);
    const first = poses(a.frame()).map(p => ({ ...p }));
    a.tick(dur - DT);
    return { first, last: poses(a.frame()).map(p => ({ ...p })) };
  };
  const near = (p: Pose, q: Pose, eps: number): void => { for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'spin', 'roll', 'scale'] as const) expect(Math.abs(p[k] - q[k])).toBeLessThan(eps); };
  const v = view(4), held = v.players[OPP]!.count;

  it('an opponent\'s played card leaves from the middle slot of the fan they hold and lands full size on the pile', () => {
    const card = v.cards.map(c => c.id).find(id => !v.hand.includes(id) && !v.discardPile.includes(id))!;
    const { first, last } = frames(v, [{ type: 'CardPlayed', player: OPP, card }]);
    const from = slot(v, OPP, (heldShown(held, HELD) - 1) / 2, held, take(createSink()));
    near(first.find(p => p.id === card)!, from, 1e-9);
    expect(from.y).toBe(heldOf(v, OPP).y); expect(from.y).toBeGreaterThan(TABLE_Y); // off the felt: the fan centre
    const onPile = discardPose(card, Math.min(v.discardPile.length, TABLE.discard.shown) - 1, take(createSink()));
    const end = last.find(p => p.id === card)!;
    expect(Math.hypot(end.x - onPile.x, end.z - onPile.z)).toBeLessThan(0.02);
    expect(end.scale).toBeCloseTo(1, 1); expect(end.pitch).toBeCloseTo(0, 1);
  });
  it('an opponent\'s drawn card leaves the draw pile at table size and arrives on the new last slot of the held fan', () => {
    const { first, last } = frames(v, [{ type: 'CardsDrawn', player: OPP, count: 1 }]);
    const onDeck = (p: Pose): boolean => Math.abs(p.x - TABLE.drawPile.x) < 0.01 && Math.abs(p.z - TABLE.drawPile.z) < 0.01;
    const lifted = first.filter(onDeck).at(-1)!; // the travelling card is written last
    expect([lifted.scale, lifted.pitch]).toEqual([1, 0]);
    const to = slot(v, OPP, held, held + 1, take(createSink()));
    const arrived = last.filter(p => p.id === -1 && !onDeck(p)).reduce((b, p) => (Math.hypot(p.x - to.x, p.y - to.y, p.z - to.z) < Math.hypot(b.x - to.x, b.y - to.y, b.z - to.z) ? p : b));
    near(arrived, to, 0.02);
    expect(to.scale).toBe(heldOf(v, OPP).scale * HELD.cardScale * heldShrink(held + 1, HELD));
  });
  it('a 25+ card fan takes a drawn card without growing past the spread cap', () => {
    const big = holding(v, OPP, BIG), { last } = frames(big, [{ type: 'CardsDrawn', player: OPP, count: 2 }]);
    const heldPitch = Math.PI / 2 - HELD.tilt, a = heldOf(big, OPP);
    const mine = last.filter(p => Math.abs(p.pitch - heldPitch) < 0.05 && Math.hypot(p.x - a.x, p.z - a.z) < HELD.radius);
    expect(mine.length).toBe(BIG + 2);
    const spins = mine.map(p => p.spin);
    expect(Math.max(...spins) - Math.min(...spins)).toBeLessThanOrEqual(HELD.maxSpread + 0.05);
  });
});
