// M4-FX-05 arms hold the fan: the pure solve that puts an opponent's wrist on its held fan's grip point
// (armHold.ts), its knobs (data/config/avatars.json `hold`), and the `owner` mark that lets the renderer draw a
// resting held fan with its holder's hand while the animator's poses stay on the rest anchor (tablePoses.ts).
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type OfflineView, type Seat } from '../../../src/client/offline/host';
import { armSolve, elbowHint, gripPoint, heldShift, holdEase, holdsFan, holdWeight, solveArm, type Vec3 } from '../../../src/client/scene/armHold';
import { AVATAR_DEFAULTS, DEFAULT_AVATAR_CONFIG, loadAvatarConfig, seatPlacement } from '../../../src/client/scene/avatarConfig';
import { heldAnchor, type HeldAnchor } from '../../../src/client/scene/heldFan';
import { seatAnchors } from '../../../src/client/scene/layout';
import { createSink, heldOf, slot, take, writeResting } from '../../../src/client/scene/tablePoses';
import noMercy from '../../../data/config/modes/noMercy.json';
import shipped from '../../../data/config/avatars.json';
import reactions from '../../../assets/m1/avatars/reactions.json';

const CFG = DEFAULT_AVATAR_CONFIG, HOLD = CFG.hold, EPS = 1e-9;
/** Fixtures — the rig at scale 1, read from base_body.glb / the idle clip: the left shoulder joint in the avatar's own frame and the two arm bones. */
const SHOULDER = { x: 0.165, y: 0.867, z: 0.037 }, UPPER = 0.15, FORE = 0.15;
/** How far the idle clips move the shoulder joint around `SHOULDER` (window.holdDebug over both idles). */
const IDLE_SWAY = 0.01;
/** Both avatar scales (layout.ts: 1, and 0.85 at 9-10 players), and a full-size and a crowded table. */
const SCALES = [1, 0.85], TABLES = [6, 10];
/** A seat somewhere off the axes, so yaw matters. */
const SEAT_YAW = 0.7;
const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** A point of the avatar's own frame (+x = its left, +z = toward the table) in the world, for a seat at `a`'s root. */
const world = (root: Vec3, yaw: number, scale: number, p: Vec3): Vec3 => {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return v3(root.x + (c * p.x + s * p.z) * scale, root.y + p.y * scale, root.z + (-s * p.x + c * p.z) * scale);
};
const seatAt = (scale: number): { x: number; y: number; z: number; yaw: number; scale: number } => ({ x: 1.2, y: 0, z: -0.8, yaw: SEAT_YAW, scale });
const view = (players: number): OfflineView => {
  const seats: Seat[] = ['human', ...Array.from({ length: players - 1 }, () => 'santai' as const)];
  const m = createHost({ config: validateConfig({ ...noMercy, players }), seats, seed: 1, first: 1 }).start();
  if (m.type !== 'update') throw new Error(m.message);
  return m.view;
};

describe('avatars.json hold', () => {
  it('ships every knob inside its safe range, in step with the built-in defaults', () => {
    const loaded = loadAvatarConfig(shipped);
    expect(loaded.clamped).toEqual([]); expect(loaded.defaulted).toEqual([]);
    expect(loaded.config.hold).toEqual(HOLD);
    expect(Object.keys((shipped as { hold: object }).hold).sort()).toEqual(Object.keys(AVATAR_DEFAULTS.hold).sort());
  });

  it('has one release switch per reaction of reactions.json', () => {
    expect(Object.keys(HOLD.release).sort()).toEqual(Object.keys((reactions as { reactions: object }).reactions).sort());
  });

  it('clamps a knob outside its range and defaults a missing or malformed one', () => {
    const raw = { ...shipped, hold: { ...shipped.hold, blend: { value: 9 }, stretch: 'long', release: { ...shipped.hold.release, win: 'yes' } } };
    const r = loadAvatarConfig(raw);
    expect(r.config.hold.blend).toBe(AVATAR_DEFAULTS.hold.blend.max);
    expect(r.clamped).toEqual([{ path: 'hold.blend', from: 9, to: AVATAR_DEFAULTS.hold.blend.max }]);
    expect(r.config.hold.stretch).toBe(AVATAR_DEFAULTS.hold.stretch.value);
    expect(r.config.hold.release.win).toBe(AVATAR_DEFAULTS.hold.release.win);
    expect(r.defaulted).toEqual(['hold.stretch', 'hold.release.win']);
  });
});

