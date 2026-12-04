// M4-E1-S04 avatar tuning: data/config/avatars.json holds every number the avatar layer adds on top of the
// asset pack (blend times, the alternate-idle chance, where the table flair sits, the local seat's own
// avatar, the crowded-table collapse nudge) as { value, min, max } knobs or plain switches. This module
// validates the parsed file the way motionConfig.ts validates motion.json — a missing knob takes its
// default, a value outside its safe range is clamped — and holds the pure seat math that uses it.
// Pure: no three.js, no DOM, no file access (the caller imports the JSON and passes it in).
import { WARUNG_TUNING, type SeatAnchor } from './layout';
import type { Knob } from './motionConfig';

/**
 * The built-in copy of data/config/avatars.json: the fallback for a missing knob and the owner of the
 * safe ranges (a file may narrow a range, never widen it). Seconds and scene units (metres). A unit test
 * keeps the file and this constant in step.
 */
export const AVATAR_DEFAULTS = {
  blend: {
    /** Cross-fade into a reaction clip and back out of the idle. */
    fade: { value: 0.12, min: 0, max: 0.5 },
    /** Cross-fade into a `then` clip (collapse → slump_idle share the pose, so any small value works). */
    thenFade: { value: 0.1, min: 0, max: 0.5 },
  },
  idle: {
    /** Chance, at each idle loop end, to play one loop of an alternate idle (reactions.json `idles`). 0 = never. */
    altChance: { value: 0.3, min: 0, max: 1 },
  },
  flair: {
    /** How far inside the table rim the flair's contact point sits. */
    inset: { value: 0.2, min: 0.05, max: 0.5 },
    /** Sideways offset to the avatar's right, clear of a full opponent fan. */
    side: { value: 0.9, min: 0, max: 1.2 },
    /** Cap on `side` as a share of the distance to the nearest neighbour seat's rim point: at a crowded table the flair sits in the gap between two fans. */
    gapShare: { value: 0.5, min: 0.2, max: 0.8 },
    /** Whether the local seat gets a flair too. */
    local: true,
    /** Sideways offset for the local seat: its face-up fan is much wider than an opponent's. */
    localSide: { value: 1.9, min: 0.9, max: 2.2 },
    /** Flair size, multiplied into the seat's scale: the pack models are chibi-sized, larger than the gap between two fans. */
    scale: { value: 0.6, min: 0.3, max: 1 },
    /** Height of the flair's contact point above the table height (the felt sits a little above it). */
    lift: { value: 0.025, min: 0, max: 0.1 },
  },
  seat0: {
    /** Whether the local player's own avatar (seen from behind) is built. See the M4-E1-S04 signoff for the evidence behind the value. */
    show: true,
    /** Pull the local avatar (and its stool) back from its seat anchor, away from the table: at 0.7 its head stays below the own fan in both camera presets. */
    back: { value: 0.7, min: 0, max: 1.5 },
    /** Lower it below the floor line (only head and shoulders stay in frame). */
    drop: { value: 0, min: 0, max: 1 },
    /** Its scale, multiplied into the seat's own. */
    scale: { value: 1, min: 0.5, max: 1.2 },
  },
  crowdedCollapse: {
    /**
     * At a crowded table (seat scale < 1) a collapsed avatar slides this far toward the table, so its chin reaches the
     * rim: (1 − scale) × the 0.71 m to the table edge (assets/m1 avatar notes; forward alone sinks the face into the rim).
     */
    forward: { value: 0.107, min: 0, max: 0.15 },
    /** …and this far up: (1 − scale) × the 0.75 m table height. */
    up: { value: 0.1125, min: 0, max: 0.15 },
    /** Seconds the slide takes, from the start of the collapse. */
    blend: { value: 0.8, min: 0, max: 2 },
  },
} as const;

type Resolve<T> = T extends Knob ? number : T extends boolean ? boolean : { readonly [K in keyof T]: Resolve<T[K]> };
/** The resolved avatar tuning: every knob as its clamped number, every switch as a boolean. */
export type AvatarConfig = Resolve<typeof AVATAR_DEFAULTS>;

/** A knob whose file value was outside its safe range. */
export type AvatarClamp = { readonly path: string; readonly from: number; readonly to: number };
/** `loadAvatarConfig`'s result: the tuning plus what had to be clamped or defaulted (dotted paths). */
export type LoadedAvatarConfig = { readonly config: AvatarConfig; readonly clamped: AvatarClamp[]; readonly defaulted: string[] };

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isKnob = (x: unknown): x is Knob => isDict(x) && finite(x['value']) && finite(x['min']) && finite(x['max']);

