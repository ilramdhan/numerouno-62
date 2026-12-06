// Event-queue animator (M1-E4-S03; motion language pass M4-E2-S01). Spec: design/assets/vfx-audio-cues.md
// §Motion Language + §3 Reduced-Motion Mode, architecture §7. Host updates (snapshot + the events that
// led to it) queue up; each event becomes one tween step played in order; a snapshot is shown only once
// its own steps have finished (or on skip/overflow). Every duration, height and scale comes from the
// resolved motion profile (motionConfig.ts ← data/config/motion.json): nothing is timed in this file.
// Pure math, no three.js: the renderer turns poses into instance matrices, and the cues a step carries
// tell it when to start an avatar clip or a camera shot on the same beat as the cards.
// Main-thread rule: @numerouno/rules as types only; no game logic here, only where things are drawn.
import type { CardId } from '@numerouno/rules';
import type { CueName } from '../audio/audioConfig';
import type { OfflineEvent, OfflineView } from '../offline/host';
import type { ReactionKind, Shot } from './cameraMath';
import { backOut, bounceOut, clamp01, elasticOut, lerp, power1In, power2In, power2InOut, power2Out, power3In, smoothstep } from './easing';
import { DEFAULT_PROFILE, type Profile, type ShotName } from './motionConfig';
import {
  discardPose, faceOf, handCount, handPitch, handScale, handX, handY, handYaw, handZ, HELD, seatOf, shownCount, slot, STACK_GAP, TABLE, TABLE_Y, take,
  createSink, writeHand, writePiles, writeResting, type Pose, type PoseSink,
} from './tablePoses';

export * from './easing';
export { HAND_PITCH, restingPoses, STACK_GAP, type Pose } from './tablePoses';

/** One host update as the animator sees it. */
export type Update = { readonly view: OfflineView; readonly events: readonly OfflineEvent[] };

/** Avatar clips a step can trigger (anims.glb clip names; the clips themselves are not re-authored here). */
export type AvatarClip = 'play_card' | 'draw_card' | 'recoil' | 'collapse' | 'shout' | 'win';

/**
 * Something the renderer starts at `at` seconds into its step, on the same beat as the card motion.
 * - `avatar`: play `clip` on `player`'s avatar. `count` = cards drawn (draw clips), else 0. `persist`
 *   cues still fire when the step is skipped (an eliminated avatar must end up collapsed).
 * - `sound`: an audio cue (vfx-audio-cues.md §1) for `player`; `total` = stack size for the pitch ladder. Independent of the motion profile: audio stays on in reduced motion (§3).
 * - `camera`: frame shot `shot` of the profile's shot table around `players` (see `resolveShot`);
 *   `reaction` set ⇒ use the director's `react` (cam_reaction), null ⇒ plain `focus`.
 */
export type Cue =
  | { readonly type: 'avatar'; readonly at: number; readonly clip: AvatarClip; readonly player: number; readonly count: number; readonly persist: boolean }
  | { readonly type: 'camera'; readonly at: number; readonly shot: ShotName; readonly players: readonly number[]; readonly reaction: ReactionKind | null }
  | { readonly type: 'sound'; readonly at: number; readonly cue: CueName; readonly player: number; readonly total: number };

type StepBase = { readonly dur: number; readonly cues: readonly Cue[] };

/**
 * One tween step. `player` is an engine seat. Kinds: `deal` (cards fly from the deck to every seat,
 * `count` cards, one every `gap` s, starting with seat `first`) · `arc` (play to pile) · `draw` (`count`
 * cards shown in flight out of `total` drawn, one every `gap` s, the last landing at `landAt`; `big` =
 * the long big-draw beat) · `pulse` (stack grew to `total`) · `swap` / `rotate` (hands travel as
 * card-back bundles) · `eliminate` · `win` · `cue` (no motion, only cues).
 */
export type Step = StepBase & (
  | { readonly kind: 'deal'; readonly first: number; readonly count: number; readonly gap: number }
  | { readonly kind: 'arc'; readonly player: number; readonly card: CardId }
  | { readonly kind: 'draw'; readonly player: number; readonly count: number; readonly total: number; readonly cards?: readonly CardId[]; readonly faceUp: boolean; readonly gap: number; readonly landAt: number; readonly big: boolean }
  | { readonly kind: 'pulse'; readonly total: number }
  | { readonly kind: 'swap'; readonly a: number; readonly b: number }
  | { readonly kind: 'rotate'; readonly direction: 1 | -1 }
  | { readonly kind: 'eliminate'; readonly player: number }
  | { readonly kind: 'win'; readonly player: number }
  | { readonly kind: 'cue' }
);

const NONE = -1;
const sound = (at: number, cue: CueName, player = 0, total = 0): Cue => ({ type: 'sound', at, cue, player, total });
const avatar = (at: number, clip: AvatarClip, player: number, count = 0, persist = false): Cue => ({ type: 'avatar', at, clip, player, count, persist });
/** A camera cue at the step start; none when the profile's camera does not move, no reaction when cam_reaction is off. */
const camera = (P: Profile, shot: ShotName, players: readonly number[], reaction: ReactionKind | null = null): Cue[] =>
  P.cameraMoves ? [{ type: 'camera', at: 0, shot, players, reaction: P.cameraReaction ? reaction : null }] : [];

