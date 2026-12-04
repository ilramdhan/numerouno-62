// M4-E2-S01 motion config: data/config/motion.json → validated, clamped, profiled
// (vfx-audio-cues.md §Motion Language "Safe range" column; table-arenas.md §3 camera numbers).
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/motion.json';
import { loadMotion, MOTION_DEFAULTS, profile, PROFILE_NAMES, selectProfile, type Knob } from '../../../src/client/scene/motionConfig';

const isKnob = (x: unknown): x is Knob => typeof x === 'object' && x !== null && 'value' in x && 'min' in x && 'max' in x;
/** Every knob of a config tree as [dotted path, knob]; `profiles` is not a knob section. */
function knobs(tree: object, at = ''): [string, Knob][] {
  return Object.entries(tree).flatMap(([k, v]) => k === 'profiles' ? [] : isKnob(v) ? [[at + k, v] as [string, Knob]] : typeof v === 'object' && v !== null ? knobs(v, `${at}${k}.`) : []);
}
const at = (tree: unknown, path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], tree);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('loadMotion', () => {
  it('loads the shipped motion.json with zero clamps and nothing defaulted', () => {
    const r = loadMotion(shipped);
    expect(r.clamped).toEqual([]);
    expect(r.defaulted).toEqual([]);
  });

  it('keeps the defaults constant a mirror of the shipped file', () => {
    expect(clone(MOTION_DEFAULTS)).toEqual(shipped);
  });

  it('starts every Motion Language row at the spec value inside the spec safe range', () => {
    const spec: Record<string, [value: number, min: number, max: number]> = {
      'deal.card': [0.35, 0.25, 0.5], 'deal.stagger': [0.08, 0.05, 0.1], 'deal.settle': [0.4, 0.2, 0.6],
      'draw.lift': [0.22, 0.15, 0.3], 'draw.glide': [0.35, 0.25, 0.5], 'draw.flip': [0.25, 0.2, 0.35],
      'play.arc': [0.35, 0.25, 0.5],
      'stack.slam': [0.18, 0.12, 0.25], 'stack.stagger': [0.06, 0.04, 0.1],
      'bigDraw.stagger': [0.05, 0.03, 0.08], 'bigDraw.cap': [0.6, 0.4, 0.9], 'bigDraw.beat': [3, 2, 3.4],
      'colorPick.stagger': [0.1, 0.06, 0.14],
      'swap.travel': [0.5, 0.35, 0.8],
      'eliminate.beat': [2.6, 1.8, 3.4], 'win.beat': [3, 2, 3.4],
    };
    const m = loadMotion(shipped).motion;
    for (const [path, [value, min, max]] of Object.entries(spec)) expect([path, at(m, path)]).toEqual([path, { value, min, max }]);
    expect((at(m, 'camera.smoothingK') as Knob).value).toBe(4.5);
    expect((at(m, 'camera.hold') as Knob).value).toBe(0.7);
    expect((at(m, 'camera.reactionDraw') as Knob).value).toBe(10);
  });

  it('clamps an out-of-range value into its safe range and reports the clamp', () => {
    const raw = clone(shipped) as typeof shipped;
    raw.play.arc.value = 9;
    raw.deal.stagger.value = 0.001;
    const r = loadMotion(raw);
    expect((at(r.motion, 'play.arc') as Knob).value).toBe(0.5);
    expect((at(r.motion, 'deal.stagger') as Knob).value).toBe(0.05);
    expect(r.clamped).toEqual([
      { path: 'deal.stagger', from: 0.001, to: 0.05 },
      { path: 'play.arc', from: 9, to: 0.5 },
    ]);
  });

  it('does not let the file widen a safe range', () => {
    const raw = clone(shipped) as typeof shipped;
    raw.play.arc = { value: 5, min: 0, max: 10 };
    const r = loadMotion(raw);
    expect(at(r.motion, 'play.arc')).toEqual({ value: 0.5, min: 0.25, max: 0.5 });
    expect(r.clamped).toEqual([{ path: 'play.arc', from: 5, to: 0.5 }]);
  });

  it('fills defaults for missing or malformed knobs and names them', () => {
    const raw = clone(shipped) as Record<string, unknown>;
    delete raw['win'];
    (raw['draw'] as Record<string, unknown>)['flip'] = { value: 'fast' };
    (raw['shots'] as Record<string, Record<string, unknown>>)['play']!['target'] = 'the moon';
    const r = loadMotion(raw);
    expect(at(r.motion, 'win')).toEqual(clone(MOTION_DEFAULTS.win));
    expect(at(r.motion, 'draw.flip')).toEqual(clone(MOTION_DEFAULTS.draw.flip));
    expect(at(r.motion, 'shots.play.target')).toBe(MOTION_DEFAULTS.shots.play.target);
    expect(r.defaulted).toContain('win.beat');
    expect(r.defaulted).toContain('draw.flip');
    expect(r.defaulted).toContain('shots.play.target');
    expect(r.clamped).toEqual([]);
  });

  it('survives input that is not an object at all', () => {
    for (const junk of [null, undefined, 7, 'x', []]) {
      const r = loadMotion(junk);
      expect(clone(r.motion)).toEqual(clone(MOTION_DEFAULTS));
      expect(r.defaulted.length).toBeGreaterThan(0);
    }
  });
});

