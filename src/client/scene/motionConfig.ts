// M4-E2-S01 motion config (design/assets/vfx-audio-cues.md §Motion Language + §3 Reduced-Motion Mode;
// design/assets/table-arenas.md §3 "Camera tuning numbers"). data/config/motion.json holds every motion
// knob as { value, min, max }; this module validates it, clamps each value into its safe range and
// resolves one of three profiles (normal / fast / reduced) into plain numbers and flags that the
// animator and the camera director read. Pure: no DOM, no three.js, no file access (the caller imports
// the JSON and passes it in).

import { EASE_NAMES, type EaseName } from './easing';

/** One tunable: its value and the safe range the loader clamps it into. */
export type Knob = { readonly value: number; readonly min: number; readonly max: number };

/** What a camera shot aims at; the animator turns it into table coordinates (`resolveShot`). */
export const SHOT_TARGETS = ['table', 'pile', 'deck', 'seat', 'midpoint'] as const;
export type ShotTarget = (typeof SHOT_TARGETS)[number];

/** The motion profiles a player can be on. */
export const PROFILE_NAMES = ['normal', 'fast', 'reduced'] as const;
export type ProfileName = (typeof PROFILE_NAMES)[number];

/** Motion feature switches; all on in normal and fast, all off in reduced (§3 Reduced-Motion Mode). */
export const FLAG_NAMES = ['arcs', 'stream', 'flip', 'squash', 'bundles', 'particles', 'cameraMoves', 'cameraReaction'] as const;
/**
 * `arcs` card flights (off: fade/teleport) · `stream` multi-card draw stream (off: "+N kartu" ticker) ·
 * `flip` 3D flip of own drawn cards (off: face shown at once) · `squash` squash, slam, pop and overshoot
 * scaling (off: crossfades) · `bundles` travelling swap/rotate bundles (off: crossfade between seats) ·
 * `particles` any particle VFX · `cameraMoves` action-focus refits · `cameraReaction` the cam_reaction dolly.
 */
export type Flags = { readonly [F in (typeof FLAG_NAMES)[number]]: boolean };

/** How a profile derives from the knobs: `multiply` then `set` (both by dotted knob path), then re-clamp. */
export type ProfileSpec = { readonly multiply: Readonly<Record<string, number>>; readonly set: Readonly<Record<string, number>>; readonly flags: Flags };

/**
 * The built-in copy of data/config/motion.json: the fallback for any missing knob and the owner of the
 * safe ranges (a file may narrow a range, never widen it). Seconds unless the name says otherwise;
 * heights and distances in scene units, `*Deg` degrees, `yawRate` rad/s, `inset` the fraction a seat shot's centre is pulled toward the table centre, `squash`/`stretch`/`*Scale`/
 * `*From` scale factors, `overshoot` the back.out strength. A unit test keeps the two in step.
 */