/**
 * Maps one event to its steps, with every duration read from `profile`. Events without motion (turn,
 * catch, reshuffle…) and unknown kinds give none. `view` is the update's snapshot: only the deal needs
 * it (table size); without it a `RoundStarted` gives no step.
 */
export function stepsFor(e: OfflineEvent, me: number, profile: Profile = DEFAULT_PROFILE, view?: OfflineView): Step[] {
  const P = profile, r = P.reduced;
  switch (e.type) {
    case 'RoundStarted': {
      if (!view) return [];
      const size = view.config.handSize, count = size + (view.players.length - 1) * Math.min(size, HELD.maxCards);
      const gap = count > 1 ? Math.min(P.arcs ? P.deal.stagger : r.stagger, P.deal.cap / (count - 1)) : 0;
      const land = P.arcs ? P.deal.card + (P.squash ? P.deal.squashDur + P.deal.settle : 0) : r.fade;
      return [{ kind: 'deal', dur: (count - 1) * gap + land, first: e.firstPlayer, count, gap, cues: camera(P, 'deal', []) }];
    }
    case 'CardPlayed':
      return [{ kind: 'arc', dur: P.arcs ? P.play.arc + (P.squash ? P.play.squashDur : 0) : r.fade, player: e.player, card: e.card, cues: [...camera(P, 'play', [e.player]), avatar(0, 'play_card', e.player, 1), sound(0, 'cardPlayed', e.player), ...(view?.cards?.[e.card]?.type === 'wildRoulette' ? [sound(0.1, 'roulette', e.player)] : e.color ? [sound(0.12, 'colorConfirm', e.player)] : [])] }];
    case 'CardsDrawn': {
      if (e.count <= 0) return [];
      const d = P.draw, b = P.bigDraw, count = Math.min(e.count, b.maxInFlight), recoil = e.count >= b.recoilCount;
      const big = P.stream && e.count >= P.camera.reactionDraw;
      const gap = P.stream && count > 1 ? Math.min(b.stagger, b.cap / (count - 1)) : 0;
      const landAt = P.stream ? (count - 1) * gap + d.lift + d.glide : r.fade;
      const dur = P.stream ? (big ? Math.max(b.beat, landAt + b.fan) : landAt) : recoil ? r.hold : r.fade;
      const cam = e.count >= P.camera.reactionDraw ? camera(P, 'bigDraw', [e.player], 'bigDraw') : camera(P, 'draw', [e.player]);
      const clip = recoil ? avatar(landAt, 'recoil', e.player, e.count) : avatar(0, 'draw_card', e.player, e.count);
      const snd = recoil ? [sound(0, 'bigDraw', e.player)] : [];
      return [{ kind: 'draw', dur, player: e.player, count, total: e.count, cards: e.cards, faceUp: e.player === me, gap, landAt, big, cues: [...cam, ...snd, clip] }];
    }
    case 'StackGrew':
      return [{ kind: 'pulse', dur: P.squash ? P.stack.slam + P.stack.squashDur : r.fade, total: e.total, cues: [...camera(P, 'stack', []), sound(0, 'stackGrew', 0, e.total)] }];
    case 'HandsSwapped':
      return [{ kind: 'swap', dur: bundleDur(P), a: e.a, b: e.b, cues: [...camera(P, 'swap', [e.a, e.b]), sound(0, 'swap')] }];
    case 'HandsRotated':
      return [{ kind: 'rotate', dur: bundleDur(P), direction: e.direction, cues: [...camera(P, 'rotate', []), sound(0, 'swap')] }];
    case 'PlayerEliminated':
      return [{ kind: 'eliminate', dur: P.arcs ? P.eliminate.beat : r.hold, player: e.player, cues: [...camera(P, 'eliminate', [e.player], 'elimination'), avatar(0, 'collapse', e.player, 0, true), sound(0, 'eliminate', e.player)] }];
    case 'RoundEnded':
      return [{ kind: 'win', dur: P.squash ? P.win.beat : r.hold, player: e.winner, cues: [...camera(P, 'win', [e.winner], 'win'), avatar(0, 'win', e.winner), sound(0, 'win', e.winner)] }];
    case 'MercyCalled':
      return [{ kind: 'cue', dur: 0, cues: [avatar(0, 'shout', e.player), sound(0, 'mercyCall', e.player)] }];
    case 'CallCaught':
      return [{ kind: 'cue', dur: 0, cues: [sound(0, 'catch', e.offender)] }];
    case 'CoinUsed':
      return [{ kind: 'cue', dur: 0, cues: [sound(0, 'coin', e.player)] }];
    // Colour pick is a HUD beat (M1-E4-S04): its knobs are in motion.json (`colorPick`), nothing moves on the table.
    default: return [];
  }
}
const bundleDur = (P: Profile): number => (P.bundles ? P.swap.gather + P.swap.travel + P.swap.hold + P.swap.squashDur : P.reduced.crossfade);

/**
 * Turns a camera cue into the sphere the camera director frames: the shot's radius, lift and yaw rate
 * from the profile, centred on what its `target` names — the table centre, a pile, a seat (your own
 * seat = your hand; pulled toward the table centre by the shot's `inset`) or the midpoint of two seats (radius = half their distance + the shot's R as margin).
 * Writes into `out` when given (no allocation).
 */
