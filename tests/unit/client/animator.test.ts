// M1-E4-S03 event-queue animator + M4-E2-S01 motion language pass: GDD events → tween steps read from the
// motion profile; the shown snapshot only ever comes from the host (vfx-audio-cues.md §Motion Language).
import { describe, expect, it } from 'vitest';
import { validateConfig } from '@numerouno/rules';
import { createHost, type FromWorker, type OfflineEvent, type OfflineView, type Seat } from '../../../src/client/offline/host';
import {
  avatarEventFor, createAnimator, HAND_PITCH, poses, resolveShot, restingPoses, seatDesaturation, STACK_GAP, stepsFor,
  type Animator, type Cue, type Pose, type Step, type Update,
} from '../../../src/client/scene/animator';
import type { Shot } from '../../../src/client/scene/cameraMath';
import { DEFAULT_PROFILE, loadMotion, profile, type Profile } from '../../../src/client/scene/motionConfig';
import { handX, handZ, HELD, TABLE } from '../../../src/client/scene/tablePoses';
import noMercy from '../../../data/config/modes/noMercy.json';
import shipped from '../../../data/config/motion.json';

const SEATS: Seat[] = ['human', 'santai', 'lihai', 'kejam'];
const asUpdate = (m: FromWorker): Update => { if (m.type !== 'update') throw new Error(m.message); return m; };
const motion = loadMotion(shipped).motion;
const NORMAL = profile(motion, 'normal'), FAST = profile(motion, 'fast'), REDUCED = profile(motion, 'reduced');
const ME = 0, DT = 1 / 240, EPS = 1e-9;

/** A real offline round (bots open, first = 1), so updates carry real events. */
function realUpdates(count: number, seed = 7): Update[] {
  const host = createHost({ config: validateConfig({ ...noMercy, players: 4 }), seats: SEATS, seed, first: 1 });
  const out = [asUpdate(host.start())];
  while (out.length < count && out.at(-1)!.view.phase === 'playing') out.push(asUpdate(host.intent(out.at(-1)!.view.legal[0])));
  return out;
}
const total = (u: Update, p: Profile = NORMAL) => u.events.flatMap(e => stepsFor(e, u.view.me, p, u.view)).reduce((s, x) => s + x.dur, 0);
const VIEW: OfflineView = realUpdates(1)[0]!.view;
/** A card id that is neither in the hand nor on the discard pile: something the draw pile could hold. */
const FRESH = VIEW.cards.map(c => c.id).find(id => !VIEW.hand.includes(id) && !VIEW.discardPile.includes(id))!;

const one = <K extends Step['kind']>(e: OfflineEvent, kind: K, p: Profile = NORMAL, view: OfflineView = VIEW): Extract<Step, { kind: K }> => {
  const steps = stepsFor(e, ME, p, view);
  expect(steps.map(s => s.kind)).toEqual([kind]);
  return steps[0] as Extract<Step, { kind: K }>;
};
const snap = (a: Animator): Pose[] => poses(a.frame()).map(p => ({ ...p }));
/** An animator resting on `view`, with every cue it fires recorded against the clock. */
function seated(p: Profile = NORMAL, view: OfflineView = VIEW) {
  const fired: { at: number; cue: Cue; shot: Shot | null }[] = [];
  let clock = 0;
  const a = createAnimator(p, (cue, shot) => fired.push({ at: clock, cue, shot: shot && { ...shot } }));
  a.push({ view, events: [] }); a.skip();
  return { a, fired, tick: (dt: number) => { clock += dt; a.tick(dt); }, play: (events: OfflineEvent[]) => a.push({ view, events }) };
}
/** Samples the running step every DT until the animator is idle; returns per-sample time, poses and fx. */
function film(s: ReturnType<typeof seated>, limit = 6) {
  const out: { t: number; poses: Pose[]; fx: ReturnType<Animator['frame']>['fx'] }[] = [];
  s.tick(0);
  for (let t = 0; t < limit && !s.a.idle; t += DT) { out.push({ t, poses: snap(s.a), fx: { ...s.a.frame().fx } }); s.tick(DT); }
  return out;
}
const avatarCues = (s: Step) => s.cues.filter(c => c.type === 'avatar');
const cameraCues = (s: Step) => s.cues.filter(c => c.type === 'camera');