export const MOTION_DEFAULTS = {
  deal: {
    card: { value: 0.35, min: 0.25, max: 0.5 },
    stagger: { value: 0.08, min: 0.05, max: 0.1 },
    cap: { value: 2.2, min: 1, max: 3.4 },
    arcHeight: { value: 0.3, min: 0.1, max: 0.6 },
    squash: { value: 0.9, min: 0.8, max: 1 },
    stretch: { value: 1.1, min: 1, max: 1.25 },
    squashDur: { value: 0.12, min: 0.06, max: 0.2 },
    settle: { value: 0.4, min: 0.2, max: 0.6 },
  },
  draw: {
    lift: { value: 0.22, min: 0.15, max: 0.3 },
    liftHeight: { value: 0.35, min: 0.2, max: 0.8 },
    glide: { value: 0.35, min: 0.25, max: 0.5 },
    flip: { value: 0.25, min: 0.2, max: 0.35 },
    arcHeight: { value: 0.12, min: 0, max: 0.4 },
  },
  select: {
    lift: { value: 0.07, min: 0.02, max: 0.2 },
    rise: { value: 0.16, min: 0, max: 0.3 },
    tiltDeg: { value: 14, min: 0, max: 35 },
    hover: { value: 0.55, min: 0.2, max: 1 },
    unplayable: { value: 0.15, min: 0, max: 0.5 },
    part: { value: 0.05, min: 0, max: 0.15 },
    partReach: { value: 3, min: 1, max: 6 },
    dur: { value: 0.14, min: 0.06, max: 0.3 },
    ease: 'power2Out',
  },
  play: {
    arc: { value: 0.35, min: 0.25, max: 0.5 },
    overshoot: { value: 1.4, min: 1, max: 2 },
    arcHeight: { value: 0.3, min: 0.1, max: 0.6 },
    squash: { value: 0.94, min: 0.85, max: 1 },
    squashDur: { value: 0.12, min: 0.06, max: 0.2 },
  },
  stack: {
    slam: { value: 0.18, min: 0.12, max: 0.25 },
    stampFrom: { value: 2.2, min: 1.5, max: 3 },
    cardFrom: { value: 1.25, min: 1, max: 1.6 },
    squash: { value: 0.94, min: 0.85, max: 1 },
    squashDur: { value: 0.16, min: 0.08, max: 0.25 },
    stagger: { value: 0.06, min: 0.04, max: 0.1 },
  },
  bigDraw: {
    stagger: { value: 0.05, min: 0.03, max: 0.08 },
    cap: { value: 0.6, min: 0.4, max: 0.9 },
    maxInFlight: { value: 12, min: 1, max: 12 },
    beat: { value: 3, min: 2, max: 3.4 },
    fan: { value: 0.5, min: 0.3, max: 0.8 },
    bunch: { value: 0.4, min: 0, max: 1 },
    recoilCount: { value: 6, min: 2, max: 10 },
  },
  colorPick: {
    stagger: { value: 0.1, min: 0.06, max: 0.14 },
    overshoot: { value: 2, min: 1.4, max: 2.6 },
    slam: { value: 0.18, min: 0.12, max: 0.25 },
  },
  swap: {
    gather: { value: 0.15, min: 0.08, max: 0.3 },
    travel: { value: 0.5, min: 0.35, max: 0.8 },
    hold: { value: 0.15, min: 0.05, max: 0.3 },
    hover: { value: 0.1, min: 0, max: 0.3 },
    arcHeight: { value: 0.45, min: 0.2, max: 0.8 },
    bow: { value: 0.35, min: 0.1, max: 0.8 },
    squash: { value: 0.9, min: 0.8, max: 1 },
    squashDur: { value: 0.12, min: 0.06, max: 0.2 },
    bundleCards: { value: 5, min: 1, max: 12 },
  },
  eliminate: {
    beat: { value: 2.6, min: 1.8, max: 3.4 },
    slide: { value: 1.2, min: 0.6, max: 1.8 },
    slideOut: { value: 0.9, min: 0.4, max: 1.6 },
    /** M4-FX-06: an opponent's held fan spills this far toward the table centre instead (onto the felt, never back through its holder). */
    heldSpill: { value: 0.8, min: 0, max: 1.2 },
    drop: { value: 0.6, min: 0.2, max: 1 },
    scatter: { value: 0.3, min: 0, max: 1 },
    desaturate: { value: 0.8, min: 0.3, max: 1.5 },
  },
  win: {
    beat: { value: 3, min: 2, max: 3.4 },
    pop: { value: 0.45, min: 0.25, max: 0.7 },
    overshoot: { value: 2, min: 1.4, max: 2.6 },
    popScale: { value: 1.25, min: 1.05, max: 1.5 },
    popLift: { value: 0.15, min: 0, max: 0.4 },
  },
  reduced: {
    fade: { value: 0.12, min: 0.08, max: 0.2 },
    stagger: { value: 0.03, min: 0.02, max: 0.05 },
    crossfade: { value: 0.15, min: 0.1, max: 0.25 },
    hold: { value: 0.6, min: 0.3, max: 1.2 },
  },
  queue: {
    maxPending: { value: 8, min: 2, max: 32 },
  },
  camera: {
    smoothingK: { value: 4.5, min: 3, max: 9 },
    easeBackK: { value: 4.5, min: 2, max: 9 },
    hold: { value: 0.7, min: 0.2, max: 1.2 },
    reactionHold: { value: 2.2, min: 0.6, max: 2.5 },
    elevationFloorDeg: { value: 13, min: 8, max: 30 },
    minDistance: { value: 2.2, min: 1.5, max: 6 },
    restEpsilon: { value: 0.002, min: 0.0001, max: 0.02 },
    reactionDraw: { value: 10, min: 6, max: 25 },
  },
  shots: {
    deal: {
      R: { value: 2.9, min: 2, max: 4 },
      lift: { value: 0, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'table',
    },
    play: {
      R: { value: 2.5, min: 1.2, max: 3.5 },
      lift: { value: 0, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'pile',
    },
    draw: {
      R: { value: 2.6, min: 1.2, max: 3.5 },
      lift: { value: 0, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'deck',
    },
    stack: {
      R: { value: 2, min: 1, max: 3 },
      lift: { value: 0, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'pile',
    },
    bigDraw: {
      R: { value: 2.1, min: 1, max: 3 },
      lift: { value: 0.35, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0.35, min: 0, max: 0.8 },
      target: 'seat',
    },
    swap: {
      R: { value: 1.2, min: 0.6, max: 2 },
      lift: { value: 0.1, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'midpoint',
    },
    rotate: {
      R: { value: 2.9, min: 2, max: 4 },
      lift: { value: 0, min: 0, max: 0.8 },
      yawRate: { value: 0, min: 0, max: 0.2 },
      inset: { value: 0, min: 0, max: 0.8 },
      target: 'table',
    },
    eliminate: {
      R: { value: 1.9, min: 1, max: 3 },
      lift: { value: 0.35, min: 0, max: 0.8 },
      yawRate: { value: 0.12, min: 0, max: 0.2 },
      inset: { value: 0.35, min: 0, max: 0.8 },
      target: 'seat',
    },
    win: {
      R: { value: 2.2, min: 1, max: 3.5 },
      lift: { value: 0.35, min: 0, max: 0.8 },
      yawRate: { value: 0.1, min: 0, max: 0.2 },
      inset: { value: 0.3, min: 0, max: 0.8 },
      target: 'seat',
    },
  },
  /** M4-FX-04 free camera (freeCam.ts): speeds, damping (0 = snap, the reduced profile) and per-arena limits. */
  freeCam: {
    orbitDegPerPx: { value: 0.3, min: 0.05, max: 1 },
    panPerPx: { value: 0.0012, min: 0.0002, max: 0.005 },
    wheelZoom: { value: 0.0012, min: 0.0002, max: 0.005 },
    keyOrbitDegPerSec: { value: 75, min: 20, max: 240 },
    keyZoomPerSec: { value: 0.8, min: 0.2, max: 3 },
    dampingK: { value: 14, min: 0, max: 40 },
    tapPx: { value: 8, min: 2, max: 24 },
    viewEpsilon: { value: 0.01, min: 0.001, max: 0.1 },
    arenas: {
      warung: {
        azimuthRangeDeg: { value: 70, min: 0, max: 180 },
        elevationMinDeg: { value: 14, min: 5, max: 60 },
        elevationMaxDeg: { value: 80, min: 30, max: 89 },
        zoomInRatio: { value: 0.5, min: 0.3, max: 1 },
        zoomOutRatio: { value: 1.25, min: 1, max: 2 },
        panRadius: { value: 1.2, min: 0, max: 3 },
      },
      pasarmalam: {
        azimuthRangeDeg: { value: 70, min: 0, max: 180 },
        elevationMinDeg: { value: 14, min: 5, max: 60 },
        elevationMaxDeg: { value: 80, min: 30, max: 89 },
        zoomInRatio: { value: 0.5, min: 0.3, max: 1 },
        zoomOutRatio: { value: 1.25, min: 1, max: 2 },
        panRadius: { value: 1.2, min: 0, max: 3 },
      },
      rooftop: {
        azimuthRangeDeg: { value: 70, min: 0, max: 180 },
        elevationMinDeg: { value: 14, min: 5, max: 60 },
        elevationMaxDeg: { value: 80, min: 30, max: 89 },
        zoomInRatio: { value: 0.5, min: 0.3, max: 1 },
        zoomOutRatio: { value: 1.25, min: 1, max: 2 },
        panRadius: { value: 1.2, min: 0, max: 3 },
      },
      posronda: {
        azimuthRangeDeg: { value: 70, min: 0, max: 180 },
        elevationMinDeg: { value: 14, min: 5, max: 60 },
        elevationMaxDeg: { value: 80, min: 30, max: 89 },
        zoomInRatio: { value: 0.5, min: 0.3, max: 1 },
        zoomOutRatio: { value: 1.25, min: 1, max: 2 },
        panRadius: { value: 1.2, min: 0, max: 3 },
      },
    },
  },
  profiles: {
    normal: {
      multiply: {},
      set: {},
      flags: {
        arcs: true,
        stream: true,
        flip: true,
        squash: true,
        bundles: true,
        particles: true,
        cameraMoves: true,
        cameraReaction: true,
      },
    },
    fast: {
      multiply: {
        "deal.card": 0.6,
        "deal.stagger": 0.6,
        "deal.cap": 0.6,
        "draw.lift": 0.6,
        "draw.glide": 0.6,
        "draw.flip": 0.6,
        "select.dur": 0.6,
        "play.arc": 0.6,
        "stack.stagger": 0.6,
        "bigDraw.stagger": 0.6,
        "bigDraw.cap": 0.6,
        "colorPick.stagger": 0.6,
        "swap.travel": 0.6,
        "swap.hold": 0.5,
        "bigDraw.fan": 0.6,
        "bigDraw.beat": 0.7,
        "eliminate.beat": 0.7,
        "eliminate.slide": 0.7,
        "win.beat": 0.7,
        "camera.reactionHold": 0.5,
      },
      set: { "camera.hold": 0.3, "camera.smoothingK": 7, "camera.easeBackK": 7 },
      flags: {
        arcs: true,
        stream: true,
        flip: true,
        squash: true,
        bundles: true,
        particles: true,
        cameraMoves: true,
        cameraReaction: true,
      },
    },
    reduced: {
      multiply: {},
      set: { 'freeCam.dampingK': 0 },
      flags: {
        arcs: false,
        stream: false,
        flip: false,
        squash: false,
        bundles: false,
        particles: false,
        cameraMoves: false,
        cameraReaction: false,
      },
    },
  },
} as const;

type KnobLike = { readonly value: number; readonly min: number; readonly max: number };
type Sections = Omit<typeof MOTION_DEFAULTS, 'profiles'>;
type Loaded<T> = T extends KnobLike ? Knob : T extends ShotTarget ? ShotTarget : T extends string ? EaseName : { readonly [K in keyof T]: Loaded<T[K]> };
type Resolved<T> = T extends KnobLike ? number : T extends ShotTarget ? ShotTarget : T extends string ? EaseName : { readonly [K in keyof T]: Resolved<T[K]> };

/** A validated motion config: every knob present and inside its safe range. */
export type MotionConfig = Loaded<Sections> & { readonly profiles: { readonly [N in ProfileName]: ProfileSpec } };

/** The knob sections with each knob resolved to its number for one profile. */
export type ProfileValues = Resolved<Sections>;

/**
 * One resolved profile: the flags at the top level, then the knob sections with each knob as a plain
 * number (`p.play.arc`, `p.camera.hold`, `p.shots.win.R`). Deep-frozen.
 */
export type Profile = ProfileValues & Flags & { readonly name: ProfileName };

/** Names one camera shot of the `shots` table. */
export type ShotName = keyof ProfileValues['shots'];

/** One value the loader pulled back into its safe range. */
export type Clamp = { readonly path: string; readonly from: number; readonly to: number };

/** `loadMotion` output. `clamped` and `defaulted` are both empty for a healthy file. */
export type LoadedMotion = {
  readonly motion: MotionConfig;
  /** Every value that was outside its safe range, in file order. */
  readonly clamped: readonly Clamp[];
  /** Dotted path of every knob, shot target, profile entry or flag that was missing or malformed and took the default. */
  readonly defaulted: readonly string[];
};

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);
const isKnob = (x: unknown): x is Knob => isDict(x) && typeof x['value'] === 'number' && typeof x['min'] === 'number' && typeof x['max'] === 'number';
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Visits every knob of a config tree (not `profiles`) with its dotted path. */
function eachKnob(tree: Dict, visit: (path: string, k: Knob) => void, at = ''): void {
  for (const [key, v] of Object.entries(tree)) {
    if (key === 'profiles') continue;
    if (isKnob(v)) visit(at + key, v);
    else if (isDict(v)) eachKnob(v, visit, `${at}${key}.`);
  }
}

/**
 * Validates a parsed motion.json. Never throws: a missing or malformed knob takes its default (listed
 * in `defaulted`), a value outside its safe range is clamped (listed in `clamped`), and a file's own
 * min/max can only narrow the built-in safe range.
 */
export function loadMotion(raw: unknown): LoadedMotion {
  const clamped: Clamp[] = [], defaulted: string[] = [];

  const knob = (d: Knob, r: unknown, path: string): Knob => {
    if (!isDict(r) || !finite(r['value'])) { defaulted.push(path); return { value: d.value, min: d.min, max: d.max }; }
    let min = finite(r['min']) ? Math.max(d.min, r['min']) : d.min, max = finite(r['max']) ? Math.min(d.max, r['max']) : d.max;
    if (min > max) { min = d.min; max = d.max; }
    const value = clamp(r['value'], min, max);
    if (value !== r['value']) clamped.push({ path, from: r['value'], to: value });
    return { value, min, max };
  };
  const section = (def: Dict, r: unknown, at: string): Dict => {
    const out: Dict = {}, src = isDict(r) ? r : {};
    for (const [key, d] of Object.entries(def)) {
      const path = at + key, v = src[key];
      if (isKnob(d)) out[key] = knob(d, v, path);
      else if (typeof d === 'string') {
        // a string entry is a shot target or an ease name: it must stay the kind its default is
        if (((SHOT_TARGETS as readonly unknown[]).includes(d) ? SHOT_TARGETS : EASE_NAMES as readonly unknown[]).includes(v)) out[key] = v;
        else { defaulted.push(path); out[key] = d; }
      } else out[key] = section(d as Dict, v, `${path}.`);
    }
    return out;
  };

  const { profiles: defProfiles, ...sections } = MOTION_DEFAULTS as unknown as Dict & { profiles: Record<ProfileName, ProfileSpec> };
  const motion = section(sections, raw, '');
  const known = new Set<string>();
  eachKnob(motion, path => known.add(path));

  const factors = (def: Readonly<Record<string, number>>, r: unknown, at: string, positive: boolean): Record<string, number> => {
    if (!isDict(r)) { defaulted.push(at); return { ...def }; }
    const out: Record<string, number> = {};
    for (const [path, v] of Object.entries(r)) {
      if (known.has(path) && finite(v) && (!positive || v > 0)) out[path] = v;
      else defaulted.push(`${at}.${path}`); // unknown knob or a bad number: the entry is dropped
    }
    return out;
  };
  const rawProfiles = isDict(raw) && isDict(raw['profiles']) ? raw['profiles'] : {};
  const profiles: Dict = {};
  for (const name of PROFILE_NAMES) {
    const d = defProfiles[name], r = rawProfiles[name], at = `profiles.${name}`;
    if (!isDict(r)) { defaulted.push(at); profiles[name] = { multiply: { ...d.multiply }, set: { ...d.set }, flags: { ...d.flags } }; continue; }
    const rf = isDict(r['flags']) ? r['flags'] : {}, flags: Record<string, boolean> = {};
    for (const f of FLAG_NAMES) {
      const v = rf[f];
      if (typeof v === 'boolean') flags[f] = v;
      else { defaulted.push(`${at}.flags.${f}`); flags[f] = d.flags[f]; }
    }
    profiles[name] = { multiply: factors(d.multiply, r['multiply'], `${at}.multiply`, true), set: factors(d.set, r['set'], `${at}.set`, false), flags };
  }
  motion['profiles'] = profiles;
  return { motion: motion as unknown as MotionConfig, clamped, defaulted };
}

/**
 * Resolves one profile to plain numbers and flags: knob value × the profile's `multiply`, replaced by
 * its `set`, then clamped again so fast and reduced can never leave a safe range. Deep-frozen.
 */
export function profile(motion: MotionConfig, name: ProfileName): Profile {
  const spec = motion.profiles[name];
  const resolve = (tree: Dict, at: string): Dict => {
    const out: Dict = {};
    for (const [key, v] of Object.entries(tree)) {
      if (key === 'profiles') continue;
      const path = at + key;
      if (isKnob(v)) out[key] = clamp(spec.set[path] ?? v.value * (spec.multiply[path] ?? 1), v.min, v.max);
      else out[key] = isDict(v) ? resolve(v, `${path}.`) : v;
    }
    return Object.freeze(out);
  };
  return Object.freeze({ ...resolve(motion as unknown as Dict, ''), ...spec.flags, name }) as unknown as Profile;
}

/**
 * Picks the profile for this session: `?motion=normal|fast|reduced` in the query string wins, else
 * `reduced` when the `prefers-reduced-motion` media query matches, else `normal`.
 * @param search `location.search` (with or without the leading `?`)
 * @param prefersReducedMotion `matchMedia('(prefers-reduced-motion: reduce)').matches`
 */
export function selectProfile(search: string, prefersReducedMotion: boolean): ProfileName {
  const asked = new URLSearchParams(search).get('motion');
  const named = PROFILE_NAMES.find(n => n === asked);
  return named ?? (prefersReducedMotion ? 'reduced' : 'normal');
}

/** The normal profile of the built-in defaults: what the animator uses when it is given no profile. */
export const DEFAULT_PROFILE: Profile = profile(loadMotion(MOTION_DEFAULTS).motion, 'normal');