export function resolveShot(view: OfflineView, profile: Profile, cue: Cue, out: Shot = { x: 0, y: 0, z: 0, R: 0, yawRate: 0 }): Shot {
  out.x = 0; out.z = 0; out.y = TABLE_Y; out.R = 0; out.yawRate = 0;
  if (cue.type !== 'camera') return out;
  const sh = profile.shots[cue.shot], a = cue.players[0], b = cue.players[1];
  const px = (p: number): number => (p === view.me ? handX(view, p) : seatOf(view, p).x), pz = (p: number): number => (p === view.me ? handZ(view, p) : seatOf(view, p).z);
  out.y = TABLE_Y + sh.lift; out.R = sh.R; out.yawRate = sh.yawRate;
  if (sh.target === 'pile') { out.x = TABLE.discard.x; out.z = TABLE.discard.z; }
  else if (sh.target === 'deck') { out.x = TABLE.drawPile.x; out.z = TABLE.drawPile.z; }
  else if (sh.target === 'seat' && a !== undefined) { out.x = px(a) * (1 - sh.inset); out.z = pz(a) * (1 - sh.inset); } // leans in: the piles stay in frame
  else if (sh.target === 'midpoint' && a !== undefined && b !== undefined) {
    out.x = (px(a) + px(b)) / 2; out.z = (pz(a) + pz(b)) / 2;
    out.R = Math.hypot(px(a) - px(b), pz(a) - pz(b)) / 2 + sh.R;
  }
  return out;
}

/**
 * The host-event shape the avatar layer's `onEvent` already understands for an avatar cue, so cues can
 * drive avatars.ts unchanged (a `recoil` cue carries a count at or above the layer's big-draw line).
 */
export function avatarEventFor(cue: Cue): { readonly type: string; readonly player?: number; readonly count?: number; readonly winner?: number } {
  if (cue.type !== 'avatar') return { type: 'None' };
  switch (cue.clip) {
    case 'play_card': return { type: 'CardPlayed', player: cue.player };
    case 'draw_card': case 'recoil': return { type: 'CardsDrawn', player: cue.player, count: cue.count };
    case 'collapse': return { type: 'PlayerEliminated', player: cue.player };
    case 'shout': return { type: 'MercyCalled', player: cue.player };
    case 'win': return { type: 'RoundEnded', winner: cue.player };
  }
}

/**
 * Per-frame values that are not card poses, for the renderer/HUD to read. A player of −1 or a total /
 * count of 0 means "not running".
 */
export type Fx = {
  /** Elimination beat: seat `desatPlayer` desaturates toward mist by `desat` 0..1 (see `seatDesaturation`). */
  desatPlayer: number; desat: number;
  /** Stack-grow stamp: the counter showing `stampTotal` at `stampScale` × size and `stampOpacity` alpha. */
  stampTotal: number; stampScale: number; stampOpacity: number;
  /** Reduced motion draw: show the "+N kartu" ticker (`tickerCount`) at `tickerPlayer`'s seat. */
  tickerPlayer: number; tickerCount: number;
  /** Win beat: `winner` is being celebrated; `winPop` is the pop amount (0..1, overshoots) for a spotlight or label. */
  winner: number; winPop: number;
};

/**
 * What to draw now. `view` is the shown host snapshot (null before the first): the HUD reads only this.
 * `layout` is what the table is drawn from: `view`, or between snapshots `view` plus the facts of the
 * events already played. `poses` and the frame itself are reused between calls: copy what you keep.
 */
export type Frame = { readonly view: OfflineView | null; readonly layout: OfflineView | null; readonly poses: readonly Pose[]; readonly fx: Readonly<Fx>;
  /** The kind of the step on screen now, null at rest (debug readout; the HUD may use it to hold input during a beat). */
  readonly step: Step['kind'] | null };

/** The card poses of a frame. */
export const poses = (f: Frame): readonly Pose[] => f.poses;

/**
 * The seat-desaturate hook: how far (0..1) `player`'s seat is greyed to mist. 1 once the layout says
 * the player is eliminated, the running ramp during their elimination beat, else 0.
 */
export function seatDesaturation(f: Frame, player: number): number {
  if (f.fx.desatPlayer === player) return f.fx.desat;
  return (f.layout ?? f.view)?.players[player]?.eliminated ? 1 : 0;
}

// ---- Overlay: the table at time t of one step ---------------------------------------------------------
const A = take(createSink()), B = take(createSink()); // scratch poses

/** Writes the blend of two slot poses (position, rotation and scale) into `out`. */
function mix(out: Pose, a: Pose, b: Pose, u: number): Pose {
  out.x = lerp(a.x, b.x, u); out.y = lerp(a.y, b.y, u); out.z = lerp(a.z, b.z, u);
  out.yaw = lerp(a.yaw, b.yaw, u); out.pitch = lerp(a.pitch, b.pitch, u); out.spin = lerp(a.spin, b.spin, u); out.roll = lerp(a.roll, b.roll, u); out.scale = lerp(a.scale, b.scale, u);
  return out;
}
const pileTopY = (view: OfflineView): number => TABLE_Y + Math.min(view.drawCount, TABLE.maxBacks) * STACK_GAP;
/** Gives an own-hand pose its card: a known id shows its face, −1 stays a face-down back. */
function own(view: OfflineView, q: Pose, id: number | undefined): boolean {
  if (id === undefined || id < 0) { q.roll = Math.PI; return false; }
  q.id = id; q.face = faceOf(view, id);
  return true;
}