describe('gripPoint / elbowHint', () => {
  it('hangs the grip on the fan anchor: side to the holder\'s left, drop below, back toward the holder, all × scale', () => {
    for (const scale of SCALES) {
      const a: HeldAnchor = { x: 0, y: 1, z: 0, yaw: 0, scale }, g = gripPoint(a, HOLD, v3());
      expect(g.x).toBeCloseTo(HOLD.side * scale, 12);
      expect(g.y).toBeCloseTo(1 - HOLD.drop * scale, 12);
      expect(g.z).toBeCloseTo(-HOLD.back * scale, 12);
    }
  });

  it('turns with the seat: the grip is the same point of the holder\'s own frame at any yaw', () => {
    for (const scale of SCALES) {
      const seat = seatAt(scale), a = heldAnchor(seat, CFG.heldFan);
      const want = world(seat, seat.yaw, scale, v3(HOLD.side, CFG.heldFan.height - HOLD.drop, CFG.heldFan.forward - HOLD.back));
      expect(dist(gripPoint(a, HOLD, v3()), want)).toBeLessThan(EPS);
    }
  });

  it('points the elbow down, out to the holder\'s left and away from the table', () => {
    const h = elbowHint(0, HOLD, v3());
    expect(h).toEqual({ x: HOLD.elbowOut, y: -1, z: -HOLD.elbowBack });
    const t = elbowHint(SEAT_YAW, HOLD, v3()), left = world(v3(), SEAT_YAW, 1, v3(1, 0, 0)), front = world(v3(), SEAT_YAW, 1, v3(0, 0, 1));
    expect(t.x * left.x + t.z * left.z).toBeCloseTo(HOLD.elbowOut, 12);
    expect(t.x * front.x + t.z * front.z).toBeCloseTo(-HOLD.elbowBack, 12);
  });
});

describe('solveArm', () => {
  it('puts the wrist on the shipped grip point from the idle shoulder, at both avatar scales, bones unstretched', () => {
    for (const scale of SCALES) {
      const seat = seatAt(scale), s = world(seat, seat.yaw, scale, SHOULDER), grip = gripPoint(heldAnchor(seat, CFG.heldFan), HOLD, v3());
      const sol = solveArm(s, grip, UPPER * scale, FORE * scale, elbowHint(seat.yaw, HOLD, v3()), HOLD.stretch, armSolve());
      const elbow = v3(sol.ex, sol.ey, sol.ez), wrist = v3(sol.hx, sol.hy, sol.hz);
      expect(sol.gap).toBe(0);
      expect(dist(wrist, grip)).toBeLessThan(EPS);
      expect(dist(s, elbow)).toBeCloseTo(UPPER * scale, 9);
      expect(dist(elbow, wrist)).toBeCloseTo(FORE * scale, 9);
      expect(elbow.y).toBeLessThan(Math.max(s.y, wrist.y)); // bent downward, as the hint asks
    }
  });

  it('keeps the shipped grip inside the arm\'s reach through the idle sway (the fan rests in the hand without being shifted)', () => {
    const grip = v3(HOLD.side, CFG.heldFan.height - HOLD.drop, CFG.heldFan.forward - HOLD.back);
    expect(dist(SHOULDER, grip) + IDLE_SWAY).toBeLessThan((UPPER + FORE) * HOLD.stretch);
    expect(dist(SHOULDER, grip)).toBeGreaterThan(Math.abs(UPPER - FORE));
  });

  it('stops at the longest reach on the line to a target too far away, and reports the shortfall', () => {
    const s = v3(0, 1, 0), far = (UPPER + FORE) * 2, t = v3(0, 1, far);
    const sol = solveArm(s, t, UPPER, FORE, v3(0, -1, 0), HOLD.stretch, armSolve()), reach = (UPPER + FORE) * HOLD.stretch;
    expect(sol.hx).toBeCloseTo(0, 12); expect(sol.hy).toBeCloseTo(1, 12); expect(sol.hz).toBeCloseTo(reach, 12);
    expect(sol.gap).toBeCloseTo(far - reach, 12);
    expect(dist(s, v3(sol.ex, sol.ey, sol.ez))).toBeCloseTo(UPPER, 9);
    expect(dist(v3(sol.ex, sol.ey, sol.ez), v3(sol.hx, sol.hy, sol.hz))).toBeCloseTo(FORE, 9);
  });

  it('stays finite for a target on the shoulder and for a hint along the arm', () => {
    for (const [t, pole] of [[v3(0, 1, 0), v3(0, -1, 0)], [v3(0, 1 - UPPER, 0), v3(0, -1, 0)], [v3(UPPER, 1, 0), v3(1, 0, 0)]] as const) {
      const sol = solveArm(v3(0, 1, 0), t, UPPER, FORE, pole, HOLD.stretch, armSolve());
      for (const n of Object.values(sol)) expect(Number.isFinite(n)).toBe(true);
      expect(dist(v3(0, 1, 0), v3(sol.ex, sol.ey, sol.ez))).toBeCloseTo(UPPER, 9);
    }
  });

  it('is deterministic and writes only into its target', () => {
    const s = v3(0.1, 0.9, 0), t = v3(0, 0.75, 0.2), pole = v3(0.5, -1, -0.3), a = armSolve();
    expect(solveArm(s, t, UPPER, FORE, pole, HOLD.stretch, a)).toBe(a);
    expect(solveArm(s, t, UPPER, FORE, pole, HOLD.stretch, armSolve())).toEqual(a);
    expect([s, t, pole]).toEqual([v3(0.1, 0.9, 0), v3(0, 0.75, 0.2), v3(0.5, -1, -0.3)]);
  });
});