describe('stepsFor: GDD events → tween steps (vfx-audio-cues §Motion Language)', () => {
  it('maps play, draw, stack, elimination, deal, swap, rotate, win and the MERCY shout', () => {
    one({ type: 'CardPlayed', player: 2, card: 5 }, 'arc');
    const mine = one({ type: 'CardsDrawn', player: ME, count: 2, cards: [1, 2] }, 'draw');
    const theirs = one({ type: 'CardsDrawn', player: 3, count: 2 }, 'draw');
    expect([mine.faceUp, theirs.faceUp]).toEqual([true, false]);
    one({ type: 'StackGrew', total: 4 }, 'pulse');
    one({ type: 'PlayerEliminated', player: 1 }, 'eliminate');
    one({ type: 'RoundStarted', firstPlayer: 1, top: 3 }, 'deal');
    expect([one({ type: 'HandsSwapped', a: 0, b: 2 }, 'swap').a, one({ type: 'HandsSwapped', a: 0, b: 2 }, 'swap').b]).toEqual([0, 2]);
    expect(one({ type: 'HandsRotated', direction: -1 }, 'rotate').direction).toBe(-1);
    expect(one({ type: 'RoundEnded', winner: 2 }, 'win').player).toBe(2);
    expect(one({ type: 'MercyCalled', player: 1 }, 'cue').dur).toBe(0);
  });
  it('quiet and unknown events have no step', () => {
    expect(stepsFor({ type: 'TurnChanged', player: 1 }, ME, NORMAL, VIEW)).toEqual([]);
    expect(stepsFor({ type: 'Bogus' } as unknown as OfflineEvent, ME, NORMAL, VIEW)).toEqual([]);
    expect(stepsFor({ type: 'CardsDrawn', player: 1, count: 0 }, ME, NORMAL, VIEW)).toEqual([]);
  });
  it('falls back to the default profile, and skips the deal when it has no table to deal to', () => {
    expect(stepsFor({ type: 'CardPlayed', player: 2, card: 5 }, ME)[0]!.dur).toBeCloseTo(DEFAULT_PROFILE.play.arc + DEFAULT_PROFILE.play.squashDur, 12);
    expect(stepsFor({ type: 'RoundStarted', firstPlayer: 1, top: 3 }, ME)).toEqual([]);
  });

  for (const p of [NORMAL, FAST]) {
    it(`every step duration equals the ${p.name} profile value`, () => {
      const size = VIEW.config.handSize, dealt = size + (VIEW.players.length - 1) * Math.min(size, HELD.maxCards);
      const deal = one({ type: 'RoundStarted', firstPlayer: 1, top: 3 }, 'deal', p);
      expect(deal.count).toBe(dealt);
      expect(deal.gap).toBeCloseTo(Math.min(p.deal.stagger, p.deal.cap / (dealt - 1)), 12);
      expect(deal.dur).toBeCloseTo((dealt - 1) * deal.gap + p.deal.card + p.deal.squashDur + p.deal.settle, 12);
      expect(one({ type: 'CardPlayed', player: 2, card: 5 }, 'arc', p).dur).toBeCloseTo(p.play.arc + p.play.squashDur, 12);
      expect(one({ type: 'CardsDrawn', player: 1, count: 1 }, 'draw', p).dur).toBeCloseTo(p.draw.lift + p.draw.glide, 12);
      expect(one({ type: 'CardsDrawn', player: 1, count: 3 }, 'draw', p).dur).toBeCloseTo(p.draw.lift + p.draw.glide + 2 * p.bigDraw.stagger, 12);
      expect(one({ type: 'CardsDrawn', player: 1, count: 10 }, 'draw', p).dur).toBe(p.bigDraw.beat);
      expect(one({ type: 'StackGrew', total: 4 }, 'pulse', p).dur).toBeCloseTo(p.stack.slam + p.stack.squashDur, 12);
      const bundles = p.swap.gather + p.swap.travel + p.swap.hold + p.swap.squashDur;
      expect(one({ type: 'HandsSwapped', a: 0, b: 2 }, 'swap', p).dur).toBeCloseTo(bundles, 12);
      expect(one({ type: 'HandsRotated', direction: 1 }, 'rotate', p).dur).toBeCloseTo(bundles, 12);
      expect(one({ type: 'PlayerEliminated', player: 1 }, 'eliminate', p).dur).toBe(p.eliminate.beat);
      expect(one({ type: 'RoundEnded', winner: 2 }, 'win', p).dur).toBe(p.win.beat);
    });
  }
  it('fast mode is quicker than normal on every beat', () => {
    const events: OfflineEvent[] = [{ type: 'CardPlayed', player: 2, card: 5 }, { type: 'CardsDrawn', player: 1, count: 12 }, { type: 'HandsSwapped', a: 0, b: 2 }, { type: 'PlayerEliminated', player: 1 }, { type: 'RoundEnded', winner: 2 }, { type: 'RoundStarted', firstPlayer: 1, top: 3 }];
    for (const e of events) expect(stepsFor(e, ME, FAST, VIEW)[0]!.dur).toBeLessThan(stepsFor(e, ME, NORMAL, VIEW)[0]!.dur);
  });

  it('a big draw streams with a capped stagger: ≤ maxInFlight cards, landing within lift + glide + cap', () => {
    const d = NORMAL.bigDraw, s = one({ type: 'CardsDrawn', player: 1, count: 25 }, 'draw');
    expect([s.count, s.total, s.big]).toEqual([d.maxInFlight, 25, true]);
    expect(s.gap).toBeCloseTo(Math.min(d.stagger, d.cap / (d.maxInFlight - 1)), 12);
    expect(s.landAt).toBeCloseTo((d.maxInFlight - 1) * s.gap + NORMAL.draw.lift + NORMAL.draw.glide, 12);
    expect(s.landAt).toBeLessThanOrEqual(NORMAL.draw.lift + NORMAL.draw.glide + d.cap + EPS);
    expect(one({ type: 'CardsDrawn', player: 1, count: NORMAL.camera.reactionDraw - 1 }, 'draw').big).toBe(false);
  });
});