/**
 * Validates a parsed avatars.json. Never throws: a missing or malformed entry takes its default (listed
 * in `defaulted`), a value outside its safe range is clamped (listed in `clamped`); a file's own min/max
 * can only narrow the built-in range.
 */
export function loadAvatarConfig(raw: unknown): LoadedAvatarConfig {
  const clamped: AvatarClamp[] = [], defaulted: string[] = [];
  const section = (def: Dict, r: unknown, at: string): Dict => {
    const out: Dict = {}, src = isDict(r) ? r : {};
    for (const [key, d] of Object.entries(def)) {
      const path = at + key, v = src[key];
      if (isKnob(d)) {
        if (!isDict(v) || !finite(v['value'])) { defaulted.push(path); out[key] = d.value; continue; }
        let min = finite(v['min']) ? Math.max(d.min, v['min']) : d.min, max = finite(v['max']) ? Math.min(d.max, v['max']) : d.max;
        if (min > max) { min = d.min; max = d.max; }
        const value = Math.min(max, Math.max(min, v['value']));
        if (value !== v['value']) clamped.push({ path, from: v['value'], to: value });
        out[key] = value;
      } else if (typeof d === 'boolean') {
        if (typeof v === 'boolean') out[key] = v; else { defaulted.push(path); out[key] = d; }
      } else out[key] = section(d as Dict, v, `${path}.`);
    }
    return Object.freeze(out);
  };
  return { config: section(AVATAR_DEFAULTS as unknown as Dict, raw, '') as unknown as AvatarConfig, clamped, defaulted };
}

/** The built-in defaults, resolved: what the avatar layer uses when it is given no config. */
export const DEFAULT_AVATAR_CONFIG: AvatarConfig = loadAvatarConfig(AVATAR_DEFAULTS).config;

/** A spot on the table top: world x / z and the yaw of what stands there. */
export interface TableSpot { x: number; z: number; yaw: number }

/** The point where the ray from the table centre through (x, z) crosses the table rim. */
function rimPoint(x: number, z: number): { x: number; z: number } {
  const { ovalX, ovalZ } = WARUNG_TUNING.table;
  const t = 1 / Math.hypot(x / ovalX, z / ovalZ);
  return { x: x * t, z: z * t };
}

/**
 * Where seat `seat`'s table flair (a glass, a plate) stands: on the table top, `inset` inside the rim,
 * shifted to the avatar's right by `side` — capped at `gapShare` of the distance to the nearest
 * neighbour's rim point, so at a crowded table it lands in the gap between two hands — and turned like
 * the avatar. The local seat (index 0) uses `localSide`: its own fan is wider. Never outside the rim.
 */
export function flairSpot(anchors: readonly SeatAnchor[], seat: number, cfg: AvatarConfig['flair']): TableSpot {
  const a = anchors[seat]!, rim = rimPoint(a.x, a.z);
  let side = seat === 0 ? cfg.localSide : cfg.side;
  if (seat !== 0) {
    for (let i = 1; i < anchors.length; i++) {
      if (i === seat) continue;
      const o = rimPoint(anchors[i]!.x, anchors[i]!.z);
      side = Math.min(side, Math.hypot(o.x - rim.x, o.z - rim.z) * cfg.gapShare);
    }
  }
  // The avatar faces +Z turned by yaw; its right hand is local −X.
  const shifted = rimPoint(rim.x - Math.cos(a.yaw) * side, rim.z + Math.sin(a.yaw) * side);
  const r = Math.hypot(shifted.x, shifted.z), k = Math.max(0, r - cfg.inset) / r;
  return { x: shifted.x * k, z: shifted.z * k, yaw: a.yaw };
}

/**
 * Where an avatar's root goes for a seat anchor: the floor under the stool centre, moved `back` away from
 * the table centre and `drop` below the floor (both 0 for a bot; the local seat's come from the config).
 */
export function avatarRoot(a: SeatAnchor, back = 0, drop = 0): { x: number; y: number; z: number } {
  const d = Math.hypot(a.x, a.z) || 1;
  return { x: a.x + (a.x / d) * back, y: -drop, z: a.z + (a.z / d) * back };
}