function deal(view: OfflineView, s: Extract<Step, { kind: 'deal' }>, t: number, P: Profile, sink: PoseSink): void {
  writePiles(view, sink);
  const d = P.deal, n = view.players.length, px = TABLE.drawPile.x, pz = TABLE.drawPile.z, py = pileTopY(view);
  let i = 0, rounds = 0;
  for (let p = 0; p < n; p++) rounds = Math.max(rounds, shownCount(view, p, handCount(view, p)));
  for (let r = 0; r < rounds; r++) {
    for (let o = 0; o < n; o++) {
      const p = (s.first + o) % n, held = handCount(view, p);
      if (r >= shownCount(view, p, held)) continue;
      const lt = t - i++ * s.gap;
      if (lt < 0) return; // dealt in order: every later card is still in the deck
      const q = take(sink);
      slot(view, p, r, held, B);
      const faceUp = p === view.me && own(view, q, view.hand[r]);
      if (!P.arcs) { mix(q, B, B, 1); q.roll = faceUp ? 0 : Math.PI; q.opacity = clamp01(lt / P.reduced.fade); continue; }
      const u = clamp01(lt / d.card), e = power2Out(u);
      q.x = lerp(px, B.x, e); q.z = lerp(pz, B.z, e); q.y = lerp(py, B.y, e) + d.arcHeight * Math.sin(Math.PI * u);
      q.yaw = B.yaw * e; q.pitch = B.pitch * e; q.spin = B.spin * e; q.scale = lerp(1, B.scale, e); // an opponent's card shrinks into the held fan
      q.roll = faceUp ? Math.PI * (1 - smoothstep(u)) : Math.PI; // own cards turn face-up on the way
      const v = lt - d.card;
      if (P.squash && v >= 0) { // land: squash along the card, stretch across it, then spring back
        const c = v < d.squashDur ? power2Out(v / d.squashDur) : 1 - elasticOut((v - d.squashDur) / d.settle);
        q.sz = lerp(1, d.squash, c); q.sx = lerp(1, d.stretch, c);
      }
    }
  }
}

function arc(view: OfflineView, s: Extract<Step, { kind: 'arc' }>, t: number, P: Profile, sink: PoseSink): void {
  const k = P.play, onPile = writePiles(view, sink, s.card);
  for (let p = 0; p < view.players.length; p++) writeHand(view, p, sink, undefined, 1, p === s.player ? s.card : undefined);
  const q = take(sink);
  q.id = s.card; q.face = faceOf(view, s.card);
  discardPose(s.card, Math.min(onPile, TABLE.discard.shown - 1), B);
  if (!P.arcs) { mix(q, B, B, 1); q.opacity = clamp01(t / P.reduced.fade); return; } // teleport + fade
  // It leaves from its own slot in the fan (an opponent's: from the middle of the fan they hold, growing to table size and turning face-up).
  const held = handCount(view, s.player), i = s.player === view.me ? view.hand.indexOf(s.card) : NONE;
  slot(view, s.player, i >= 0 ? i : (shownCount(view, s.player, held) - 1) / 2, held, A);
  if (s.player !== view.me) A.roll = Math.PI;
  const u = clamp01(t / k.arc), e = backOut(u, k.overshoot), r = power2Out(u);
  mix(q, A, B, r);
  q.x = lerp(A.x, B.x, e); q.z = lerp(A.z, B.z, e); // the arrival overshoots the pile and settles back
  q.y += k.arcHeight * Math.sin(Math.PI * u);
  if (s.player !== view.me) { q.owner = s.player; q.held = 1 - r; } // it leaves the fan where the holder's hand has it now (M4-FX-06)
  if (P.squash && t > k.arc) q.scale = B.scale * lerp(k.squash, 1, power2Out((t - k.arc) / k.squashDur));
}