describe('step cues: avatar clips and camera shots ride the card beat', () => {
  it('play_card fires at the arc start', () => {
    const s = one({ type: 'CardPlayed', player: 2, card: 5 }, 'arc');
    expect(avatarCues(s)).toEqual([{ type: 'avatar', at: 0, clip: 'play_card', player: 2, count: 1, persist: false }]);
  });
  it('recoil fires when the big-draw stream lands; a small draw gets draw_card at its start', () => {
    const big = one({ type: 'CardsDrawn', player: 3, count: 12 }, 'draw');
    expect(avatarCues(big)).toEqual([{ type: 'avatar', at: big.landAt, clip: 'recoil', player: 3, count: 12, persist: false }]);
    expect(big.landAt).toBeGreaterThan(0);
    const small = one({ type: 'CardsDrawn', player: 3, count: 1 }, 'draw');
    expect(avatarCues(small)).toEqual([{ type: 'avatar', at: 0, clip: 'draw_card', player: 3, count: 1, persist: false }]);
    const atLine = one({ type: 'CardsDrawn', player: 3, count: NORMAL.bigDraw.recoilCount }, 'draw');
    expect(avatarCues(atLine)[0]).toMatchObject({ clip: 'recoil', at: atLine.landAt });
  });
  it('collapse fires at the elimination beat start and survives a skip; win fires at the win beat start', () => {
    expect(avatarCues(one({ type: 'PlayerEliminated', player: 1 }, 'eliminate'))).toEqual([{ type: 'avatar', at: 0, clip: 'collapse', player: 1, count: 0, persist: true }]);
    expect(avatarCues(one({ type: 'RoundEnded', winner: 2 }, 'win'))).toEqual([{ type: 'avatar', at: 0, clip: 'win', player: 2, count: 0, persist: false }]);
    expect(avatarCues(one({ type: 'MercyCalled', player: 1 }, 'cue'))).toEqual([{ type: 'avatar', at: 0, clip: 'shout', player: 1, count: 0, persist: false }]);
  });
  it('cues are sorted by time and never later than their step', () => {
    for (const e of [{ type: 'CardsDrawn', player: 3, count: 25 }, { type: 'CardPlayed', player: 2, card: 5 }, { type: 'PlayerEliminated', player: 1 }] as OfflineEvent[]) {
      for (const p of [NORMAL, FAST, REDUCED]) {
        const s = stepsFor(e, ME, p, VIEW)[0]!, times = s.cues.map(c => c.at);
        expect(times).toEqual([...times].sort((x, y) => x - y));
        expect(Math.max(...times)).toBeLessThanOrEqual(s.dur);
      }
    }
  });
  it('camera: plain focus for small beats, cam_reaction for elimination, win and a draw of +10 and up', () => {
    const cam = (e: OfflineEvent) => cameraCues(stepsFor(e, ME, NORMAL, VIEW)[0]!).map(c => c.type === 'camera' ? [c.at, c.shot, c.reaction, c.players] : []);
    expect(cam({ type: 'CardPlayed', player: 2, card: 5 })).toEqual([[0, 'play', null, [2]]]);
    expect(cam({ type: 'CardsDrawn', player: 3, count: 9 })).toEqual([[0, 'draw', null, [3]]]);
    expect(cam({ type: 'CardsDrawn', player: 3, count: 10 })).toEqual([[0, 'bigDraw', 'bigDraw', [3]]]);
    expect(cam({ type: 'StackGrew', total: 4 })).toEqual([[0, 'stack', null, []]]);
    expect(cam({ type: 'HandsSwapped', a: 0, b: 2 })).toEqual([[0, 'swap', null, [0, 2]]]);
    expect(cam({ type: 'HandsRotated', direction: 1 })).toEqual([[0, 'rotate', null, []]]);
    expect(cam({ type: 'PlayerEliminated', player: 1 })).toEqual([[0, 'eliminate', 'elimination', [1]]]);
    expect(cam({ type: 'RoundEnded', winner: 2 })).toEqual([[0, 'win', 'win', [2]]]);
    expect(cam({ type: 'RoundStarted', firstPlayer: 1, top: 3 })).toEqual([[0, 'deal', null, []]]);
  });
  it('resolveShot turns a camera cue into a sphere over the right spot', () => {
    const cue = (e: OfflineEvent) => cameraCues(stepsFor(e, ME, NORMAL, VIEW)[0]!)[0]!;
    const pile = resolveShot(VIEW, NORMAL, cue({ type: 'CardPlayed', player: 2, card: 5 }));
    const top = restingPoses(VIEW).find(p => p.id === VIEW.discardPile.at(-1))!;
    expect([pile.R, pile.yawRate]).toEqual([NORMAL.shots.play.R, 0]);
    expect(Math.hypot(pile.x - top.x, pile.z - top.z)).toBeLessThan(0.05);
    const seat = resolveShot(VIEW, NORMAL, cue({ type: 'PlayerEliminated', player: 2 })); // seat 2 of 4 sits at 12 o'clock
    expect(seat.x).toBeCloseTo(0, 9);
    expect(seat.z).toBeLessThan(-1);
    expect([seat.R, seat.yawRate]).toEqual([NORMAL.shots.eliminate.R, NORMAL.shots.eliminate.yawRate]);
    const a = resolveShot(VIEW, NORMAL, cue({ type: 'PlayerEliminated', player: 1 })), b = resolveShot(VIEW, NORMAL, cue({ type: 'PlayerEliminated', player: 3 }));
    const mid = resolveShot(VIEW, NORMAL, cue({ type: 'HandsSwapped', a: 1, b: 3 }));
    const k = 1 - NORMAL.shots.eliminate.inset; // seat shots lean in; the midpoint uses the seats themselves
    expect(mid.x).toBeCloseTo((a.x + b.x) / 2 / k, 9);
    expect(mid.z).toBeCloseTo((a.z + b.z) / 2 / k, 9);
    expect(mid.R).toBeCloseTo(Math.hypot(a.x - b.x, a.z - b.z) / 2 / k + NORMAL.shots.swap.R, 9); // both seats + margin
  });
  it('avatarEventFor gives the event shape the avatar layer already understands', () => {
    const ev = (e: OfflineEvent) => avatarEventFor(avatarCues(stepsFor(e, ME, NORMAL, VIEW)[0]!)[0]!);
    expect(ev({ type: 'CardPlayed', player: 2, card: 5 })).toEqual({ type: 'CardPlayed', player: 2 });
    expect(ev({ type: 'CardsDrawn', player: 3, count: 12 })).toEqual({ type: 'CardsDrawn', player: 3, count: 12 });
    expect(ev({ type: 'PlayerEliminated', player: 1 })).toEqual({ type: 'PlayerEliminated', player: 1 });
    expect(ev({ type: 'MercyCalled', player: 1 })).toEqual({ type: 'MercyCalled', player: 1 });
    expect(ev({ type: 'RoundEnded', winner: 2 })).toEqual({ type: 'RoundEnded', winner: 2 });
  });
});

