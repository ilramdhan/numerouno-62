// M1-E4-S03 event-queue animator (design/assets/vfx-audio-cues.md §1 motion table, architecture §7).
// Host updates (snapshot + the events that led to it) queue up; each event becomes tween steps played in
// order; a snapshot is shown only once its own steps have finished (or on skip/overflow). Between snapshots
// the table shows the previous one plus the in-flight cards, so the UI never shows a state the host has not
// sent. Pure math, no three.js: main.ts turns poses into instance matrices.
import type { Card, CardId } from '@numerouno/rules';
import type { OfflineEvent, OfflineView } from '../offline/host';
import type { CardFace } from './cardKeys';
import { seatAnchors, WARUNG_TUNING } from './layout';

/**
 * Motion tuning, seconds unless noted (vfx-audio-cues.md §1, normal-motion column).
 * ponytail: one const, not a config file with the §1 safe-range clamps; move to data/ with the Settings
 * screen (fast mode / reduced motion, M1-E4-S05).
 */
export const MOTION = {
  /** Play to pile: arc 0.35 s back.out(1.4), arc height in scene units. */
  arc: { dur: 0.35, overshoot: 1.4, height: 0.3 },
  /** Draw to hand: lift above the pile, glide, own cards flip mid-glide; a big draw streams with a capped stagger. */
  draw: { lift: 0.22, liftHeight: 0.5, glide: 0.35, flip: 0.25, stagger: 0.05, cap: 0.6, maxInFlight: 12 },
  /** Stack grow: stamp slam scale 2.2 → 1 power3.in, then a 0.94 squash. */
  pulse: { slam: 0.18, from: 2.2, squash: 0.16, squashScale: 0.94 },
  /** Elimination beat: the seat's cards drop and slide off the table with bounce.out. */
  eliminate: { beat: 2.6, slide: 1.2 },
  /** More pending updates than this ⇒ fast-forward to the latest snapshot. */
  queue: { maxPending: 8 },
} as const;

/** One host update as the animator sees it. */
export type Update = { readonly view: OfflineView; readonly events: readonly OfflineEvent[] };

/** One tween step. `player` is an engine seat; `count` = cards shown in flight. */
export type Step =
  | { readonly kind: 'arc'; readonly dur: number; readonly player: number; readonly card: CardId }
  | { readonly kind: 'draw'; readonly dur: number; readonly player: number; readonly count: number; readonly cards?: readonly CardId[]; readonly faceUp: boolean }
  | { readonly kind: 'pulse'; readonly dur: number }
  | { readonly kind: 'eliminate'; readonly dur: number; readonly player: number };

/** A card on the table: world position, yaw/pitch/roll (roll π = face down), uniform scale. `id` −1 = anonymous back. */
/** Rotation is Ry(yaw)·Rx(pitch)·Ry(spin)·Rz(roll): `spin` fans a card inside its own plane, so a fan of cards stays parallel. */
export type Pose = { id: number; face: CardFace; x: number; y: number; z: number; yaw: number; pitch: number; spin: number; roll: number; scale: number };

/** Gap between stacked/fanned cards along their face normal: card thickness 0.003 (cards.ts CARD_TUNING) + 0.001. */
export const STACK_GAP = 0.004;

/** Maps one event to its steps. Events without motion (turn, call, reshuffle…) and unknown kinds give none. */
export function stepsFor(e: OfflineEvent, me: number): Step[] {
  switch (e.type) {
    case 'CardPlayed': return [{ kind: 'arc', dur: MOTION.arc.dur, player: e.player, card: e.card }];
    case 'CardsDrawn': {
      const d = MOTION.draw;
      if (e.count <= 0) return [];
      return [{ kind: 'draw', dur: d.lift + d.glide + Math.min(d.stagger * e.count, d.cap), player: e.player, count: Math.min(e.count, d.maxInFlight), cards: e.cards, faceUp: e.player === me }];
    }
    case 'StackGrew': return [{ kind: 'pulse', dur: MOTION.pulse.slam + MOTION.pulse.squash }];
    case 'PlayerEliminated': return [{ kind: 'eliminate', dur: MOTION.eliminate.beat, player: e.player }];
    // ponytail: swap/rotate bundles, deal and win beats are not animated yet (the snapshot just lands); add with S04 HUD polish.
    default: return [];
  }
}