function draw(view: OfflineView, s: Extract<Step, { kind: 'draw' }>, t: number, P: Profile, sink: PoseSink, fx: Fx): void {
  const p = s.player, d = P.draw, n0 = handCount(view, p), nF = n0 + s.total, shown = shownCount(view, p, n0);
  writePiles(view, sink);
  for (let o = 0; o < view.players.length; o++) if (o !== p) writeHand(view, o, sink);
  if (!P.stream) { // reduced: the hand is already laid out for the new cards, which fade in face-shown
    writeHand(view, p, sink, nF);
    for (let j = 0; j < s.count && (s.faceUp || n0 + j < HELD.maxCards); j++) {
      const q = slot(view, p, n0 + j, nF, take(sink));
      if (p !== view.me) q.owner = p;
      if (s.faceUp) own(view, q, s.cards?.[j]);
      q.opacity = clamp01(t / P.reduced.fade);
    }
    if (s.total > 1) { fx.tickerPlayer = p; fx.tickerCount = s.total; }
    return;
  }
  // The cards already held make room: smoothly for a small draw; for a big one they wait for the
  // stream, then the whole hand fans open with elastic.out.
  const fan = s.big ? elasticOut((t - s.landAt) / P.bigDraw.fan) : 0;
  const room = s.big ? fan : smoothstep(t / s.landAt), spread = s.big ? lerp(P.bigDraw.bunch, 1, fan) : 1;
  for (let k = 0; k < shown; k++) {
    slot(view, p, k, n0, A); slot(view, p, k, nF, B);
    const q = mix(take(sink), A, B, room);
    if (p !== view.me) q.owner = p; // still in the holder's hand while they make room
    if (s.faceUp) own(view, q, view.hand[k]);
  }
  const px = TABLE.drawPile.x, pz = TABLE.drawPile.z, py = pileTopY(view), flipAt = d.lift + (d.glide - d.flip) / 2;
  for (let j = 0; j < s.count; j++) {
    const lt = t - j * s.gap;
    if (lt < 0) return; // still in the deck, and so is every later card
    if (!s.faceUp && n0 + j >= HELD.maxCards && lt >= d.lift + d.glide) continue; // landed past what an opponent fan shows
    slot(view, p, n0 + j, nF, B, spread);
    const q = take(sink), up = power2Out(lt / d.lift), g = smoothstep((lt - d.lift) / d.glide);
    q.x = lerp(px, B.x, g); q.z = lerp(pz, B.z, g); q.y = lerp(py + d.liftHeight * up, B.y, g) + (P.arcs ? d.arcHeight * Math.sin(Math.PI * g) : 0); // the glide bows upward: an arc, not a slide
    q.yaw = B.yaw * g; q.pitch = B.pitch * g; q.spin = B.spin * g; q.scale = lerp(1, B.scale, g); // an opponent's card arrives in the held fan at its size
    if (p !== view.me) { q.owner = p; q.held = g; } // … and meets the fan where the holder's hand has it now (M4-FX-06)
    // Own cards: a real 180° flip about the long axis, centred mid-glide. Opponents' stay face-down.
    const known = s.faceUp && own(view, q, s.cards?.[j]);
    q.roll = known ? Math.PI * (1 - (P.flip ? smoothstep((lt - flipAt) / d.flip) : 1)) : Math.PI;
  }
}

function pulse(view: OfflineView, s: Extract<Step, { kind: 'pulse' }>, t: number, P: Profile, sink: PoseSink, fx: Fx): void {
  writeResting(view, sink);
  const k = P.stack, top = view.discardPile.at(NONE);
  let card = 1;
  fx.stampTotal = s.total;
  if (!P.squash) { fx.stampScale = 1; fx.stampOpacity = clamp01(t / P.reduced.fade); } // counter crossfade, no scale
  else if (t < k.slam) { // hard slam: slow, then all at once
    const u = t / k.slam;
    fx.stampScale = lerp(k.stampFrom, 1, power3In(u)); fx.stampOpacity = power1In(u); card = lerp(k.cardFrom, 1, power3In(u));
  } else { card = fx.stampScale = lerp(k.squash, 1, power2Out((t - k.slam) / k.squashDur)); fx.stampOpacity = 1; }
  for (let i = 0; i < sink.n; i++) if (sink.pool[i]!.id === top) sink.pool[i]!.scale = card;
}

/** Where player `p`'s hand goes in a swap / rotate step, or −1 when it stays. */
function destination(view: OfflineView, s: Extract<Step, { kind: 'swap' | 'rotate' }>, p: number): number {
  if (s.kind === 'swap') return p === s.a ? s.b : p === s.b ? s.a : NONE;
  const n = view.players.length;
  if (view.players[p]!.eliminated) return NONE;
  for (let q = (p + s.direction + n) % n; q !== p; q = (q + s.direction + n) % n) if (!view.players[q]!.eliminated) return q;
  return NONE;
}

/** A face-down stack of `cards` backs at (x, y, z). */
function stack(sink: PoseSink, cards: number, x: number, y: number, z: number, yaw: number, pitch: number, scale: number, opacity: number): void {
  for (let j = 0; j < cards; j++) {
    const q = take(sink);
    q.x = x; q.y = y + j * STACK_GAP * scale; q.z = z; q.yaw = yaw; q.pitch = pitch; q.roll = Math.PI; q.scale = scale; q.opacity = opacity;
  }
}

