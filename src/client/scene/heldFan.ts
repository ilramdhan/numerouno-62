// M4-FX-02 held fans: an opponent holds a small face-down fan in front of the chest instead of laying it
// on the felt. The fan hangs on a seat-relative anchor built from the seat's placement (avatarConfig.ts
// `seatPlacement`: the avatar's root, yaw and scale), so it follows the 0.85-scale seats of a 9-10 player
// table. Every length and angle is a knob of data/config/avatars.json `heldFan`.
// Pure math, no three.js; poses are written into a caller-provided target (nothing is allocated per call).
import type { AvatarConfig, SeatPlacement } from './avatarConfig';

/** The resolved `heldFan` knobs. */
export type HeldFanConfig = AvatarConfig['heldFan'];

/** The fields of a card pose a held slot writes (tablePoses.ts `Pose` has them all). */
export interface HeldPose { x: number; y: number; z: number; yaw: number; pitch: number; spin: number; roll: number; scale: number }

/** Where one seat holds its fan: the fan centre in the world, the holder's yaw and the seat's scale. */
export interface HeldAnchor { x: number; y: number; z: number; yaw: number; scale: number }

/**
 * The fan centre for a seat placement: `forward` in front of the avatar's root (toward the table centre)
 * and `height` above it, both multiplied by the avatar's scale. Writes into `out` when given.
 */
export function heldAnchor(seat: Pick<SeatPlacement, 'x' | 'y' | 'z' | 'yaw' | 'scale'>, cfg: HeldFanConfig, out: HeldAnchor = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 }): HeldAnchor {
  out.x = seat.x + Math.sin(seat.yaw) * cfg.forward * seat.scale;
  out.y = seat.y + cfg.height * seat.scale;
  out.z = seat.z + Math.cos(seat.yaw) * cfg.forward * seat.scale;
  out.yaw = seat.yaw; out.scale = seat.scale;
  return out;
}

/** How many cards of a hand of `n` a held fan shows (`maxCards` caps the instances one seat can take). */
export const heldShown = (n: number, cfg: HeldFanConfig): number => Math.min(n, cfg.maxCards);

/**
 * Angle between two neighbouring cards of a fan of `m` shown cards: `maxStep`, narrowed so the whole fan
 * never spans more than `maxSpread` — a large hand overlaps more instead of growing wider.
 */
export const heldStep = (m: number, cfg: HeldFanConfig): number => (m > 1 ? Math.min(cfg.maxStep, cfg.maxSpread / (m - 1)) : cfg.maxStep);

/**
 * Card size multiplier for a fan of `m` shown cards: 1 up to `shrinkFrom` cards, then down in a straight
 * line to `shrinkTo` at `maxCards`. The seat's scale and `cardScale` are multiplied in by `heldSlot`.
 */
export function heldShrink(m: number, cfg: HeldFanConfig): number {
  const span = cfg.maxCards - cfg.shrinkFrom;
  if (m <= cfg.shrinkFrom || span <= 0) return 1;
  return 1 + (cfg.shrinkTo - 1) * Math.min(1, (m - cfg.shrinkFrom) / span);
}

/**
 * Writes where card `k` of a hand of `n` cards sits in the fan held at `a` (position, rotation and scale)
 * into `out`. The fan is one plane standing in front of the holder, its top leaning back toward them by
 * `tilt`, backs toward the table; cards turn by in-plane spin around a pivot `radius` below the fan
 * centre and sit one `gap` apart along the plane normal, so no card cuts another. `k` may be fractional
 * (the fan centre is (m − 1) / 2, m = the shown count); a `k` past the shown cards takes the last slot.
 * `spread` scales the fan: 1 = resting, 0 = collapsed onto its centre.
 */
export function heldSlot<T extends HeldPose>(a: HeldAnchor, cfg: HeldFanConfig, k: number, n: number, gap: number, out: T, spread = 1): T {
  const m = heldShown(n, cfg), i = Math.min(k, Math.max(m - 1, 0)), o = i - (m - 1) / 2;
  const size = a.scale * cfg.cardScale * heldShrink(m, cfg), r = cfg.radius * size;
  const ang = o * heldStep(m, cfg) * spread, u = Math.sin(ang) * r, w = r * (1 - Math.cos(ang)), g = o * gap * size;
  const st = Math.sin(cfg.tilt), ct = Math.cos(cfg.tilt);
  // Seat-local: +x = the holder's left, +z = toward the table centre. The plane's up is (0, ct, −st), its normal (0, st, ct).
  const ly = -w * ct + g * st, lz = w * st + g * ct, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  out.x = a.x + c * u + s * lz;
  out.y = a.y + ly;
  out.z = a.z - s * u + c * lz;
  out.yaw = a.yaw; out.pitch = Math.PI / 2 - cfg.tilt; out.spin = -ang; out.roll = Math.PI; out.scale = size;
  return out;
}