const BACK: CardFace = { type: 'back', color: null };
const Y = WARUNG_TUNING.table.height + 0.025; // felt top + a hair (warung.ts)
const DRAW_PILE = { x: -0.25, z: -0.05 }, DISCARD = { x: 0.22, z: -0.05 };
/** Own hand tilt toward the camera (radians). */
export const HAND_PITCH = 0.9;
const MAX_BACKS = 12; // ponytail: piles/opponent fans show at most 12 cards; counts go to the S04 HUD

function faceOf(view: OfflineView, id: CardId): CardFace {
  const c = view.cards[id] as Card;
  const variant = view.config.sevenZeroEnabled ? (c.type === 'n7' ? 'swap' : c.type === 'n0' ? 'rotate' : undefined) : undefined;
  return variant ? { type: c.type, color: c.color, variant } : { type: c.type, color: c.color };
}

const seatOf = (view: OfflineView, p: number) => seatAnchors(view.players.length)[(p - view.me + view.players.length) % view.players.length]!;

/** Where seat `p`'s hand rests: centre and yaw (own hand fans toward the camera). */
function handAnchor(view: OfflineView, p: number) {
  const s = seatOf(view, p);
  return p === view.me ? { x: s.x * 0.62, z: s.z * 0.62, yaw: 0 } : { x: s.x * 0.8, z: s.z * 0.8, yaw: s.yaw };
}

/** The table as a snapshot alone puts it: piles, own hand face-up (fanned), opponents face-down. */
export function restingPoses(view: OfflineView): Pose[] {
  const out: Pose[] = [];
  const put = (id: number, face: CardFace, x: number, y: number, z: number, yaw: number, pitch = 0, up = true, spin = 0) =>
    out.push({ id, face, x, y, z, yaw, pitch, spin, roll: up ? 0 : Math.PI, scale: 1 });
  for (let k = 0; k < Math.min(view.drawCount, MAX_BACKS); k++) put(-1, BACK, DRAW_PILE.x + k * 0.0004, Y + k * STACK_GAP, DRAW_PILE.z, 0.08 + (k % 3) * 0.02, 0, false);
  view.discardPile.slice(-3).forEach((id, k) => put(id, faceOf(view, id), DISCARD.x + k * 0.01, Y + k * STACK_GAP, DISCARD.z, -0.3 + ((id * 0.37) % 0.6)));
  view.players.forEach((pl, p) => {
    const h = handAnchor(view, p);
    if (p === view.me) {
      // One tilted plane (pitch), fanned by in-plane spin around a pivot below the hand; card k sits k gaps
      // up the plane normal, so no card cuts another and later cards cover earlier ones.
      const n = view.hand.length, step = Math.min(0.12, 1.4 / Math.max(n, 1)), p = HAND_PITCH, R = 0.9;
      view.hand.forEach((id, k) => {
        const a = (k - (n - 1) / 2) * step, u = Math.sin(a) * R, w = R * (1 - Math.cos(a)), g = k * STACK_GAP;
        put(id, faceOf(view, id), h.x + u, Y + 0.12 - w * Math.sin(p) + g * Math.cos(p), h.z + w * Math.cos(p) + g * Math.sin(p), 0, p, true, -a);
      });
    } else {
      const n = Math.min(pl.count, MAX_BACKS);
      for (let k = 0; k < n; k++) {
        const o = k - (n - 1) / 2;
        put(-1, BACK, h.x + Math.cos(h.yaw) * o * 0.06, Y + k * STACK_GAP, h.z - Math.sin(h.yaw) * o * 0.06, h.yaw, 0, false, o * 0.1);
      }
    }
  });
  return out;
}