function bundles(view: OfflineView, s: Extract<Step, { kind: 'swap' | 'rotate' }>, t: number, P: Profile, sink: PoseSink): void {
  const k = P.swap;
  writePiles(view, sink);
  for (let p = 0; p < view.players.length; p++) if (destination(view, s, p) === NONE || handCount(view, p) === 0) writeHand(view, p, sink);
  for (let p = 0; p < view.players.length; p++) {
    const to = destination(view, s, p), held = handCount(view, p);
    if (to === NONE || held === 0) continue;
    const cards = Math.min(held, k.bundleCards), fx = handX(view, p), fy = handY(view, p), fz = handZ(view, p), tx = handX(view, to), ty = handY(view, to), tz = handZ(view, to);
    if (!P.bundles) { // reduced: the bundle crossfades from one seat to the other
      const u = clamp01(t / P.reduced.crossfade);
      stack(sink, cards, fx, fy, fz, handYaw(view, p), handPitch(view, p), handScale(view, p), 1 - u);
      stack(sink, cards, tx, ty, tz, handYaw(view, to), handPitch(view, to), handScale(view, to), u);
      continue;
    }
    if (t < k.gather) { // the fan closes and lifts off the felt
      const u = t / k.gather, first = writeHand(view, p, sink, undefined, 1 - power2In(u));
      for (let i = first; i < sink.n; i++) sink.pool[i]!.y += k.hover * power2Out(u);
      continue;
    }
    // Crossing arcs: each bundle bows to its own right, so two opposite bundles pass side by side.
    const tt = t - k.gather, u = power2InOut(tt / k.travel), bow = Math.sin(Math.PI * u) * k.bow, len = Math.hypot(tx - fx, tz - fz) || 1;
    const land = tt - k.travel - k.hold, half = k.squashDur / 2;
    // From hand to hand: a held fan's bundle leaves and lands at chest height, standing; yours on the felt, flat.
    const base = lerp(fy, ty, u);
    let y = base + k.hover + k.arcHeight * Math.sin(Math.PI * u), scale = lerp(handScale(view, p), handScale(view, to), u);
    if (land >= half) { y = ty; if (P.squash) scale *= lerp(k.squash, 1, power2Out((land - half) / half)); }
    else if (land > 0) y = ty + k.hover * (1 - power2In(land / half));
    stack(sink, cards, lerp(fx, tx, u) + ((tz - fz) / len) * bow, y, lerp(fz, tz, u) - ((tx - fx) / len) * bow, lerp(handYaw(view, p), handYaw(view, to), u), lerp(handPitch(view, p), handPitch(view, to), u), scale, 1);
  }
}

function eliminate(view: OfflineView, s: Extract<Step, { kind: 'eliminate' }>, t: number, P: Profile, sink: PoseSink, fx: Fx): void {
  const e = P.eliminate, p = s.player;
  writePiles(view, sink);
  for (let o = 0; o < view.players.length; o++) if (o !== p) writeHand(view, o, sink);
  fx.desatPlayer = p;
  if (!P.arcs) { // reduced: instant dim (+ the HUD's "TERELIMINASI" label), the cards just fade
    fx.desat = 1;
    const fade = 1 - clamp01(t / P.reduced.fade);
    if (fade > 0) for (let i = writeHand(view, p, sink); i < sink.n; i++) sink.pool[i]!.opacity = fade;
    return;
  }
  fx.desat = smoothstep(t / e.desaturate);
  if (t >= e.slide) return; // off the table
  // Your fan drops and slides off the table away from the centre with bounce.out, shrinking out fast.
  const u = t / e.slide, b = bounceOut(u), seat = seatOf(view, p), len = Math.hypot(seat.x, seat.z) || 1;
  const first = writeHand(view, p, sink), mid = (sink.n - first - 1) / 2;
  for (let i = first; i < sink.n; i++) {
    const q = sink.pool[i]!;
    if (p === view.me) { q.x += (seat.x / len) * e.slideOut * b; q.z += (seat.z / len) * e.slideOut * b; q.y -= e.drop * power2In(u); }
    else { q.x -= (seat.x / len) * e.heldSpill * b; q.z -= (seat.z / len) * e.heldSpill * b; q.y = lerp(q.y, Math.max(TABLE_Y, q.y - e.drop), power2In(u)); } // a held fan spills onto the felt: sliding out would take it through its holder (M4-FX-06)
    q.spin += (i - first - mid) * e.scatter * b; q.scale *= 1 - power3In(u);
  }
}

function win(view: OfflineView, s: Extract<Step, { kind: 'win' }>, t: number, P: Profile, sink: PoseSink, fx: Fx): void {
  const w = P.win;
  fx.winner = s.player;
  if (!P.squash) { fx.winPop = 1; writeResting(view, sink); return; } // reduced: static spotlight + label
  // Pop in with back.out, hold, let go quickly before the snapshot lands.
  const pop = backOut(t / w.pop, w.overshoot) * (1 - power2In((t - (s.dur - w.pop)) / w.pop));
  fx.winPop = pop;
  writePiles(view, sink);
  let first = 0, end = 0;
  for (let p = 0; p < view.players.length; p++) { const i = writeHand(view, p, sink); if (p === s.player) { first = i; end = sink.n; } }
  const top = view.discardPile.at(NONE);
  for (let i = 0; i < sink.n; i++) {
    const q = sink.pool[i]!;
    // The winner's hand pops; a winner who emptied their hand pops the winning card on the pile instead.
    if (first < end ? i >= first && i < end : q.id === top) { q.scale *= lerp(1, w.popScale, pop); q.y += w.popLift * pop; }
  }
}

function compose(view: OfflineView, s: Step, t: number, P: Profile, sink: PoseSink, fx: Fx): void {
  switch (s.kind) {
    case 'deal': return deal(view, s, t, P, sink);
    case 'arc': return arc(view, s, t, P, sink);
    case 'draw': return draw(view, s, t, P, sink, fx);
    case 'pulse': return pulse(view, s, t, P, sink, fx);
    case 'swap': case 'rotate': return bundles(view, s, t, P, sink);
    case 'eliminate': return eliminate(view, s, t, P, sink, fx);
    case 'win': return win(view, s, t, P, sink, fx);
    case 'cue': return writeResting(view, sink);
  }
}

