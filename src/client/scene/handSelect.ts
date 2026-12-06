// Own-hand card select (M4-FX-03): which card of the fan a pointer ray hits, how far each card is raised
// (hover / keyboard focus / selected) and the raised pose itself. Pure math, no three.js, no DOM: main.ts
// feeds it a ray and the HUD's selection, and it rewrites the animator's poses in place. Nothing is
// allocated per frame or per pointer move (typed arrays grow only when a bigger deck arrives). Every
// length, angle, time and curve comes from the motion profile (`select` in data/config/motion.json).
import type { OfflineView } from '../offline/host';
import { EASES } from './easing';
import type { Profile } from './motionConfig';
import { HAND_PITCH, handX, handZ, STACK_GAP, TABLE, TABLE_Y, type Pose } from './tablePoses';

/** What the HUD says about the own hand: the hovered / focused card, the selected one (−1 = none), and whether the hovered card may be played. */
export type Selection = { hover: number; selected: number; hoverPlayable: boolean };

/**
 * The hand index of the top-most own card the ray (origin `o`, direction `d`, world space) hits in the
 * resting fan of `view`, or −1. Tested against the resting slots, not the raised poses, so a card that
 * lifts under the pointer cannot flicker out from under it.
 */
export function pickOwn(view: OfflineView, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const n = view.hand.length;
  if (view.me < 0 || n === 0) return -1;
  const f = TABLE.ownFan, step = Math.min(f.maxStep, f.arc / n), sp = Math.sin(HAND_PITCH), cp = Math.cos(HAND_PITCH);
  const dn = dy * cp + dz * sp; // ray · fan normal (0, cos, sin)
  if (dn > -1e-6) return -1; // parallel to the fan, or looking at its back
  const hx = handX(view, view.me), hy = TABLE_Y + f.lift, hz = handZ(view, view.me);
  const on = (hx - ox) * 0 + (hy - oy) * cp + (hz - oz) * sp, hw = TABLE.cardWidth / 2, hl = TABLE.cardLength / 2;
  for (let k = n - 1; k >= 0; k--) { // later cards cover earlier ones
    const t = (on + k * STACK_GAP) / dn; // card k lies k gaps up the normal
    if (t <= 0) continue;
    // the hit in fan-plane coordinates: u along world x, v down the tilted plane toward the player
    const u = ox + dx * t - hx, v = -(oy + dy * t - hy) * sp + (oz + dz * t - hz) * cp;
    const a = (k - (n - 1) / 2) * step, sa = Math.sin(a), ca = Math.cos(a);
    const ru = u - sa * f.radius, rv = v - f.radius * (1 - ca);
    if (Math.abs(ru * ca + rv * sa) <= hw && Math.abs(-ru * sa + rv * ca) <= hl) return k;
  }
  return -1;
}

/** How far (0..1 of the full raise) card `id` should be raised: 1 selected, the `hover` share under the pointer / focus (the `unplayable` share when it cannot be played), else 0. */
export function liftTarget(id: number, sel: Readonly<Selection>, P: Profile): number {
  if (id < 0) return 0;
  if (id === sel.selected) return 1;
  if (id === sel.hover) return sel.hoverPlayable ? P.select.hover : P.select.unplayable;
  return 0;
}

/**
 * Raises `q` by `e` (0..1) of the full select raise: up by `lift`, slid by `rise` up its own length
 * (away from the player), tilted by `tiltDeg` toward the camera, and pushed `side` scene units along its
 * own width (neighbours parting). `flat` keeps it in the plane of the fan (the slide only): a card that
 * cannot be played peeks out from under its neighbours instead of rising over them. Reduced motion
 * (`arcs` off) keeps the raise and drops the tilt.
 */
