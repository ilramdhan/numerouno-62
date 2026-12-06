// M4-FX-05 arms hold the fan: the pure math that puts an opponent's hand on the base of its held fan
// (heldFan.ts). The fan stays on its seat-relative rest anchor — the animator's play / draw tweens keep
// ending there — and the hand tracks it: a two-bone solve from the shoulder joint to a grip point under the
// fan, re-run after every mixer step. When a lean or a reaction clip takes the shoulder further from the grip
// than the arm is long, the resting fan is drawn shifted by the shortfall (`heldShift`), so it never leaves the hand.
// M4-FX-06 the fan never cuts its holder: the body is a few balls (chest, head, read off the bones each step) and
// the fan centre is moved out of every ball it is inside (`clearSlide`), within the seat's limits (`clearSeat`).
// The grip goes with it, so the hand stays on the fan's base; the move is speed-limited (`clearEase`): no pops.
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

/** One ball of the holder's body (chest, head) in the world. */
export interface Ball { x: number; y: number; z: number; r: number }

/** The fixed inputs of `clearSlide` for one seat, in the world (build with `clearSeat`). */
export interface ClearSeat {
  /** Smallest distance from the fan centre to a ball's surface. */
  margin: number;
  /** Added to each ball's outward direction before the fan is moved out along it (zero = straight out). */
  bx: number; by: number; bz: number;
  /** Lowest height the fan centre is moved to, and the unit direction toward the table centre with the farthest the fan goes along it. */
  floor: number; fx: number; fz: number; maxForward: number;
  /** Farthest the fan is moved off its rest anchor. */
  max: number;
}

/**
 * The world-space clearance limits of a holder at fan centre `a` (its yaw and scale are used): avatars.json
 * `hold.clear` lengths × the seat's scale, the bias turned by the seat's yaw (+x = the holder's left, +z =
 * toward the table centre) and the floor measured down from the resting fan centre. Writes into `out` when given.
 */
export function clearSeat(a: HeldAnchor, cfg: ArmHoldConfig['clear'], out: ClearSeat = { margin: 0, bx: 0, by: 0, bz: 0, floor: 0, fx: 0, fz: 1, maxForward: 0, max: 0 }): ClearSeat {
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  out.margin = (cfg.fanRadius + cfg.distance) * a.scale;
  out.bx = c * cfg.side + s * cfg.forward; out.by = cfg.up; out.bz = -s * cfg.side + c * cfg.forward;
  out.floor = a.y - cfg.maxDrop * a.scale; out.fx = s; out.fz = c; out.maxForward = cfg.maxForward * a.scale;
  out.max = cfg.maxPush * a.scale;
  return out;
}

/** Rounds of `clearSlide`: each moves the fan out of every ball once, then back inside the seat's limits. */
const CLEAR_ROUNDS = 6;

/**
 * How far the fan centre resting at `rest` is moved so that it is at least `seat.margin` outside the first
 * `count` of `balls`: zero while it already is. A ball the fan is inside moves it out along the ball's own
 * outward direction plus the seat's bias; the result never goes below `seat.floor`, further than
 * `seat.maxForward` toward the table or further than `seat.max` from `rest` (these limits win over a ball).
 * It changes continuously with the balls unless a ball's centre crosses the fan centre. Writes into `out`.
 */
export function clearSlide(rest: Vec3, balls: readonly Ball[], count: number, seat: ClearSeat, out: Vec3): Vec3 {
  let px = rest.x, py = rest.y, pz = rest.z;
  for (let round = 0; round < CLEAR_ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      const b = balls[i]!, R = b.r + seat.margin, mx = px - b.x, my = py - b.y, mz = pz - b.z, d = Math.hypot(mx, my, mz);
      if (d >= R) continue;
      // Out along the ball's normal plus the bias: the ray from the point leaves the ball at t.
      let ux = seat.bx, uy = seat.by, uz = seat.bz;
      if (d > 1e-9) { ux += mx / d; uy += my / d; uz += mz / d; }
      let ul = Math.hypot(ux, uy, uz);
      if (ul < 1e-9) { ux = seat.fx; uy = 0; uz = seat.fz; ul = 1; } // on the centre with no bias: toward the table
      ux /= ul; uy /= ul; uz /= ul;
      const k = mx * ux + my * uy + mz * uz, t = -k + Math.sqrt(Math.max(0, k * k - (d * d - R * R)));
      px += ux * t; py += uy * t; pz += uz * t; moved = true;
    }
    if (!moved) break;
    if (py < seat.floor) py = seat.floor;
    const f = (px - rest.x) * seat.fx + (pz - rest.z) * seat.fz - seat.maxForward;
    if (f > 0) { px -= seat.fx * f; pz -= seat.fz * f; }
  }
  let ox = px - rest.x, oy = py - rest.y, oz = pz - rest.z;
  const l = Math.hypot(ox, oy, oz);
  if (l > seat.max) { const k = l > 0 ? Math.max(0, seat.max) / l : 0; ox *= k; oy *= k; oz *= k; }
  out.x = ox; out.y = oy; out.z = oz;
  return out;
}

/**
 * The slide drawn after `dt` seconds: `cur` moved toward `target` by at most `speed` units per second (written
 * into `cur`), so the fan never jumps — not when a clip starts or ends, not when a ball's centre crosses it.
 * `speed` 0 = follow the target exactly.
 */
export function clearEase(cur: Vec3, target: Vec3, dt: number, speed: number): Vec3 {
  const dx = target.x - cur.x, dy = target.y - cur.y, dz = target.z - cur.z, d = Math.hypot(dx, dy, dz), step = speed * dt;
  if (speed <= 0 || d <= step) { cur.x = target.x; cur.y = target.y; cur.z = target.z; } else { const k = step / d; cur.x += dx * k; cur.y += dy * k; cur.z += dz * k; }
  return cur;
}
