// M4-FX-06 the fan never cuts its holder: the pure math that moves a held fan out of its holder's chest and
// head (armHold.ts `clearSeat` / `clearSlide` / `clearEase`), its knobs (data/config/avatars.json `hold.clear`),
// and the `owner` / `held` marks that let the renderer draw a card leaving or joining a held fan where the
// holder's hand has it (animator.ts), while the animator's own endpoints stay on the rest anchor.
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type OfflineEvent, type OfflineView, type Seat } from '../../../src/client/offline/host';
import { clearEase, clearSeat, clearSlide, type Ball, type Vec3 } from '../../../src/client/scene/armHold';
import { createAnimator, poses, type Pose } from '../../../src/client/scene/animator';
import { AVATAR_DEFAULTS, DEFAULT_AVATAR_CONFIG, loadAvatarConfig } from '../../../src/client/scene/avatarConfig';
import { heldAnchor, type HeldAnchor } from '../../../src/client/scene/heldFan';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';
import { TABLE_Y } from '../../../src/client/scene/tablePoses';
import noMercy from '../../../data/config/modes/noMercy.json';
import shippedAvatars from '../../../data/config/avatars.json';
import shippedMotion from '../../../data/config/motion.json';

const CFG = DEFAULT_AVATAR_CONFIG, CLEAR = CFG.hold.clear, EPS = 1e-6;
/**
 * Fixtures — the body balls of the rig at scale 1 in the avatar's own frame (+x = its left, +z = toward the
 * table), read off window.holdDebug(): at rest in the idle clip, and at the peak of the play_card lean.
 */
const REST = { chest: { x: 0, y: 0.77, z: 0.04 }, head: { x: 0, y: 1.16, z: 0.09 } };
const LEAN = { chest: { x: 0.01, y: 0.69, z: 0.17 }, head: { x: 0.03, y: 1.0, z: 0.38 } };
/** How far the idle clips move those balls around `REST` (window.holdDebug over both idles). */
const IDLE_SWAY = 0.008;
/** Both avatar scales (layout.ts: 1, and 0.85 at 9-10 players) and a seat off the axes, so yaw matters. */
const SCALES = [1, 0.85], SEAT_YAW = 0.7, ROOT = { x: 1.2, y: 0, z: -0.8 };
/** Samples across the lean, and the largest move of the fan one sample may cause (continuity: no pop). */
const LEAN_STEPS = 200, MAX_STEP = 0.02;
/** How close to the clearance the last round of the solve has to land (scene units: a tenth of a millimetre). */
const SOLVE_TOLERANCE = 1e-4;
/** How much of the hand's offset a drawn card has taken on by its last frame in the air. */
const NEARLY_ALL = 0.9;
/** A frame step of the avatar layer (30 Hz mixers). */
const DT = 1 / 30;

const dist = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const lerp3 = (a: Vec3, b: Vec3, u: number): Vec3 => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
/** A point of the avatar's own frame in the world, for a seat at `ROOT`. */
const world = (scale: number, p: Vec3): Vec3 => {
  const s = Math.sin(SEAT_YAW), c = Math.cos(SEAT_YAW);
  return { x: ROOT.x + (c * p.x + s * p.z) * scale, y: ROOT.y + p.y * scale, z: ROOT.z + (-s * p.x + c * p.z) * scale };
};
const fanOf = (scale: number): HeldAnchor => heldAnchor({ ...ROOT, yaw: SEAT_YAW, scale }, CFG.heldFan);
/** The chest and head balls in the world for a pose `u` of the way from rest to the lean peak. */
const body = (scale: number, u: number, nudge: Vec3 = { x: 0, y: 0, z: 0 }): Ball[] => [
  { ...world(scale, { x: lerp3(REST.chest, LEAN.chest, u).x + nudge.x, y: lerp3(REST.chest, LEAN.chest, u).y + nudge.y, z: lerp3(REST.chest, LEAN.chest, u).z + nudge.z }), r: CLEAR.chestRadius * scale },
  { ...world(scale, { x: lerp3(REST.head, LEAN.head, u).x + nudge.x, y: lerp3(REST.head, LEAN.head, u).y + nudge.y, z: lerp3(REST.head, LEAN.head, u).z + nudge.z }), r: CLEAR.headRadius * scale },
];
const moved = (fan: Vec3, by: Vec3): Vec3 => ({ x: fan.x + by.x, y: fan.y + by.y, z: fan.z + by.z });