// ---- Layout between snapshots ---------------------------------------------------------------------------
// One update can carry several turns. So that a card that has landed stays landed while the next event
// plays, the table between two snapshots is drawn from a working copy of the shown snapshot with the
// facts of the already-played events applied (card counts, piles, who is out). It is bookkeeping for
// drawing only: no rule is evaluated, the HUD never reads it, and the next snapshot replaces it whole.
// ponytail: counts after a swap/rotate ignore the hand cap, and a discard-all's extra cards are put
// under the top in event order; both are corrected when the snapshot lands. If the host ever sends one
// snapshot per applied action, delete this block and draw from the snapshots.
type Draft = { me: number; hand: number[]; discardPile: number[]; drawCount: number; players: { count: number; eliminated: boolean; called: boolean }[] };

const draftOf = (v: OfflineView): OfflineView => ({ ...v, hand: [...v.hand], discardPile: [...v.discardPile], players: v.players.map(p => ({ ...p })) });

/** Does event `e` change the local player's hand? */
function touchesMe(e: OfflineEvent, me: number): boolean {
  switch (e.type) {
    case 'RoundStarted': case 'HandsRotated': return true;
    case 'CardPlayed': case 'CardsDiscarded': case 'CardsDrawn': case 'PlayerEliminated': return e.player === me;
    case 'HandsSwapped': return e.a === me || e.b === me;
    default: return false;
  }
}

/**
 * Applies the fact of one played event to the working layout. `final` is the update's snapshot and
 * `settled` says no later event of the update touches your hand: then a hand you were just given
 * (deal, swap, rotate) is the snapshot's hand; otherwise it is `n` cards you have not been shown yet.
 */
function applyFact(layout: OfflineView, e: OfflineEvent, final: OfflineView, settled: boolean): void {
  const d = layout as unknown as Draft, me = d.me;
  const count = (p: number): number => (p === me ? d.hand.length : d.players[p]!.count);
  const told = 'hand' in e ? e.hand : undefined; // the host names your new hand on a deal / swap / rotate
  const give = (p: number, n: number): void => {
    d.players[p]!.count = n;
    if (p === me) d.hand = settled ? [...final.hand] : told ? [...told] : Array.from({ length: n }, () => NONE);
  };
  const drop = (p: number, id: number): void => {
    if (p !== me) { d.players[p]!.count = Math.max(0, d.players[p]!.count - 1); return; }
    const i = d.hand.indexOf(id);
    if (i >= 0) d.hand.splice(i, 1); else d.hand.pop();
  };
  switch (e.type) {
    case 'RoundStarted': {
      const size = layout.config.handSize, n = d.players.length;
      for (let p = 0; p < n; p++) { d.players[p]!.eliminated = false; d.players[p]!.called = false; give(p, size); }
      d.discardPile = [e.top]; d.drawCount = Math.max(0, layout.cards.length - n * size - 1);
      break;
    }
    case 'CardPlayed': drop(e.player, e.card); d.discardPile.push(e.card); break;
    case 'CardsDiscarded':
      for (const id of e.cards) drop(e.player, id);
      d.discardPile.splice(Math.max(0, d.discardPile.length - 1), 0, ...e.cards);
      break;
    case 'CardsDrawn':
      if (e.player !== me) d.players[e.player]!.count += e.count;
      else for (const id of e.cards ?? []) if (!d.hand.includes(id)) d.hand.push(id);
      d.drawCount = Math.max(0, d.drawCount - e.count);
      break;
    case 'HandsSwapped': { const a = count(e.a), b = count(e.b); give(e.a, b); give(e.b, a); break; }
    case 'HandsRotated': {
      const alive = d.players.flatMap((p, i) => (p.eliminated ? [] : [i])), held = alive.map(count);
      alive.forEach((p, k) => give(p, held[(k - e.direction + alive.length) % alive.length]!));
      break;
    }
    case 'PlayerEliminated': d.players[e.player]!.eliminated = true; d.players[e.player]!.count = 0; if (e.player === me) d.hand = []; break;
    case 'DeckReshuffled': d.drawCount = e.count; d.discardPile = d.discardPile.slice(NONE); break;
    default: break;
  }
}

// ---- The queue ----------------------------------------------------------------------------------------------
/** Called when a step reaches one of its cues. `shot` is the resolved sphere for a camera cue (a reused object: read it now), null for an avatar cue. */
export type CueHandler = (cue: Cue, shot: Shot | null) => void;

/** The animator. `tick(dt)` is the only clock (deterministic; the caller passes its fixed step). */
export type Animator = {
  /** Queues one host update. Its steps are built now, from the current profile. */
  push(u: Update): void;
  /** Advances the queue by `dt` seconds, firing the cues it passes. */
  tick(dt: number): void;
  /** Drops pending motion and shows the latest snapshot now. Only `persist` cues of the dropped steps fire. */
  skip(): void;
  /** What to draw now (a reused object). */
  frame(): Frame;
  /** Switches the motion profile for updates pushed from now on (settings toggle). */
  setProfile(profile: Profile): void;
  /** No step running and nothing queued: the latest snapshot is on screen. */
  readonly idle: boolean;
};