describe('reduced motion: fades and labels instead of arcs, stream and camera', () => {
  it('emits no camera cue and no camera reaction for any event', () => {
    const events: OfflineEvent[] = [{ type: 'CardPlayed', player: 2, card: 5 }, { type: 'CardsDrawn', player: 1, count: 25 }, { type: 'StackGrew', total: 4 }, { type: 'HandsSwapped', a: 0, b: 2 }, { type: 'HandsRotated', direction: 1 }, { type: 'PlayerEliminated', player: 1 }, { type: 'RoundEnded', winner: 2 }, { type: 'RoundStarted', firstPlayer: 1, top: 3 }];
    for (const e of events) expect(cameraCues(stepsFor(e, ME, REDUCED, VIEW)[0]!)).toEqual([]);
    const s = seated(REDUCED);
    s.play(events.slice(0, 7)); film(s, 20);
    expect(s.fired.filter(f => f.cue.type === 'camera')).toEqual([]);
    expect(s.fired.filter(f => f.cue.type === 'avatar').length).toBe(4); // clips still play: sound and avatars carry the drama
  });
  it('uses the reduced-motion column durations', () => {
    const r = REDUCED.reduced;
    expect(one({ type: 'CardPlayed', player: 2, card: 5 }, 'arc', REDUCED).dur).toBe(r.fade);
    expect(one({ type: 'CardsDrawn', player: 1, count: 1 }, 'draw', REDUCED).dur).toBe(r.fade);
    expect(one({ type: 'StackGrew', total: 4 }, 'pulse', REDUCED).dur).toBe(r.fade);
    expect(one({ type: 'HandsSwapped', a: 0, b: 2 }, 'swap', REDUCED).dur).toBe(r.crossfade);
    expect(one({ type: 'PlayerEliminated', player: 1 }, 'eliminate', REDUCED).dur).toBe(r.hold);
    expect(one({ type: 'RoundEnded', winner: 2 }, 'win', REDUCED).dur).toBe(r.hold);
    const deal = one({ type: 'RoundStarted', firstPlayer: 1, top: 3 }, 'deal', REDUCED);
    expect(deal.gap).toBeCloseTo(Math.min(r.stagger, REDUCED.deal.cap / (deal.count - 1)), 12);
    expect(deal.dur).toBeCloseTo((deal.count - 1) * deal.gap + r.fade, 12);
  });
  it('a big draw has no stream: a "+N kartu" ticker and nothing in the air', () => {
    const step = one({ type: 'CardsDrawn', player: 1, count: 14 }, 'draw', REDUCED);
    expect([step.gap, step.dur]).toEqual([0, REDUCED.reduced.hold]);
    const s = seated(REDUCED), rest = restingPoses(VIEW);
    s.play([{ type: 'CardsDrawn', player: 1, count: 14 }]);
    const frames = film(s);
    expect(frames.length).toBeGreaterThan(10);
    for (const f of frames) {
      expect([f.fx.tickerPlayer, f.fx.tickerCount]).toEqual([1, 14]);
      expect(Math.max(...f.poses.map(p => p.y))).toBeLessThanOrEqual(Math.max(...rest.map(p => p.y)) + 12 * STACK_GAP + EPS); // no lift, no arc
    }
  });
  it('a played card teleports to the pile and fades in', () => {
    const card = VIEW.hand[0]!, s = seated(REDUCED);
    s.play([{ type: 'CardPlayed', player: ME, card }]);
    const frames = film(s), flown = frames.map(f => f.poses.find(p => p.id === card)!);
    const top = restingPoses(VIEW).find(p => p.id === VIEW.discardPile.at(-1))!;
    for (const p of flown) expect(Math.hypot(p.x - top.x, p.z - top.z)).toBeLessThan(0.05);
    expect(flown[0]!.opacity).toBeLessThan(0.1);
    expect(flown.at(-1)!.opacity).toBeGreaterThan(0.9);
  });
});

describe('restingPoses: no card cuts through another', () => {
  it('own hand shares one tilted plane, each card one gap up the normal; piles step by the gap', () => {
    const hand = restingPoses(VIEW).filter(p => VIEW.hand.includes(p.id));
    expect(STACK_GAP).toBeGreaterThanOrEqual(0.003 + 0.001); // card thickness + 1 mm
    const n = [0, Math.cos(HAND_PITCH), Math.sin(HAND_PITCH)];
    hand.forEach((p, k) => {
      expect([p.yaw, p.pitch]).toEqual([0, HAND_PITCH]); // parallel planes never intersect
      if (k) {
        const q = hand[k - 1]!, d = [p.x - q.x, p.y - q.y, p.z - q.z].reduce((s, c, i) => s + c * n[i]!, 0);
        expect(d).toBeCloseTo(STACK_GAP, 9); // later card on top, in index order
      }
    });
  });
  it('rests every card opaque and unsquashed — full size on the felt, held size in an opponent fan — opponents face-down', () => {
    const heldPitch = Math.PI / 2 - HELD.tilt;
    for (const p of restingPoses(VIEW)) {
      expect([p.sx, p.sz, p.opacity]).toEqual([1, 1, 1]);
      if (p.pitch === heldPitch) { expect(p.scale).toBeLessThanOrEqual(HELD.cardScale); expect(p.scale).toBeGreaterThanOrEqual(HELD.cardScale * HELD.shrinkTo); } // M4-FX-02: held in front of the chest
      else expect(p.scale).toBe(1);
      if (p.id === -1) expect([p.face.type, p.roll]).toEqual(['back', Math.PI]);
    }
  });
});