describe('profile', () => {
  const motion = loadMotion(shipped).motion;
  const all = knobs(motion);

  it('resolves normal to the knob values with every motion flag on', () => {
    const p = profile(motion, 'normal');
    for (const [path, k] of all) expect([path, at(p, path)]).toEqual([path, k.value]);
    expect([p.name, p.arcs, p.stream, p.flip, p.squash, p.bundles, p.particles, p.cameraMoves, p.cameraReaction]).toEqual(['normal', true, true, true, true, true, true, true, true]);
    expect(p.shots.play.target).toBe('pile');
  });

  it('keeps fast and reduced inside every safe range', () => {
    for (const name of PROFILE_NAMES) {
      const p = profile(motion, name);
      for (const [path, k] of all) {
        const v = at(p, path) as number;
        expect([name, path, v >= k.min && v <= k.max]).toEqual([name, path, true]);
      }
    }
  });

  it('fast shortens flights and staggers, and uses the fast camera numbers', () => {
    const n = profile(motion, 'normal'), f = profile(motion, 'fast');
    expect(f.play.arc).toBeCloseTo(Math.max(0.25, 0.35 * 0.6), 9); // ×0.6, clamped to the 0.25 floor
    expect(f.draw.glide).toBeCloseTo(0.25, 9);
    expect(f.deal.stagger).toBeCloseTo(0.05, 9);
    expect(f.bigDraw.beat).toBeLessThan(n.bigDraw.beat);
    expect(f.eliminate.beat).toBeLessThan(n.eliminate.beat);
    expect([f.camera.hold, f.camera.smoothingK]).toEqual([0.3, 7]);
    expect([n.camera.hold, n.camera.smoothingK]).toEqual([0.7, 4.5]);
    expect(f.arcs && f.stream && f.cameraMoves && f.cameraReaction).toBe(true);
  });

  it('reduced turns arcs, stream, flip, squash, bundles, particles and the camera off', () => {
    const p = profile(motion, 'reduced');
    expect([p.arcs, p.stream, p.flip, p.squash, p.bundles, p.particles, p.cameraMoves, p.cameraReaction]).toEqual([false, false, false, false, false, false, false, false]);
    expect([p.reduced.fade, p.reduced.stagger, p.reduced.crossfade]).toEqual([0.12, 0.03, 0.15]); // the reduced-motion column
  });

  it('re-clamps a profile override that leaves the safe range', () => {
    const raw = clone(shipped) as typeof shipped & { profiles: { fast: { set: Record<string, number>; multiply: Record<string, number> } } };
    raw.profiles.fast.set['camera.hold'] = 0;
    raw.profiles.fast.multiply['play.arc'] = 100;
    const p = profile(loadMotion(raw).motion, 'fast');
    expect(p.camera.hold).toBe(MOTION_DEFAULTS.camera.hold.min);
    expect(p.play.arc).toBe(MOTION_DEFAULTS.play.arc.max);
  });

  it('is frozen, so a consumer cannot retune it by accident', () => {
    const p = profile(motion, 'normal');
    expect(Object.isFrozen(p) && Object.isFrozen(p.play) && Object.isFrozen(p.shots.play)).toBe(true);
  });
});

describe('selectProfile', () => {
  it('lets ?motion= win over the media flag', () => {
    expect(selectProfile('?motion=fast', true)).toBe('fast');
    expect(selectProfile('?play=bots&motion=normal', true)).toBe('normal');
    expect(selectProfile('motion=reduced', false)).toBe('reduced');
  });
  it('falls back to reduced when the media flag is set, else normal', () => {
    expect(selectProfile('', true)).toBe('reduced');
    expect(selectProfile('', false)).toBe('normal');
    expect(selectProfile('?motion=turbo', false)).toBe('normal');
    expect(selectProfile('?motion=turbo', true)).toBe('reduced');
  });
});
