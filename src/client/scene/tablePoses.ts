// Where cards rest on the table (M1-E4-S03 layout, split out of animator.ts in M4-E2-S01): piles, the
// own fan, opponents' held face-down fans (M4-FX-02, heldFan.ts), and the per-slot math the animator tweens between. Pure math, no
// three.js. Poses are written into a reusable sink so the animator allocates nothing per frame.
// Main-thread rule: @numerouno/rules as types only.
import type { Card, CardId } from '@numerouno/rules';
import type { OfflineView } from '../offline/host';
import type { CardFace } from './cardKeys';
import avatarsJson from '../../../data/config/avatars.json';
import { loadAvatarConfig, seatPlacement } from './avatarConfig';
import { heldAnchor, heldShown, heldSlot, type HeldAnchor } from './heldFan';
import { seatAnchors, WARUNG_TUNING, type SeatAnchor } from './layout';

/** Avatar tuning as the scene loads it (data/config/avatars.json, clamped): the held fans hang on its seat placement. */
const AVATARS = loadAvatarConfig(avatarsJson).config;
/** The held-fan knobs in use (avatars.json `heldFan`). */
export const HELD = AVATARS.heldFan;

/**
 * A card on the table: world position, rotation Ry(yaw)·Rx(pitch)·Ry(spin)·Rz(roll) and scale.
 * `spin` fans a card inside its own plane, so a fan of cards stays parallel; `roll` turns it about its
 * long axis (π = face down). `scale` is uniform; `sx` / `sz` multiply it along the card's width and
 * length (landing squash). `opacity` 0..1 is for reduced-motion fades (a renderer without per-card
 * alpha may ignore it: the card then simply appears). `id` −1 = an anonymous card back. `owner` is the engine
 * player in whose held fan the card rests, or which it is leaving or joining (−1 for every other card): the renderer
 * shifts a held fan with its holder's hand (M4-FX-05) by `held` of the hand's offset — 1 for a card in the fan, 0..1
 * along a play or draw tween (M4-FX-06), so a card meets the fan where it is drawn; the pose itself stays on the rest anchor.
 */
export type Pose = {
  id: number; face: CardFace;
  x: number; y: number; z: number;
  yaw: number; pitch: number; spin: number; roll: number;
  scale: number; sx: number; sz: number; opacity: number; owner: number; held: number;
};

/** Gap between stacked/fanned cards along their face normal: card thickness 0.0036 (cards.ts CARD_TUNING, card 0.36 × 0.504) + 0.4 mm. */
export const STACK_GAP = 0.004;
/** Own hand tilt toward the camera (radians): nearly flat on the felt, as in the look previews (M4-E2-S01 look redo). */
export const HAND_PITCH = 0.3;

/**
 * Table layout lengths (scene units) and counts. Not motion: nothing here is a duration.
 * ponytail: layout constants live in code, not in a data file; move them next to WARUNG_TUNING (or into
 * data/) when the S04 HUD pass retunes the table, since they must match the warung mesh.
 */
export const TABLE = {
  /** Felt top above the table height, plus a hair (warung.ts). */
  feltLift: 0.025,
  /** Card width (cards.ts CARD_TUNING.width; not imported: cards.ts pulls in three.js). Only used to keep neighbouring fans apart. */
  cardWidth: 0.36,
  /** Card length (cards.ts CARD_TUNING: 0.36 × 0.504). Used to pick a card of the own fan (handSelect.ts). */
  cardLength: 0.504,
  /** Pile centres 0.6 apart, so the piles stay clear of each other up to card scale 0.40. */
  drawPile: { x: -0.3, z: -0.05, creep: 0.0004, yaw: 0.08, yawStep: 0.02, yawCycle: 3 },
  discard: { x: 0.3, z: -0.05, creep: 0.01, shown: 3, yaw: -0.3, yawSpread: 0.6, yawHash: 0.37 },
  /** ponytail: the piles show at most 12 cards; real counts go to the S04 HUD. (Opponent fans: avatars.json `heldFan.maxCards`.) */
  maxBacks: 12,
  /** Own hand centre as a share of the seat anchor's distance from the table centre: on the felt, inside the rim. */
  ownReach: 0.5,
  /** Own fan: angular step per card (capped so the whole fan spans at most `arc`), pivot radius (step × radius ≈ 0.12 between cards), lift off the felt. */
  ownFan: { maxStep: 0.075, arc: 0.9, radius: 1.6, lift: 0.09 },
} as const;

/** Height of the felt: where a flat card rests. */
export const TABLE_Y = WARUNG_TUNING.table.height + TABLE.feltLift;

/** The shared card back. */
export const BACK: CardFace = { type: 'back', color: null };

/** A reusable list of poses: `pool` keeps the objects alive between frames, `n` is how many are in use. */
export type PoseSink = { readonly pool: Pose[]; n: number };