describe('heldShift', () => {
  it('is zero while the grip is in reach and the shortfall once it is not, scaled by the eased weight', () => {
    const s = v3(0, 1, 0), near = v3(0, 0.9, 0.2), far = v3(0, 1, (UPPER + FORE) * 2), pole = v3(0, -1, 0), half = 0.5;
    expect(dist(heldShift(solveArm(s, near, UPPER, FORE, pole, HOLD.stretch, armSolve()), near, 1, v3()), v3())).toBeLessThan(EPS);
    const sol = solveArm(s, far, UPPER, FORE, pole, HOLD.stretch, armSolve()), full = heldShift(sol, far, 1, v3());
    expect(dist(full, v3())).toBeCloseTo(sol.gap, 12);
    expect(dist(v3(far.x + full.x, far.y + full.y, far.z + full.z), v3(sol.hx, sol.hy, sol.hz))).toBeLessThan(EPS); // the fan lands in the hand
    expect(heldShift(sol, far, half, v3()).z).toBeCloseTo(full.z * half, 12);
    expect(dist(heldShift(sol, far, 0, v3()), v3())).toBe(0);
  });
});

describe('holdsFan / holdWeight', () => {
  it('holds with at least one card, and lets go with none, when eliminated, or during a release reaction', () => {
    const released = Object.entries(HOLD.release).filter(([, on]) => on).map(([key]) => key), kept = Object.entries(HOLD.release).filter(([, on]) => !on).map(([key]) => key);
    expect(released).toEqual(expect.arrayContaining(['mercy_eliminated', 'slump']));
    expect(holdsFan(1, false, undefined, HOLD)).toBe(true);
    expect(holdsFan(0, false, undefined, HOLD)).toBe(false);
    expect(holdsFan(1, true, undefined, HOLD)).toBe(false);
    for (const key of released) expect(holdsFan(1, false, key, HOLD)).toBe(false);
    for (const key of kept) expect(holdsFan(1, false, key, HOLD)).toBe(true);
    expect(holdsFan(1, false, 'not_a_reaction', HOLD)).toBe(true);
  });

  it('swings fully in `blend` seconds, either way, and at once with no blend time', () => {
    const steps = 8, dt = HOLD.blend / steps;
    let w = 0;
    for (let i = 0; i < steps; i++) { w = holdWeight(w, true, dt, HOLD.blend); expect(w).toBeGreaterThan(0); }
    expect(w).toBeCloseTo(1, 9);
    expect(holdWeight(w, true, dt, HOLD.blend)).toBe(1);
    for (let i = 0; i < steps; i++) w = holdWeight(w, false, dt, HOLD.blend);
    expect(w).toBeCloseTo(0, 9);
    expect(holdWeight(w, false, dt, HOLD.blend)).toBe(0); // 0 cards: back on the clip's own pose
    expect(holdWeight(0, true, dt, 0)).toBe(1); expect(holdWeight(1, false, dt, 0)).toBe(0);
    expect([holdEase(0), holdEase(0.5), holdEase(1)]).toEqual([0, 0.5, 1]);
  });
});

describe('held fan poses (animator contract)', () => {
  it('marks only resting held-fan cards with their owner; piles, the own hand and tween endpoints carry none', () => {
    for (const players of TABLES) {
      const v = view(players), sink = createSink();
      writeResting(v, sink);
      const owned = new Map<number, number>();
      for (let i = 0; i < sink.n; i++) { const o = sink.pool[i]!.owner; if (o >= 0) owned.set(o, (owned.get(o) ?? 0) + 1); }
      expect([...owned.keys()].sort((a, b) => a - b)).toEqual(v.players.map((_, p) => p).filter(p => p !== v.me && v.players[p]!.count > 0));
      for (const [p, n] of owned) expect(n).toBe(v.players[p]!.count);
      const opponent = (v.me + 1) % players, end = slot(v, opponent, 0, v.players[opponent]!.count, take(createSink()));
      expect(end.owner).toBe(-1); // a play / draw tween ends on the rest slot, never on a hand-shifted one
    }
  });

  it('rests on the same seat-relative anchor the grip is built from', () => {
    for (const players of TABLES) {
      const v = view(players), anchors = seatAnchors(players);
      for (let seat = 1; seat < players; seat++) {
        const p = (v.me + seat) % players, a = heldAnchor(seatPlacement(anchors[seat]!, seat, CFG), CFG.heldFan);
        expect(heldOf(v, p)).toEqual(a);
      }
    }
  });
});