describe('avatars.json hold.clear', () => {
  it('ships every knob inside its safe range, in step with the built-in defaults', () => {
    const loaded = loadAvatarConfig(shippedAvatars);
    expect(loaded.clamped).toEqual([]);
    expect(loaded.defaulted).toEqual([]);
    expect(loaded.config.hold.clear).toEqual(CLEAR);
    expect(shippedAvatars.hold.clear).toEqual(AVATAR_DEFAULTS.hold.clear);
  });
  it('clamps a knob outside its range and defaults a missing one', () => {
    const d = AVATAR_DEFAULTS.hold.clear;
    const { config, clamped, defaulted } = loadAvatarConfig({ hold: { clear: { distance: { value: d.distance.max + 1, min: d.distance.min, max: d.distance.max } } } });
    expect(config.hold.clear.distance).toBe(d.distance.max);
    expect(clamped.map(c => c.path)).toContain('hold.clear.distance');
    expect(defaulted).toContain('hold.clear.maxPush');
    expect(config.hold.clear.maxPush).toBe(d.maxPush.value);
  });
});

describe('clearSeat', () => {
  it('scales every length with the seat and turns the bias with its yaw', () => {
    for (const scale of SCALES) {
      const fan = fanOf(scale), seat = clearSeat(fan, CLEAR);
      expect(seat.margin).toBeCloseTo((CLEAR.fanRadius + CLEAR.distance) * scale, 12);
      expect(seat.max).toBeCloseTo(CLEAR.maxPush * scale, 12);
      expect(seat.maxForward).toBeCloseTo(CLEAR.maxForward * scale, 12);
      expect(seat.floor).toBeCloseTo(fan.y - CLEAR.maxDrop * scale, 12);
      expect(Math.hypot(seat.fx, seat.fz)).toBeCloseTo(1, 12);
      // the bias in the holder's own frame is the three knobs again
      const s = Math.sin(SEAT_YAW), c = Math.cos(SEAT_YAW);
      expect(c * seat.bx - s * seat.bz).toBeCloseTo(CLEAR.side, 12);
      expect(s * seat.bx + c * seat.bz).toBeCloseTo(CLEAR.forward, 12);
      expect(seat.by).toBeCloseTo(CLEAR.up, 12);
    }
  });
});