// Easing (vfx-audio-cues §1 names, GSAP-style).
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));
const backOut = (u: number, s: number) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
const power3In = (u: number) => u ** 3;
const smooth = (u: number) => u * u * (3 - 2 * u);
const quadOut = (u: number) => 1 - (1 - u) ** 2;
const bounceOut = (u: number) => {
  const n = 7.5625, d = 2.75;
  if (u < 1 / d) return n * u * u;
  if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75;
  if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375;
  return n * (u -= 2.625 / d) * u + 0.984375;
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Resting poses of `view` with step `s` applied at time `t` (0 ≤ t ≤ s.dur). */
function overlay(view: OfflineView, s: Step, t: number): Pose[] {
  let base = restingPoses(view);
  if (s.kind === 'arc') {
    if (s.player === view.me) base = base.filter(p => p.id !== s.card); // it is in the air, not in the hand
    const from = handAnchor(view, s.player), u = clamp01(t / s.dur), e = backOut(u, MOTION.arc.overshoot);
    base.push({ id: s.card, face: faceOf(view, s.card), x: lerp(from.x, DISCARD.x, e), y: Y + 0.02 + MOTION.arc.height * Math.sin(Math.PI * u), z: lerp(from.z, DISCARD.z, e), yaw: lerp(from.yaw, 0, e), pitch: 0, spin: 0, roll: 0, scale: 1 });
  } else if (s.kind === 'draw') {
    const d = MOTION.draw, to = handAnchor(view, s.player), gap = s.count > 1 ? (s.dur - d.lift - d.glide) / s.count : 0;
    for (let k = 0; k < s.count; k++) {
      const lt = t - k * gap, id = s.cards?.[k];
      if (lt < 0) continue;
      const lu = quadOut(clamp01(lt / d.lift)), gu = smooth(clamp01((lt - d.lift) / d.glide));
      // own cards flip 180° about the long axis, centred mid-glide (§1 Draw to hand)
      const fu = s.faceUp ? clamp01((lt - d.lift - (d.glide - d.flip) / 2) / d.flip) : 0;
      if (lt >= d.lift + d.glide) continue; // landed: the next snapshot puts it in the hand
      base.push({ id: id ?? -1, face: s.faceUp && id !== undefined ? faceOf(view, id) : BACK, x: lerp(DRAW_PILE.x, to.x, gu), y: Y + 0.04 + d.liftHeight * lu * (1 - gu), z: lerp(DRAW_PILE.z, to.z, gu), yaw: lerp(0, to.yaw, gu), pitch: 0, spin: 0, roll: Math.PI * (1 - fu), scale: 1 });
    }
  } else if (s.kind === 'pulse') {
    const p = MOTION.pulse, top = view.discardPile.at(-1);
    const sc = t < p.slam ? lerp(p.from, 1, power3In(t / p.slam)) : lerp(p.squashScale, 1, clamp01((t - p.slam) / p.squash));
    for (const q of base) if (q.id === top) q.scale = sc;
  } else {
    // eliminate: the seat's fan drops and slides outward off the table (bounce.out), then stays gone until the snapshot
    const seat = seatOf(view, s.player), h = handAnchor(view, s.player), u = bounceOut(clamp01(t / MOTION.eliminate.slide));
    for (const q of base) {
      if (q.id === -1 && Math.hypot(q.x - h.x, q.z - h.z) < 0.5 && s.player !== view.me) {
        q.x += seat.x * 0.4 * u; q.z += seat.z * 0.4 * u; q.y -= 0.6 * u;
      } else if (s.player === view.me && view.hand.includes(q.id)) {
        q.z += 0.8 * u; q.y -= 0.6 * u;
      }
    }
  }
  return base;
}

/** What to draw now: the shown snapshot (null before the first) and its card poses. */
export type Frame = { readonly view: OfflineView | null; readonly poses: readonly Pose[] };
export const poses = (f: Frame) => f.poses;

/** The animator. `tick(dt)` is the only clock (deterministic; main.ts passes its fixed step). */
export type Animator = {
  push(u: Update): void;
  tick(dt: number): void;
  /** Drops pending motion and shows the latest snapshot now. */
  skip(): void;
  frame(): Frame;
  /** No step running and nothing queued: the latest snapshot is on screen. */
  readonly idle: boolean;
};

export function createAnimator(): Animator {
  const queue: { view: OfflineView; steps: Step[] }[] = [];
  let shown: OfflineView | null = null, cur: { view: OfflineView; steps: Step[]; i: number; t: number } | null = null;
  const skip = () => { const last = queue.at(-1) ?? cur; if (last) shown = last.view; queue.length = 0; cur = null; };
  return {
    push(u) { queue.push({ view: u.view, steps: u.events.flatMap(e => stepsFor(e, u.view.me)) }); },
    skip,
    tick(dt) {
      if (queue.length > MOTION.queue.maxPending) return skip();
      let left = dt;
      for (;;) {
        if (!cur) {
          const next = queue.shift();
          if (!next) return;
          cur = { ...next, i: 0, t: 0 };
        }
        while (cur.i < cur.steps.length && cur.t + left >= cur.steps[cur.i]!.dur) { left -= cur.steps[cur.i]!.dur - cur.t; cur.t = 0; cur.i++; }
        if (cur.i < cur.steps.length) { cur.t += left; return; }
        shown = cur.view; cur = null; // its own animations are done: now the snapshot may show
      }
    },
    frame() {
      if (!shown) return { view: null, poses: [] };
      const s = cur?.steps[cur.i];
      return { view: shown, poses: s ? overlay(shown, s, cur!.t) : restingPoses(shown) };
    },
    get idle() { return !cur && queue.length === 0; },
  };
}