/** Creates an empty sink. */
export const createSink = (): PoseSink => ({ pool: [], n: 0 });

/** Takes the next pose of the sink, reset to a flat, face-up, full-size, opaque anonymous back at the origin. */
export function take(s: PoseSink): Pose {
  let p = s.pool[s.n];
  if (!p) { p = { id: -1, face: BACK, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, spin: 0, roll: 0, scale: 1, sx: 1, sz: 1, opacity: 1, owner: -1, held: 1 }; s.pool[s.n] = p; }
  else { p.id = -1; p.face = BACK; p.x = 0; p.y = 0; p.z = 0; p.yaw = 0; p.pitch = 0; p.spin = 0; p.roll = 0; p.scale = 1; p.sx = 1; p.sz = 1; p.opacity = 1; p.owner = -1; p.held = 1; }
  s.n++;
  return p;
}

/** Copies every field of `from` into `to`. */
export function copyPose(to: Pose, from: Pose): Pose {
  to.id = from.id; to.face = from.face; to.x = from.x; to.y = from.y; to.z = from.z;
  to.yaw = from.yaw; to.pitch = from.pitch; to.spin = from.spin; to.roll = from.roll;
  to.scale = from.scale; to.sx = from.sx; to.sz = from.sz; to.opacity = from.opacity; to.owner = from.owner; to.held = from.held;
  return to;
}

// Faces per round: one CardFace per card id, built once per `view.cards` array (not per frame).
const faces = new WeakMap<object, (CardFace | undefined)[]>();

/** The face of card `id` (7 and 0 take their swap / rotate art when the rule is on). Cached per round. */
export function faceOf(view: OfflineView, id: CardId): CardFace {
  let list = faces.get(view.cards);
  if (!list) faces.set(view.cards, list = []);
  let f = list[id];
  if (!f) {
    const c = view.cards[id] as Card;
    const variant = view.config.sevenZeroEnabled ? (c.type === 'n7' ? 'swap' : c.type === 'n0' ? 'rotate' : undefined) : undefined;
    f = list[id] = variant ? { type: c.type, color: c.color, variant } : { type: c.type, color: c.color };
  }
  return f;
}

const anchors = new Map<number, SeatAnchor[]>();

/** Seat anchor of engine player `p` (anchors are relative to you: index 0 = you, at 6 o'clock). Cached per player count. */
export function seatOf(view: OfflineView, p: number): SeatAnchor {
  const n = view.players.length;
  let list = anchors.get(n);
  if (!list) anchors.set(n, list = seatAnchors(n));
  return list[(p - view.me + n) % n]!;
}

const held = new Map<number, HeldAnchor[]>();

/** Where engine player `p` holds their fan (heldFan.ts, on the seat's placement). Cached per player count: nothing is built per frame. */
export function heldOf(view: OfflineView, p: number): HeldAnchor {
  const n = view.players.length;
  let list = held.get(n);
  if (!list) held.set(n, list = seatAnchors(n).map((a, seat) => heldAnchor(seatPlacement(a, seat, AVATARS), HELD)));
  return list[(p - view.me + n) % n]!;
}

/** How many cards player `p` holds in this view. */
export const handCount = (view: OfflineView, p: number): number => (p === view.me ? view.hand.length : view.players[p]!.count);

/** How many of player `p`'s `n` cards the table shows (a held opponent fan is capped). */
export const shownCount = (view: OfflineView, p: number, n: number): number => (p === view.me ? n : heldShown(n, HELD));

/** x of the centre of player `p`'s hand: on the felt for you, the held fan for an opponent. */
export const handX = (view: OfflineView, p: number): number => (p === view.me ? seatOf(view, p).x * TABLE.ownReach : heldOf(view, p).x);
/** y of the centre of player `p`'s hand. */
export const handY = (view: OfflineView, p: number): number => (p === view.me ? TABLE_Y : heldOf(view, p).y);
/** z of the centre of player `p`'s hand. */
export const handZ = (view: OfflineView, p: number): number => (p === view.me ? seatOf(view, p).z * TABLE.ownReach : heldOf(view, p).z);
/** Yaw of player `p`'s hand: opponents face the table centre, the own fan faces the camera. */
export const handYaw = (view: OfflineView, p: number): number => (p === view.me ? 0 : seatOf(view, p).yaw);
/** Pitch of a closed bundle of player `p`'s cards: flat for you, standing like the held fan for an opponent. */
export const handPitch = (view: OfflineView, p: number): number => (p === view.me ? 0 : Math.PI / 2 - HELD.tilt);
/** Size of a closed bundle of player `p`'s cards: full size for you, a held card's for an opponent. */
export const handScale = (view: OfflineView, p: number): number => (p === view.me ? 1 : heldOf(view, p).scale * HELD.cardScale);