describe('clearSlide', () => {
  it('does not move the fan at rest, nor anywhere in the idle sway, at both avatar scales', () => {
    for (const scale of SCALES) {
      const fan = fanOf(scale), seat = clearSeat(fan, CLEAR), out = { x: 9, y: 9, z: 9 };
      for (const dx of [-IDLE_SWAY, 0, IDLE_SWAY]) for (const dy of [-IDLE_SWAY, 0, IDLE_SWAY]) for (const dz of [-IDLE_SWAY, 0, IDLE_SWAY]) {
        clearSlide(fan, body(scale, 0, { x: dx, y: dy, z: dz }), 2, seat, out);
        expect(out).toEqual({ x: 0, y: 0, z: 0 });
      }
    }
  });
  it('keeps the fan at least the clearance off the chest and the head across the whole lean, inside the seat limits', () => {
    for (const scale of SCALES) {
      const fan = fanOf(scale), seat = clearSeat(fan, CLEAR), out = { x: 0, y: 0, z: 0 };
      let pushed = 0;
      for (let i = 0; i <= LEAN_STEPS; i++) {
        const balls = body(scale, i / LEAN_STEPS), at = moved(fan, clearSlide(fan, balls, 2, seat, out));
        for (const b of balls) expect(dist(at, b)).toBeGreaterThanOrEqual(b.r + seat.margin - SOLVE_TOLERANCE);
        expect(Math.hypot(out.x, out.y, out.z)).toBeLessThanOrEqual(seat.max + EPS);
        expect(at.y).toBeGreaterThanOrEqual(seat.floor - EPS);
        expect((at.x - fan.x) * seat.fx + (at.z - fan.z) * seat.fz).toBeLessThanOrEqual(seat.maxForward + EPS);
        pushed = Math.max(pushed, Math.hypot(out.x, out.y, out.z));
      }
      expect(pushed).toBeGreaterThan(seat.margin); // the lean really reaches the fan: without the slide it would cut it
    }
  });
  it('moves the fan continuously as the body leans in: no jump between neighbouring poses', () => {
    for (const scale of SCALES) {
      const fan = fanOf(scale), seat = clearSeat(fan, CLEAR), prev = { x: 0, y: 0, z: 0 }, out = { x: 0, y: 0, z: 0 };
      for (let i = 0; i <= LEAN_STEPS; i++) {
        clearSlide(fan, body(scale, i / LEAN_STEPS), 2, seat, out);
        expect(dist(out, prev)).toBeLessThanOrEqual(MAX_STEP * scale);
        prev.x = out.x; prev.y = out.y; prev.z = out.z;
      }
    }
  });
  it('never moves the fan further than maxPush, even with a ball right on it', () => {
    const fan = fanOf(1), seat = clearSeat(fan, CLEAR), out = { x: 0, y: 0, z: 0 };
    clearSlide(fan, [{ x: fan.x, y: fan.y, z: fan.z, r: CLEAR.maxPush * 4 }], 1, seat, out);
    expect(Math.hypot(out.x, out.y, out.z)).toBeLessThanOrEqual(seat.max + EPS);
    expect(Number.isFinite(out.x + out.y + out.z)).toBe(true);
  });
  it('is deterministic and writes only into its target', () => {
    const fan = fanOf(1), seat = clearSeat(fan, CLEAR), balls = body(1, 1), before = JSON.stringify([fan, seat, balls]);
    const a = clearSlide(fan, balls, 2, seat, { x: 0, y: 0, z: 0 }), b = clearSlide(fan, balls, 2, seat, { x: 5, y: 5, z: 5 });
    expect(a).toEqual(b);
    expect(JSON.stringify([fan, seat, balls])).toBe(before);
  });
});

describe('clearEase', () => {
  it('moves at most speed × dt per step, straight at the target, and lands on it', () => {
    const cur = { x: 0, y: 0, z: 0 }, target = { x: CLEAR.maxPush, y: -CLEAR.maxDrop, z: 0 }, far = dist(cur, target);
    const steps = Math.ceil(far / (CLEAR.speed * DT));
    for (let i = 1; i < steps; i++) {
      const before = { ...cur };
      clearEase(cur, target, DT, CLEAR.speed);
      expect(dist(cur, before)).toBeCloseTo(CLEAR.speed * DT, 9);
      expect(dist(cur, target)).toBeCloseTo(far - i * CLEAR.speed * DT, 9);
    }
    clearEase(cur, target, DT, CLEAR.speed);
    expect(cur).toEqual(target);
    clearEase(cur, target, DT, CLEAR.speed);
    expect(cur).toEqual(target);
  });
  it('follows the target at once with no speed limit', () => {
    const cur = { x: 0, y: 0, z: 0 }, target = { x: CLEAR.maxPush, y: 0, z: -CLEAR.maxPush };
    expect(clearEase(cur, target, DT, 0)).toEqual(target);
  });
});