export function raise(q: Pose, e: number, side: number, P: Profile, flat = false): Pose {
  const s = P.select, sy = Math.sin(q.yaw), cy = Math.cos(q.yaw), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), ss = Math.sin(q.spin), cs = Math.cos(q.spin);
  // the card's length axis (toward the player) and width axis after Ry(yaw)·Rx(pitch)·Ry(spin)
  const lx = ss, ly = -cs * sp, lz = cs * cp, wx = cs, wy = ss * sp, wz = -ss * cp, r = -s.rise * e;
  const mx = lx * r + wx * side, mz = lz * r + wz * side;
  q.x += mx * cy + mz * sy; q.z += -mx * sy + mz * cy;
  q.y += ly * r + wy * side + (flat ? 0 : s.lift * e);
  if (P.arcs && !flat) q.pitch += (s.tiltDeg * Math.PI / 180) * e;
  return q;
}

/** The running raise of every card. */
export type HandLift = {
  /** Tweens each card's raise toward its target over `select.dur` on the `select.ease` curve (at once in reduced motion) and notes where each card of `view`'s hand sits. */
  tick(dt: number, view: OfflineView | null, sel: Readonly<Selection>, P: Profile): void;
  /** Rewrites `poses` in place: raised cards rise, their neighbours in the hand part. Call once per drawn frame, after `tick`. */
  apply(poses: readonly Pose[], P: Profile): void;
  /** The raise of card `id` now: 0..1 of the full raise. */
  amount(id: number): number;
};

/** Creates the raise state (one per table). */
export function createHandLift(): HandLift {
  // per card id: the raise now, the tween it is on (from → to at progress t) and whether it stays flat in the fan
  let val = new Float32Array(0), from = new Float32Array(0), to = new Float32Array(0), prog = new Float32Array(0), flat = new Uint8Array(0);
  let slot = new Int16Array(0), lifted = new Int16Array(0), cards = 0, nLifted = 0;
  return {
    tick(dt, view, sel, P) {
      const n = view ? view.cards.length : 0;
      if (n > val.length) { // a bigger deck: the only allocation
        const grow = (a: Float32Array) => { const b = new Float32Array(n); b.set(a); return b; };
        val = grow(val); from = grow(from); to = grow(to); prog = grow(prog);
        const f = new Uint8Array(n); f.set(flat); flat = f; slot = new Int16Array(n); lifted = new Int16Array(n);
      }
      cards = n; nLifted = 0;
      if (!view) return;
      slot.fill(-1, 0, n);
      for (let k = 0; k < view.hand.length; k++) { const id = view.hand[k]!; if (id >= 0 && id < n) slot[id] = k; }
      const step = P.arcs ? dt / P.select.dur : 1, ease = EASES[P.select.ease];
      for (let id = 0; id < n; id++) {
        const target = Math.fround(slot[id]! >= 0 ? liftTarget(id, sel, P) : 0); // as the float32 arrays hold it
        if (target !== to[id]) { from[id] = val[id]!; to[id] = target; prog[id] = 0; if (target > 0) flat[id] = id !== sel.selected && !sel.hoverPlayable ? 1 : 0; }
        if (prog[id]! < 1) { const u = prog[id] = Math.min(1, prog[id]! + step); val[id] = u >= 1 ? to[id]! : from[id]! + (to[id]! - from[id]!) * ease(u); }
        if (val[id]! > 0 && slot[id]! >= 0) lifted[nLifted++] = id;
      }
    },
    apply(poses, P) {
      const s = P.select;
      for (let i = 0; i < poses.length; i++) {
        const q = poses[i]!, id = q.id;
        if (id < 0 || id >= cards) continue;
        const k = slot[id]!;
        let side = 0;
        if (P.arcs && k >= 0) for (let j = 0; j < nLifted; j++) { // neighbours of a raised card step aside, less the further they are
          const o = lifted[j]!, dk = k - slot[o]!;
          if (dk !== 0 && !flat[o]) side += Math.sign(dk) * s.part * val[o]! * Math.max(0, 1 - (Math.abs(dk) - 1) / s.partReach);
        }
        const e = val[id]!;
        if (e > 0 || side !== 0) raise(q, e, side, P, flat[id] === 1);
      }
    },
    amount: id => (id >= 0 && id < cards ? val[id]! : 0),
  };
}