describe('draw to hand: own cards flip, opponents stay face-down', () => {
  it('an own card turns a real 180° about its long axis, centred mid-glide', () => {
    const d = NORMAL.draw, s = seated();
    s.play([{ type: 'CardsDrawn', player: ME, count: 1, cards: [FRESH] }]);
    const frames = film(s).map(f => ({ t: f.t, p: f.poses.find(p => p.id === FRESH)! }));
    const rolls = frames.map(f => f.p.roll), flipStart = d.lift + (d.glide - d.flip) / 2;
    expect(frames.every(f => f.p)).toBe(true);
    expect(rolls[0]).toBe(Math.PI); // leaves the pile face-down
    expect(rolls.at(-1)).toBeCloseTo(0, 2); // lands face-up: a full 180°
    for (let i = 1; i < rolls.length; i++) expect(rolls[i]!).toBeLessThanOrEqual(rolls[i - 1]! + EPS); // one way only
    for (const f of frames) {
      if (f.t < flipStart - DT) expect(f.p.roll).toBe(Math.PI);
      if (f.t > flipStart + d.flip + DT) expect(f.p.roll).toBeCloseTo(0, 9);
    }
    const mid = frames.reduce((b, f) => Math.abs(f.t - (d.lift + d.glide / 2)) < Math.abs(b.t - (d.lift + d.glide / 2)) ? f : b);
    expect(mid.p.roll).toBeCloseTo(Math.PI / 2, 1); // edge-on at mid-glide
    expect(mid.p.face.type).not.toBe('back'); // a real card face is on the other side
    expect(Math.max(...frames.map(f => f.p.y))).toBeGreaterThan(restingPoses(VIEW)[0]!.y + d.liftHeight * 0.8); // lifts first
  });
  it("an opponent's drawn cards never show a face", () => {
    const s = seated(), resting = restingPoses(VIEW).length;
    s.play([{ type: 'CardsDrawn', player: 2, count: 3 }]);
    const frames = film(s);
    expect(Math.max(...frames.map(f => f.poses.length))).toBe(resting + 3); // three extra cards in the air
    for (const f of frames) for (const p of f.poses) if (p.id === -1) expect([p.face.type, p.roll]).toEqual(['back', Math.PI]);
  });
  it('a drawn card ends in the slot the next snapshot gives it', () => {
    const s = seated();
    s.play([{ type: 'CardsDrawn', player: ME, count: 1, cards: [FRESH] }]);
    const last = film(s).at(-1)!.poses.find(p => p.id === FRESH)!;
    const after = restingPoses({ ...VIEW, hand: [...VIEW.hand, FRESH] }).find(p => p.id === FRESH)!;
    for (const k of ['x', 'y', 'z', 'pitch', 'spin'] as const) expect(last[k]).toBeCloseTo(after[k], 2);
  });
});

describe('play to pile', () => {
  it('arcs up, overshoots the pile, lands with a squash', () => {
    const card = VIEW.hand[0]!, s = seated();
    s.play([{ type: 'CardPlayed', player: ME, card }]);
    const frames = film(s), flown = frames.map(f => ({ t: f.t, p: f.poses.find(p => p.id === card)! }));
    const start = restingPoses(VIEW).find(p => p.id === card)!, end = flown.at(-1)!.p;
    expect(flown[0]!.p.x).toBeCloseTo(start.x, 2); // leaves from its own slot in the fan
    expect(Math.max(...flown.map(f => f.p.y))).toBeGreaterThan(end.y + NORMAL.play.arcHeight * 0.8);
    const along = (p: Pose) => ((p.x - start.x) * (end.x - start.x) + (p.z - start.z) * (end.z - start.z)) / ((end.x - start.x) ** 2 + (end.z - start.z) ** 2);
    expect(Math.max(...flown.map(f => along(f.p)))).toBeGreaterThan(1.02); // back.out overshoot
    const landed = flown.filter(f => f.t > NORMAL.play.arc + DT);
    expect(Math.min(...landed.map(f => f.p.scale))).toBeCloseTo(NORMAL.play.squash, 1);
    expect(end.scale).toBeGreaterThan(0.99);
    expect(frames.every(f => f.poses.filter(p => p.id === card).length === 1)).toBe(true); // never in the hand and the air at once
  });
});

describe('deal', () => {
  const [u0] = realUpdates(1);
  const dealStep = () => stepsFor(u0!.events[0]!, u0!.view.me, NORMAL, u0!.view)[0] as Extract<Step, { kind: 'deal' }>;

  it('the opening update starts with RoundStarted', () => {
    expect(u0!.events[0]!.type).toBe('RoundStarted');
    expect(dealStep().kind).toBe('deal');
  });
  it('deals the table card by card on the stagger while the HUD snapshot waits', () => {
    const a = createAnimator(NORMAL), deal = dealStep(), piles = Math.min(u0!.view.drawCount, 12);
    a.push(u0!); a.tick(0);
    expect(a.frame().view).toBeNull(); // the snapshot is shown only after its tweens
    const inPlay = () => poses(a.frame()).filter(p => !(p.id === -1 && Math.abs(p.x - TABLE.drawPile.x) < 0.01 && Math.abs(p.z - TABLE.drawPile.z) < 0.01) && !(p.pitch !== HAND_PITCH && u0!.view.discardPile.includes(p.id))).length; // your fan may hold a card that is on the final pile
    expect(poses(a.frame()).length).toBeGreaterThanOrEqual(piles); // the piles are down first
    let seen = 0;
    for (let t = 0; t < deal.dur - DT; t += DT) {
      const n = inPlay();
      expect(n).toBeGreaterThanOrEqual(seen); // cards only arrive
      expect(n).toBeLessThanOrEqual(Math.floor(t / deal.gap + 1e-6) + 1); // one per stagger tick
      seen = n; a.tick(DT);
    }
    expect(seen).toBe(deal.count);
    expect(a.frame().view).toBeNull();
  });
  it('lands each card with a squash and settles it back to size', () => {
    const a = createAnimator(NORMAL), deal = dealStep();
    a.push(u0!); a.tick(0);
    let minLen = 1, maxWide = 1;
    for (let t = 0; t < deal.dur - 2 * DT; t += DT) { for (const p of poses(a.frame())) { minLen = Math.min(minLen, p.sz); maxWide = Math.max(maxWide, p.sx); } a.tick(DT); }
    expect(minLen).toBeCloseTo(NORMAL.deal.squash, 2);
    expect(maxWide).toBeGreaterThanOrEqual(NORMAL.deal.stretch - 1e-3);
    for (const p of poses(a.frame())) { expect(p.sz).toBeCloseTo(1, 2); expect(p.sx).toBeCloseTo(1, 2); }
  });
  it('ends on the layout of its snapshot', () => {
    const a = createAnimator(NORMAL);
    a.push(u0!);
    for (let n = 0; n < 10_000 && !a.idle; n++) a.tick(1 / 60);
    expect(a.frame().view).toBe(u0!.view);
    expect(poses(a.frame())).toEqual(restingPoses(u0!.view));
  });
});

