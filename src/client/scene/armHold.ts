// M4-FX-05 arms hold the fan: the pure math that puts an opponent's hand on the base of its held fan
// (heldFan.ts). The fan stays on its seat-relative rest anchor — the animator's play / draw tweens keep
// ending there — and the hand tracks it: a two-bone solve from the shoulder joint to a grip point under the
// fan, re-run after every mixer step. When a lean or a reaction clip takes the shoulder further from the grip
// than the arm is long, the resting fan is drawn shifted by the shortfall (`heldShift`), so it never leaves the hand.
// Every offset, the blend time and the reactions that let go are knobs of data/config/avatars.json `hold`.
// Pure: no three.js; results are written into caller-provided targets (nothing is allocated per call).
import type { AvatarConfig } from './avatarConfig';
import type { HeldAnchor } from './heldFan';

/** The resolved `hold` knobs. */
export type ArmHoldConfig = AvatarConfig['hold'];

/** A point or direction in the world. */
export interface Vec3 { x: number; y: number; z: number }

/** One solved arm: where the elbow and the wrist go, and how far the wrist stays from its target (0 = on it). */
export interface ArmSolve { ex: number; ey: number; ez: number; hx: number; hy: number; hz: number; gap: number }

/** A fresh, zeroed `ArmSolve` (build one per arm at set-up, reuse it every step). */
export const armSolve = (): ArmSolve => ({ ex: 0, ey: 0, ez: 0, hx: 0, hy: 0, hz: 0, gap: 0 });

/**
 * Where the holding wrist goes for the fan held at `a`: `side` to the holder's left of the fan centre,
 * `drop` below it and `back` behind it (toward the holder), each multiplied by the seat's scale — the same
 * seat-local frame as `heldSlot` (+x = the holder's left, +z = toward the table centre). Writes into `out`.
 */
export function gripPoint(a: HeldAnchor, cfg: ArmHoldConfig, out: Vec3): Vec3 {
  const lx = cfg.side * a.scale, lz = -cfg.back * a.scale, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  out.x = a.x + c * lx + s * lz;
  out.y = a.y - cfg.drop * a.scale;
  out.z = a.z - s * lx + c * lz;
  return out;
}

/**
 * The elbow hint for a holder turned by `yaw`: a world direction pointing down, `elbowOut` to the holder's
 * left and `elbowBack` away from the table. The solve bends the elbow toward it. Not normalised.
 */
export function elbowHint(yaw: number, cfg: ArmHoldConfig, out: Vec3): Vec3 {
  const s = Math.sin(yaw), c = Math.cos(yaw), lx = cfg.elbowOut, lz = -cfg.elbowBack;
  out.x = c * lx + s * lz; out.y = -1; out.z = -s * lx + c * lz;
  return out;
}

/**
 * Two-bone solve: an arm of lengths `upper` and `fore` from the shoulder joint `s` toward `t`, the elbow
 * bent toward the hint direction `pole`. A target further than `stretch` × the arm's length (or closer than
 * the two bones allow) is approached along the same line and the shortfall is reported as `gap`; inside
 * that range the wrist lands on the target (`gap` 0). Writes the elbow and wrist into `out`.
 */
export function solveArm(s: Vec3, t: Vec3, upper: number, fore: number, pole: Vec3, stretch: number, out: ArmSolve): ArmSolve {
  let dx = t.x - s.x, dy = t.y - s.y, dz = t.z - s.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-9) { dx = 0; dy = -1; dz = 0; } else { dx /= d; dy /= d; dz /= d; } // a target on the shoulder: reach straight down
  const reach = Math.min((upper + fore) * stretch, upper + fore), near = Math.abs(upper - fore);
  const dc = Math.min(reach, Math.max(near, d));
  // The elbow sits on the circle where the two bone spheres meet: `along` up the shoulder→wrist line, `off` out of it.
  const along = (upper * upper - fore * fore + dc * dc) / (2 * dc || 1), off = Math.sqrt(Math.max(0, upper * upper - along * along));
  // The hint without its part along the line; a hint on the line falls back to any perpendicular.
  let k = pole.x * dx + pole.y * dy + pole.z * dz, px = pole.x - k * dx, py = pole.y - k * dy, pz = pole.z - k * dz, pl = Math.hypot(px, py, pz);
  if (pl < 1e-9) {
    if (Math.abs(dy) < 0.9) { k = dy; px = -k * dx; py = 1 - k * dy; pz = -k * dz; } else { k = dx; px = 1 - k * dx; py = -k * dy; pz = -k * dz; }
    pl = Math.hypot(px, py, pz);
  }
  px /= pl; py /= pl; pz /= pl;
  out.ex = s.x + dx * along + px * off; out.ey = s.y + dy * along + py * off; out.ez = s.z + dz * along + pz * off;
  out.hx = s.x + dx * dc; out.hy = s.y + dy * dc; out.hz = s.z + dz * dc;
  out.gap = Math.abs(d - dc);
  return out;
}

/**
 * Whether an avatar holds its fan now: it has at least one card, is not eliminated, and the reaction it
 * plays (reactions.json key; undefined while idling) is not one of the `release` switches set to true.
 */
export function holdsFan(cards: number, eliminated: boolean, reaction: string | undefined, cfg: ArmHoldConfig): boolean {
  if (!(cards > 0) || eliminated) return false;
  return reaction === undefined || (cfg.release as Readonly<Record<string, boolean>>)[reaction] !== true;
}

/** The hold weight after `dt` seconds: `w` moved toward 1 (holding) or 0 at a rate of one full swing per `blend` seconds. */
export function holdWeight(w: number, holding: boolean, dt: number, blend: number): number {
  if (blend <= 0) return holding ? 1 : 0;
  return holding ? Math.min(1, w + dt / blend) : Math.max(0, w - dt / blend);
}

/**
 * How far a resting held fan is drawn off its rest anchor so it stays in the holding hand: the part of the way
 * to `grip` the solved wrist could not go (zero while the grip is in reach), times the eased hold weight `e`.
 * The animator's poses never carry it — tweens keep ending on the rest anchor. Writes into `out`.
 */
export function heldShift(sol: ArmSolve, grip: Vec3, e: number, out: Vec3): Vec3 {
  out.x = (sol.hx - grip.x) * e; out.y = (sol.hy - grip.y) * e; out.z = (sol.hz - grip.z) * e;
  return out;
}

/** Smoothstep of a hold weight: the arm leaves and reaches the fan without a jerk. */
export const holdEase = (w: number): number => w * w * (3 - 2 * w);