describe('cards leaving and joining a held fan (animator contract)', () => {
  const SEATS: Seat[] = ['human', 'santai', 'lihai', 'kejam'], OPPONENT = 1, STEP = 1 / 120;
  const NORMAL = profile(loadMotion(shippedMotion).motion, 'normal');
  const start = (): OfflineView => {
    const m = createHost({ config: validateConfig({ ...noMercy, players: SEATS.length }), seats: SEATS, seed: 7, first: 1 }).start();
    if (m.type !== 'update') throw new Error(m.message);
    return m.view;
  };
  const VIEW = start(), ME = VIEW.me;
  const FRESH = VIEW.cards.map(c => c.id).find(id => !VIEW.hand.includes(id) && !VIEW.discardPile.includes(id))!;
  /** Every frame of the step `e` starts, as copies of its poses. */
  const film = (e: OfflineEvent): Pose[][] => {
    const a = createAnimator(NORMAL), out: Pose[][] = [];
    a.push({ view: VIEW, events: [] }); a.skip();
    a.push({ view: VIEW, events: [e] });
    a.tick(0);
    while (!a.idle) { out.push(poses(a.frame()).map(p => ({ ...p }))); a.tick(STEP); }
    return out;
  };
  const centre = (ps: Pose[]): number => ps.reduce((s, p) => s + Math.hypot(p.x, p.z), 0) / ps.length;

  it('keeps an opponent\'s fan with its hand while they draw, and brings the new card in from 0 to all of the hand\'s offset', () => {
    const frames = film({ type: 'CardsDrawn', player: OPPONENT, count: 1 }), n0 = VIEW.players[OPPONENT]!.count;
    let last = 0;
    for (const f of frames) {
      const mine = f.filter(p => p.owner === OPPONENT);
      expect(mine.filter(p => p.held === 1).length).toBeGreaterThanOrEqual(n0);
      const coming = mine.filter(p => p.held < 1);
      expect(coming.length).toBeLessThanOrEqual(1);
      if (coming[0]) { expect(coming[0].held).toBeGreaterThanOrEqual(last); last = coming[0].held; }
    }
    expect(frames[0]!.filter(p => p.owner === OPPONENT && p.held < 1).every(p => p.held < 0.5)).toBe(true);
    expect(last).toBeGreaterThan(NEARLY_ALL);
  });
  it('lets an opponent\'s played card leave from where the hand has the fan: all of the offset at first, none on the pile', () => {
    const frames = film({ type: 'CardPlayed', player: OPPONENT, card: FRESH });
    const flight = frames.map(f => f.find(p => p.id === FRESH)!);
    expect(flight.every(p => p.owner === OPPONENT)).toBe(true);
    expect(flight[0]!.held).toBe(1);
    expect(flight.at(-1)!.held).toBe(0);
    for (let i = 1; i < flight.length; i++) expect(flight[i]!.held).toBeLessThanOrEqual(flight[i - 1]!.held);
  });
  it('never marks your own cards: the own fan lies on the felt, no hand moves it', () => {
    for (const e of [{ type: 'CardsDrawn', player: ME, count: 1, cards: [FRESH] }, { type: 'CardPlayed', player: ME, card: VIEW.hand[0]! }] as OfflineEvent[]) {
      for (const f of film(e)) expect(f.some(p => p.owner === ME)).toBe(false);
    }
  });
  it('spills an eliminated opponent\'s held fan toward the table centre and onto the felt, never back through its holder', () => {
    const frames = film({ type: 'PlayerEliminated', player: OPPONENT }).map(f => f.filter(p => p.owner === OPPONENT)).filter(f => f.length > 0);
    expect(frames.length).toBeGreaterThan(1);
    const from = centre(frames[0]!);
    for (const f of frames) {
      expect(centre(f)).toBeLessThanOrEqual(from + EPS);
      for (const p of f) expect(p.y).toBeGreaterThanOrEqual(TABLE_Y - EPS);
    }
    expect(centre(frames.at(-1)!)).toBeLessThan(from - NORMAL.eliminate.heldSpill / 2);
  });
});