describe('7-swap / 0-rotate: card-back bundles on crossing arcs', () => {
  const sw = NORMAL.swap, midTravel = sw.gather + sw.travel / 2;
  const resting = restingPoses(VIEW);
  const isResting = (p: Pose) => resting.some(q => q.id === p.id && Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.z - p.z) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
  const centre = (ps: Pose[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: Math.max(...ps.map(p => p.y)), z: ps.reduce((s, p) => s + p.z, 0) / ps.length });

  it('two hands travel as face-down bundles that pass on opposite sides, lifted off the felt', () => {
    const s = seated();
    s.play([{ type: 'HandsSwapped', a: 1, b: 3 }]);
    s.tick(0); s.tick(midTravel);
    const moving = snap(s.a).filter(p => !isResting(p));
    expect(moving.length).toBe(Math.min(sw.bundleCards, VIEW.players[1]!.count) + Math.min(sw.bundleCards, VIEW.players[3]!.count));
    expect(moving.every(p => p.id === -1 && p.face.type === 'back' && p.roll === Math.PI)).toBe(true);
    const hand = (pl: number) => ({ x: handX(VIEW, pl), z: handZ(VIEW, pl) });
    const A = hand(1), B = hand(3), side = (p: { x: number; z: number }) => Math.sign((B.x - A.x) * (p.z - A.z) - (B.z - A.z) * (p.x - A.x));
    const left = moving.filter(p => side(p) > 0), right = moving.filter(p => side(p) < 0);
    expect([left.length, right.length].sort()).toEqual([Math.min(sw.bundleCards, VIEW.players[1]!.count), Math.min(sw.bundleCards, VIEW.players[3]!.count)].sort()); // crossing arcs, not through each other
    expect(Math.min(...moving.map(p => p.y))).toBeGreaterThan(resting[0]!.y + sw.arcHeight * 0.8);
    const all = snap(s.a);
    expect(all.length).toBe(resting.length - Math.min(HELD.maxCards, VIEW.players[1]!.count) - Math.min(HELD.maxCards, VIEW.players[3]!.count) + moving.length); // the two fans are in the bundles
  });
  it('each bundle ends on the other seat', () => {
    const s = seated();
    s.play([{ type: 'HandsSwapped', a: 1, b: 3 }]);
    s.tick(0); s.tick(sw.gather + DT);
    const from = snap(s.a).filter(p => !isResting(p)), half = Math.min(sw.bundleCards, VIEW.players[1]!.count); // seat 1's bundle is written first
    s.tick(sw.travel + sw.hold / 2 - DT); // hovering over the other seat, before it lands
    const to = snap(s.a).filter(p => !isResting(p));
    const a0 = centre(from.slice(0, half)), a1 = centre(to.slice(0, half)), b0 = centre(from.slice(half));
    expect(Math.hypot(a1.x - b0.x, a1.z - b0.z)).toBeLessThan(0.05);
    expect(Math.hypot(a1.x - a0.x, a1.z - a0.z)).toBeGreaterThan(1);
  });
  it('a rotate moves every surviving hand one seat in the play direction', () => {
    const s = seated();
    s.play([{ type: 'HandsRotated', direction: 1 }]);
    s.tick(0); s.tick(midTravel);
    const moving = snap(s.a).filter(p => !isResting(p));
    const expected = VIEW.players.reduce((n, pl, i) => n + Math.min(sw.bundleCards, i === VIEW.me ? VIEW.hand.length : pl.count), 0);
    expect(moving.length).toBe(expected);
    expect(moving.every(p => p.face.type === 'back')).toBe(true); // own hand travels face-down too
    expect(snap(s.a).some(p => VIEW.hand.includes(p.id))).toBe(false);
  });
});