type Beat = { readonly e: OfflineEvent; readonly step: Step | null };
type Item = { readonly view: OfflineView; readonly beats: Beat[]; readonly P: Profile };

/**
 * Creates the animator.
 * @param profile the resolved motion profile (default: the built-in normal profile)
 * @param onCue receives avatar and camera cues on their beat
 */
export function createAnimator(profile: Profile = DEFAULT_PROFILE, onCue?: CueHandler): Animator {
  const queue: Item[] = [], sink = createSink(), out: Pose[] = [];
  const fx: Fx = { desatPlayer: NONE, desat: 0, stampTotal: 0, stampScale: 1, stampOpacity: 0, tickerPlayer: NONE, tickerCount: 0, winner: NONE, winPop: 0 };
  const shown: { view: OfflineView | null; layout: OfflineView | null; poses: Pose[]; fx: Fx; step: Step['kind'] | null } = { view: null, layout: null, poses: out, fx, step: null };
  const shot: Shot = { x: 0, y: 0, z: 0, R: 0, yawRate: 0 };
  let P = profile, cur: { item: Item; i: number; t: number; cue: number; begun: boolean } | null = null;
  /** The table between snapshots: the shown snapshot plus the facts of this update's played events. */
  let layout: OfflineView | null = null;

  const fact = (item: Item, i: number): void => {
    const e = item.beats[i]!.e, me = item.view.me;
    if (e.type === 'RoundStarted' && !layout) layout = draftOf(item.view); // first round: nothing shown yet
    if (!layout) return;
    let settled = true;
    for (let j = i + 1; j < item.beats.length && settled; j++) settled = !touchesMe(item.beats[j]!.e, me);
    applyFact(layout, e, item.view, settled);
  };
  const fire = (c: Cue, P: Profile): void => {
    if (!onCue) return;
    if (c.type === 'avatar' || c.type === 'sound') onCue(c, null);
    else if (layout) onCue(c, resolveShot(layout, P, c, shot));
  };
  const persist = (item: Item, from: number, cue: number): void => {
    for (let i = from; i < item.beats.length; i++) {
      const cues = item.beats[i]!.step?.cues ?? [];
      for (let c = i === from ? cue : 0; c < cues.length; c++) if (cues[c]!.type === 'avatar' && (cues[c] as Extract<Cue, { type: 'avatar' }>).persist) onCue?.(cues[c]!, null);
    }
  };
  const skip = (): void => {
    if (cur) persist(cur.item, cur.i, cur.cue);
    for (const item of queue) persist(item, 0, 0);
    const last = queue.at(NONE) ?? cur?.item;
    if (last) shown.view = last.view;
    queue.length = 0; cur = null; layout = null;
  };

  return {
    push(u) {
      const beats: Beat[] = [];
      for (const e of u.events) {
        const steps = stepsFor(e, u.view.me, P, u.view);
        if (!steps.length) beats.push({ e, step: null });
        for (const step of steps) beats.push({ e, step });
      }
      queue.push({ view: u.view, beats, P });
    },
    skip,
    setProfile(next) { P = next; },
    tick(dt) {
      if (queue.length > P.queue.maxPending) return skip();
      let left = dt;
      for (;;) {
        if (!cur) {
          const next = queue.shift();
          if (!next) return;
          cur = { item: next, i: 0, t: 0, cue: 0, begun: false };
          layout = shown.view ? draftOf(shown.view) : null;
        }
        const { item } = cur;
        while (cur.i < item.beats.length) {
          const b = item.beats[cur.i]!, s = b.step, dur = s ? s.dur : 0, early = b.e.type === 'RoundStarted';
          // A deal needs the new round's table under it, so its fact lands first; every other fact lands when its tween does.
          if (!cur.begun) { cur.begun = true; if (early) fact(item, cur.i); }
          const done = cur.t + left >= dur, now = done ? dur : cur.t + left;
          if (s) while (cur.cue < s.cues.length && s.cues[cur.cue]!.at <= now) fire(s.cues[cur.cue++]!, item.P);
          if (!done) { cur.t = now; return; }
          if (!early) fact(item, cur.i);
          left -= dur - cur.t; cur.t = 0; cur.i++; cur.cue = 0; cur.begun = false;
        }
        shown.view = item.view; cur = null; layout = null; // its own animations are done: now the snapshot may show
      }
    },
    frame() {
      const base = cur ? layout : shown.view, s = cur?.item.beats[cur.i]?.step;
      fx.desatPlayer = NONE; fx.desat = 0; fx.stampTotal = 0; fx.stampScale = 1; fx.stampOpacity = 0; fx.tickerPlayer = NONE; fx.tickerCount = 0; fx.winner = NONE; fx.winPop = 0;
      sink.n = 0;
      shown.layout = base; shown.step = s?.kind ?? null;
      if (base) { if (s && cur) compose(base, s, cur.t, cur.item.P, sink, fx); else writeResting(base, sink); }
      out.length = sink.n;
      for (let i = 0; i < sink.n; i++) out[i] = sink.pool[i]!;
      return shown;
    },
    get idle() { return !cur && queue.length === 0; },
  };
}