/**
 * Writes where card `k` of a hand of `n` cards rests for player `p` into `out` (position, rotation and
 * scale; `id` and `face` are the caller's). The own hand is one tilted plane fanned by in-plane spin
 * around a pivot below the hand, card k sitting k gaps up the plane normal, so no card cuts another and
 * later cards cover earlier ones; opponents hold a small face-down fan in front of the chest (heldFan.ts). `k` may be fractional (the fan
 * centre is (n − 1) / 2). `spread` scales the fan: 1 = resting, 0 = collapsed onto its centre.
 */
export function slot(view: OfflineView, p: number, k: number, n: number, out: Pose, spread = 1): Pose {
  const hx = handX(view, p), hz = handZ(view, p);
  if (p === view.me) {
    const f = TABLE.ownFan, step = Math.min(f.maxStep, f.arc / Math.max(n, 1));
    const a = (k - (n - 1) / 2) * step * spread, u = Math.sin(a) * f.radius, w = f.radius * (1 - Math.cos(a)), g = k * STACK_GAP;
    out.x = hx + u;
    out.y = TABLE_Y + f.lift - w * Math.sin(HAND_PITCH) + g * Math.cos(HAND_PITCH);
    out.z = hz + w * Math.cos(HAND_PITCH) + g * Math.sin(HAND_PITCH);
    out.yaw = 0; out.pitch = HAND_PITCH; out.spin = -a; out.roll = 0; out.scale = 1;
  } else heldSlot(heldOf(view, p), HELD, k, n, STACK_GAP, out, spread);
  return out;
}

/** Yaw of card `id` on the discard pile: a fixed scatter per card, so the pile looks hand-thrown. */
export const discardYaw = (id: number): number => TABLE.discard.yaw + ((id * TABLE.discard.yawHash) % TABLE.discard.yawSpread);

/** Writes the pose of card `id` lying `k`-th from the bottom of the shown discard cards. */
export function discardPose(id: number, k: number, out: Pose): Pose {
  out.x = TABLE.discard.x + k * TABLE.discard.creep; out.y = TABLE_Y + k * STACK_GAP; out.z = TABLE.discard.z;
  out.yaw = discardYaw(id); out.pitch = 0; out.spin = 0; out.roll = 0; out.scale = 1;
  return out;
}

/** Writes the draw pile (face-down, capped) and the top discard cards; `skipId` leaves one discard card out (it is in the air). Returns how many discard cards it wrote. */
export function writePiles(view: OfflineView, sink: PoseSink, skipId = -1): number {
  const d = TABLE.drawPile;
  for (let k = 0; k < Math.min(view.drawCount, TABLE.maxBacks); k++) {
    const p = take(sink);
    p.x = d.x + k * d.creep; p.y = TABLE_Y + k * STACK_GAP; p.z = d.z; p.yaw = d.yaw + (k % d.yawCycle) * d.yawStep; p.roll = Math.PI;
  }
  const pile = view.discardPile;
  let k = 0;
  for (let i = Math.max(0, pile.length - TABLE.discard.shown); i < pile.length; i++) {
    const id = pile[i]!;
    if (id === skipId) continue;
    const p = discardPose(id, k++, take(sink));
    p.id = id; p.face = faceOf(view, id);
  }
  return k;
}

/**
 * Writes player `p`'s hand as it rests: own cards face-up with their ids (an id of −1 = not shown yet,
 * face-down), opponents as anonymous backs in their held fan.
 * `n` lays the hand out as if it held `n` cards (default: what it holds), `skipId` leaves one own card
 * out, `spread` collapses the fan. Returns the sink index of the first pose written.
 */
export function writeHand(view: OfflineView, p: number, sink: PoseSink, n = handCount(view, p), spread = 1, skipId?: number): number {
  const first = sink.n;
  if (p === view.me) {
    for (let k = 0; k < view.hand.length; k++) {
      const id = view.hand[k]!;
      if (skipId !== undefined && id === skipId) continue; // undefined, not -1: -1 is a real (unseen) card here
      const q = slot(view, p, k, n, take(sink), spread);
      q.id = id;
      if (id < 0) q.roll = Math.PI; // a card you hold but have not been shown yet (mid-update swap): face-down in your fan
      else q.face = faceOf(view, id);
    }
  } else {
    const shown = heldShown(view.players[p]!.count, HELD);
    for (let k = 0; k < shown; k++) slot(view, p, k, n, take(sink), spread).owner = p;
  }
  return first;
}

/** Writes the whole resting table into `sink`: piles, then every hand in player order. */
export function writeResting(view: OfflineView, sink: PoseSink): void {
  writePiles(view, sink);
  for (let p = 0; p < view.players.length; p++) writeHand(view, p, sink);
}

/** The table as a snapshot alone puts it: piles, own hand face-up (fanned), opponents face-down. A fresh array. */
export function restingPoses(view: OfflineView): Pose[] {
  const sink = createSink();
  writeResting(view, sink);
  return sink.pool;
}