describe('stack grow, elimination, win', () => {
  it('stack grow slams the stamp from big to 1 while fading in, then squashes', () => {
    const k = NORMAL.stack, s = seated();
    s.play([{ type: 'StackGrew', total: 6 }]);
    const frames = film(s), top = VIEW.discardPile.at(-1)!;
    expect(frames[0]!.fx).toMatchObject({ stampTotal: 6, stampScale: k.stampFrom, stampOpacity: 0 });
    const slam = frames.filter(f => f.t < k.slam - DT), after = frames.filter(f => f.t > k.slam + DT);
    for (let i = 1; i < slam.length; i++) { expect(slam[i]!.fx.stampScale).toBeLessThanOrEqual(slam[i - 1]!.fx.stampScale); expect(slam[i]!.fx.stampOpacity).toBeGreaterThanOrEqual(slam[i - 1]!.fx.stampOpacity); }
    expect(slam[Math.floor(slam.length / 2)]!.fx.stampScale).toBeGreaterThan((k.stampFrom + 1) / 2); // power3.in: late and hard
    expect(Math.min(...after.map(f => f.fx.stampScale))).toBeCloseTo(k.squash, 1);
    expect(after.every(f => f.fx.stampOpacity === 1)).toBe(true);
    expect(Math.min(...after.map(f => f.poses.find(p => p.id === top)!.scale))).toBeCloseTo(k.squash, 1);
    expect(s.a.frame().fx.stampTotal).toBe(0); // idle: no stamp
  });
  it('elimination slides the fan off, desaturates the seat to 1 and keeps it there', () => {
    const e = NORMAL.eliminate, s = seated(), rest = restingPoses(VIEW).length;
    s.play([{ type: 'PlayerEliminated', player: 2 }]);
    const frames = film(s);
    expect(frames.at(-1)!.t).toBeCloseTo(e.beat, 1);
    expect(frames.every(f => f.fx.desatPlayer === 2)).toBe(true);
    const ramp = frames.map(f => f.fx.desat);
    expect(ramp[0]).toBe(0);
    for (let i = 1; i < ramp.length; i++) expect(ramp[i]!).toBeGreaterThanOrEqual(ramp[i - 1]!);
    expect(frames.find(f => f.t > e.desaturate + DT)!.fx.desat).toBe(1);
    expect(frames.find(f => f.t > e.slide + DT)!.poses.length).toBe(rest - Math.min(12, VIEW.players[2]!.count)); // the fan is gone
    expect(frames.find(f => f.t > e.slide / 2)!.poses.length).toBe(rest); // …but was still sliding halfway
  });
  it('seatDesaturation reads the running beat and, afterwards, the snapshot', () => {
    const s = seated();
    s.play([{ type: 'PlayerEliminated', player: 2 }]);
    s.tick(0); s.tick(NORMAL.eliminate.desaturate / 2);
    const mid = seatDesaturation(s.a.frame(), 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(seatDesaturation(s.a.frame(), 1)).toBe(0);
    const out = seated(NORMAL, { ...VIEW, players: VIEW.players.map((p, i) => i === 2 ? { ...p, eliminated: true } : p) });
    expect([seatDesaturation(out.a.frame(), 2), seatDesaturation(out.a.frame(), 1)]).toEqual([1, 0]);
  });
  it("win pops the winner's hand past its pop scale (back.out) and names the winner", () => {
    const w = NORMAL.win, s = seated();
    s.play([{ type: 'RoundEnded', winner: ME }]);
    const frames = film(s), scaleOf = (f: (typeof frames)[number]) => f.poses.find(p => p.id === VIEW.hand[0])!.scale;
    expect(frames.at(-1)!.t).toBeCloseTo(w.beat, 1);
    expect(frames.every(f => f.fx.winner === ME)).toBe(true);
    expect(Math.max(...frames.map(scaleOf))).toBeGreaterThan(w.popScale + 0.01); // overshoot
    expect(scaleOf(frames.find(f => f.t > w.pop + DT)!)).toBeCloseTo(w.popScale, 2); // settles on the pop scale
    expect(scaleOf(frames.at(-1)!)).toBeCloseTo(1, 1); // released before the snapshot lands
  });
  it('a winner with an empty hand pops the winning card on the pile instead', () => {
    const emptied: OfflineView = { ...VIEW, players: VIEW.players.map((p, i) => i === 1 ? { ...p, count: 0 } : p) };
    const s = seated(NORMAL, emptied), top = emptied.discardPile.at(-1)!;
    s.play([{ type: 'RoundEnded', winner: 1 }]);
    expect(Math.max(...film(s).map(f => f.poses.find(p => p.id === top)!.scale))).toBeGreaterThan(NORMAL.win.popScale);
  });
});

describe('createAnimator: cues fire on the clock', () => {
  it('fires each cue once, when the step time reaches it', () => {
    const s = seated(), step = one({ type: 'CardsDrawn', player: 3, count: 12 }, 'draw');
    s.play([{ type: 'CardsDrawn', player: 3, count: 12 }]);
    for (let i = 0; i < Math.ceil((step.dur + 0.1) / DT); i++) s.tick(DT);
    expect(s.a.idle).toBe(true);
    expect(s.fired.filter(f => f.cue.type !== 'sound').map(f => f.cue.type === 'avatar' ? f.cue.clip : f.cue.type === 'camera' ? f.cue.shot : '')).toEqual(['bigDraw', 'recoil']);
    expect(s.fired[0]!.at).toBeCloseTo(DT, 9); // first tick of the step
    expect(s.fired.at(-1)!.at).toBeGreaterThanOrEqual(step.landAt - EPS);
    expect(s.fired[1]!.at).toBeLessThan(step.landAt + 2 * DT);
    expect(s.fired[0]!.shot).toEqual(resolveShot(VIEW, NORMAL, step.cues[0]!));
    expect(s.fired[1]!.shot).toBeNull();
  });
  it('one large tick still fires every cue, in order', () => {
    const s = seated();
    s.play([{ type: 'CardPlayed', player: 2, card: 5 }, { type: 'MercyCalled', player: 2 }, { type: 'PlayerEliminated', player: 1 }]);
    s.tick(60);
    expect(s.fired.filter(f => f.cue.type === 'avatar').map(f => f.cue.type === 'avatar' && f.cue.clip)).toEqual(['play_card', 'shout', 'collapse']);
  });
  it('skip drops camera cues and passing clips but still collapses the eliminated avatar', () => {
    const s = seated();
    s.play([{ type: 'CardPlayed', player: 2, card: 5 }, { type: 'PlayerEliminated', player: 1 }, { type: 'RoundEnded', winner: 2 }]);
    s.a.skip();
    expect(s.fired.map(f => f.cue)).toEqual([{ type: 'avatar', at: 0, clip: 'collapse', player: 1, count: 0, persist: true }]);
  });
  it('setProfile applies to updates pushed afterwards', () => {
    const s = seated();
    s.a.setProfile(REDUCED);
    s.play([{ type: 'CardPlayed', player: 2, card: 5 }]);
    s.tick(0); s.tick(REDUCED.reduced.fade + DT);
    expect(s.a.idle).toBe(true);
    expect(s.fired.some(f => f.cue.type === 'camera')).toBe(false);
  });
});

describe('createAnimator: UI never leads state', () => {
  it('shows nothing until the first snapshot is applied', () => {
    const a = createAnimator();
    expect(poses(a.frame())).toEqual([]);
    expect(a.frame().view).toBeNull();
  });

  it('a queued update does not change the layout before its tween starts, and its snapshot waits for the tweens', () => {
    const [u0, u1] = realUpdates(2);
    const a = createAnimator(NORMAL);
    a.push(u0!); a.skip();
    const before = snap(a);
    expect(before).toEqual(restingPoses(u0!.view));
    a.push(u1!);
    expect(snap(a)).toEqual(before); // queued, nothing started
    expect(total(u1!)).toBeGreaterThan(0);
    a.tick(total(u1!) - 1e-3);
    expect(a.frame().view).toBe(u0!.view); // still animating: old snapshot shown
    expect(a.idle).toBe(false);
    a.tick(2e-3);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(u1!.view);
  });

  it('after draining, the layout equals the layout of the latest snapshot', () => {
    for (const p of [NORMAL, FAST, REDUCED]) {
      const us = realUpdates(6);
      const a = createAnimator(p);
      for (const u of us) { a.push(u); a.tick(0.05); }
      for (let n = 0; n < 10_000 && !a.idle; n++) a.tick(1 / 60);
      expect(a.idle).toBe(true);
      expect(poses(a.frame())).toEqual(restingPoses(us.at(-1)!.view));
    }
  });

  it('a whole real round animates without a NaN or a missing face', () => {
    const us = realUpdates(400, 11), a = createAnimator(NORMAL);
    expect(us.at(-1)!.view.phase).not.toBe('playing'); // the round ran to its end
    for (const u of us) {
      a.push(u);
      for (let n = 0; n < 5_000 && !a.idle; n++) {
        a.tick(1 / 30);
        for (const p of poses(a.frame())) {
          expect(p.face).toBeDefined();
          expect([p.x, p.y, p.z, p.yaw, p.pitch, p.spin, p.roll, p.scale, p.sx, p.sz, p.opacity].every(Number.isFinite)).toBe(true);
        }
      }
      expect(a.idle).toBe(true);
    }
    expect(a.frame().view).toBe(us.at(-1)!.view);
  });

  it('unknown events do not block: the snapshot applies on the next tick', () => {
    const a = createAnimator(NORMAL);
    a.push({ view: VIEW, events: [{ type: 'Bogus' } as unknown as OfflineEvent] });
    a.tick(0);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(VIEW);
  });

  it('overflow fast-forwards to the latest snapshot', () => {
    const a = createAnimator(NORMAL);
    const busy: Update = { view: VIEW, events: [{ type: 'StackGrew', total: 2 }] };
    for (let i = 0; i <= NORMAL.queue.maxPending; i++) a.push(busy);
    const last: Update = { view: { ...VIEW, seq: -1 }, events: [{ type: 'StackGrew', total: 3 }] };
    a.push(last);
    a.tick(0);
    expect(a.idle).toBe(true);
    expect(a.frame().view).toBe(last.view);
  });

  it('reuses its pose objects between frames: no per-frame allocation', () => {
    const s = seated(), first = s.a.frame(), pose0 = first.poses[0];
    s.play([{ type: 'CardsDrawn', player: 2, count: 3 }]);
    s.tick(0); s.tick(0.1);
    const next = s.a.frame();
    expect(next).toBe(first);
    expect(next.poses[0]).toBe(pose0);
  });
});

describe('resolveShot inset: a seat shot leans toward the table so the piles stay in frame', () => {
  it('pulls the seat centre toward the table centre by the shot inset', () => {
    const cue = cameraCues(stepsFor({ type: 'PlayerEliminated', player: 1 }, ME, NORMAL, VIEW)[0]!)[0]!;
    const flat = { ...NORMAL, shots: { ...NORMAL.shots, eliminate: { ...NORMAL.shots.eliminate, inset: 0 } } } as Profile;
    const leaning = { ...NORMAL, shots: { ...NORMAL.shots, eliminate: { ...NORMAL.shots.eliminate, inset: 0.5 } } } as Profile;
    const seat = resolveShot(VIEW, flat, cue), shot = resolveShot(VIEW, leaning, cue);
    expect(Math.hypot(seat.x, seat.z)).toBeGreaterThan(1);
    expect(shot.x).toBeCloseTo(seat.x * 0.5, 9);
    expect(shot.z).toBeCloseTo(seat.z * 0.5, 9);
  });
  it('ships reaction shots that lean in', () => {
    for (const name of ['bigDraw', 'eliminate', 'win'] as const) expect(NORMAL.shots[name].inset).toBeGreaterThan(0);
  });
});

describe('cards you hold but have not been shown yet (mid-update swap)', () => {
  it('stay in your fan face-down instead of vanishing', () => {
    const hidden: OfflineView = { ...VIEW, hand: [-1, -1, -1] };
    const mine = restingPoses(hidden).filter(p => p.pitch === HAND_PITCH); // only your own fan is pitched
    expect(mine.every(p => p.id === -1 && p.roll === Math.PI)).toBe(true);
    expect(mine).toHaveLength(3);
    expect(mine.every(p => p.face.type === 'back')).toBe(true);
  });
});

describe('frame().step: the beat on screen (debug readout, evidence captures)', () => {
  it('names the running step kind and is null at rest', () => {
    const s = seated();
    expect(s.a.frame().step).toBeNull();
    s.play([{ type: 'CardPlayed', player: 2, card: FRESH }]);
    s.tick(DT);
    expect(s.a.frame().step).toBe('arc');
    for (let t = 0; t < 6 && !s.a.idle; t += DT) s.tick(DT);
    expect(s.a.frame().step).toBeNull();
  });
});

describe('your own hand mid-update (deal, then a swap and a rotate before your first turn)', () => {
  it('shows every card face-up: the host tells you your new hand on each event that gives you one', () => {
    // Arrange: 10 players, seed 3, bots open — the first update deals, swaps and rotates before your turn (m4-e1-s04 shots 02, 19).
    const bots = ['santai', 'lihai', 'kejam'] as const;
    const seats: Seat[] = ['human', ...Array.from({ length: 9 }, (_, i) => bots[i % 3]!)];
    const host = createHost({ config: validateConfig({ ...noMercy, players: 10 }), seats, seed: 3, first: 1 });
    const first = asUpdate(host.start());
    expect(first.events.some(e => e.type === 'HandsRotated')).toBe(true); // the fixture must carry the case
    const a = createAnimator(NORMAL);
    a.push(first);
    // Act + Assert: no frame of the update draws an unknown card in your hand
    let unknown = 0;
    for (let t = 0; t < 120 && !a.idle; t += 1 / 60) { a.tick(1 / 60); unknown += a.frame().layout?.hand.filter(id => id < 0).length ?? 0; }
    expect(a.idle).toBe(true);
    expect(unknown).toBe(0);
  });
});
