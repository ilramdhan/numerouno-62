// M4-E1-S04 avatar tuning: data/config/avatars.json holds every number the avatar layer adds on top of the
// asset pack (blend times, the alternate-idle chance, where the table flair sits, the local seat's own
// avatar) as { value, min, max } knobs or plain switches. This module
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
  seat: {
    /**
     * How far a stool takes its avatar's scale (M4-FX-01): 0 = always full size, 1 = the avatar's own scale. The
     * avatar origin is the floor, so a 0.85-scale avatar (9-10 players) has its hips 15% lower: on a full-size stool
     * they sink into the seat top. At 1 the seat top meets the hips at every scale, with no root lift (the crowded
     * far-lean clips keep their chin-to-rim contact).
     */
    stoolFollow: { value: 1, min: 0, max: 1 },
  },
  heldFan: {
    /** Fan centre in front of the avatar's root, toward the table centre (× the avatar's scale): between the knees and the table rim. */
    forward: { value: 0.34, min: 0.2, max: 0.65 },
    /** Fan centre above the avatar's root (× the avatar's scale): chest height, below the chin. */
    height: { value: 0.88, min: 0.8, max: 1.3 },
    /** Size of a held card against a card on the felt (× the avatar's scale). */
    cardScale: { value: 0.55, min: 0.3, max: 1 },
    /** How far the fan's top leans back toward its holder, radians from upright. */
    tilt: { value: 0.3, min: 0, max: 1.2 },
    /** Pivot below the fan centre (× the held card's size): smaller = a rounder fan. */
    radius: { value: 0.6, min: 0.2, max: 2 },
    /** Angle between two neighbouring cards of a small hand, radians. */
    maxStep: { value: 0.17, min: 0.02, max: 0.4 },
    /** Cap on the whole fan's angle, radians: past it a larger hand overlaps more instead of growing. */
    maxSpread: { value: 1.25, min: 0.3, max: 2.4 },
    /** Most cards one held fan shows (the card layer's instance budget); the HUD carries the exact count. */
    maxCards: { value: 30, min: 4, max: 30 },
    /** Hand size from which the cards also shrink… */
    shrinkFrom: { value: 12, min: 1, max: 30 },
    /** …down to this share of their size at `maxCards`. */
    shrinkTo: { value: 0.85, min: 0.5, max: 1 },
  },
  hold: {
    /** Holding wrist to the holder's left of the fan centre (× the avatar's scale). */
    side: { value: 0.04, min: -0.3, max: 0.3 },
    /** Holding wrist below the fan centre (× the avatar's scale): the base of the fan. */
    drop: { value: 0.14, min: 0, max: 0.4 },
    /** Holding wrist behind the fan centre, toward the holder (× the avatar's scale). */
    back: { value: 0.1, min: -0.1, max: 0.3 },
    /** Elbow hint: how far the elbow points to the holder's left (against 1 down). */
    elbowOut: { value: 0.6, min: 0, max: 2 },
    /** Elbow hint: how far the elbow points away from the table (against 1 down). */
    elbowBack: { value: 0.4, min: -1, max: 2 },
    /** Longest reach as a share of the arm's length: below 1 the elbow never locks straight. */
    stretch: { value: 0.98, min: 0.8, max: 1 },
    /** Seconds for the arm to reach the fan, or to return to the clip's own pose. */
    blend: { value: 0.25, min: 0, max: 1 },
    /** M4-FX-06: keeping the fan out of its holder's body. Lengths × the avatar's scale. */
    clear: {
      /** Smallest gap between the fan and a body ball. */
      distance: { value: 0.01, min: 0, max: 0.2 },
      /** The fan's own size for this test: a ball of this radius around the fan centre. */
      fanRadius: { value: 0.09, min: 0, max: 0.3 },
      /** Farthest the fan is moved off its rest anchor to get clear. */
      maxPush: { value: 0.45, min: 0, max: 0.8 },
      /** Farthest of that toward the table centre: the fan stays on the holder's side of the rim. */
      maxForward: { value: 0.2, min: 0, max: 0.6 },
      /** Farthest the fan centre goes below its rest height: above the thighs. */
      maxDrop: { value: 0.1, min: 0, max: 0.5 },
      /** Fastest the fan moves to and from its cleared place, per second; 0 = at once. */
      speed: { value: 4, min: 0, max: 10 },
      /** Bias added to a ball's outward direction (to the holder's left, up, toward the table): all 0 = straight out of the ball. */
      side: { value: 1.5, min: -2, max: 2 },
      up: { value: 0, min: -2, max: 2 },
      forward: { value: 0, min: -2, max: 2 },
      /** Chest ball: centre above and in front of the upper spine joint, and its radius. */
      chestUp: { value: 0.05, min: -0.3, max: 0.3 },
      chestForward: { value: 0.02, min: -0.3, max: 0.3 },
      chestRadius: { value: 0.17, min: 0, max: 0.4 },
      /** Head ball: centre above and in front of the head joint, and its radius. */
      headUp: { value: 0.2, min: -0.3, max: 0.5 },
      headForward: { value: 0.03, min: -0.3, max: 0.3 },
      headRadius: { value: 0.26, min: 0, max: 0.5 },
    },
    /** Reactions (reactions.json keys) during which the arm lets go and plays the clip's own pose. */
    release: {
      play_card: false, big_draw_played: false, draw_card: false, draw_card_pile: false, big_draw_received: false,
      mercy_eliminated: true, slump: true, eliminator: false, mercy_call: false, win: false, lose: false, timer_low: false,
      emote_laugh: false, emote_cry: false, emote_shock: false, emote_angry: false, emote_taunt_wave: false, emote_thumbs_up: false,
    },
  },
  seat0: {
    /** Whether the local player's own avatar (seen from behind) is built. See the M4-E1-S04 signoff for the evidence behind the value. */
    show: true,
    /** Pull the local avatar (and its stool) back from its seat anchor, away from the table: at 0.7 its head stays below the own fan in both camera presets. */
    back: { value: 0.7, min: 0, max: 1.5 },
    /** Lower it (and its stool) below the floor line. 0 since M4-FX-01: at 1 the head came up through the floor and the stool left on it; seated, it stays below the fan and the table rim in both camera presets. */
    drop: { value: 0, min: 0, max: 1 },
    /** Its scale, multiplied into the seat's own. */
    scale: { value: 1, min: 0.5, max: 1.2 },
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

/** Where one seat's avatar and its stool go: one shared root, so the two can never drift apart. */
export interface SeatPlacement {
  /** The shared root: the floor under the stool centre (below the floor by the local seat's `drop`). */
  x: number; y: number; z: number;
  /** Facing the table centre, radians around +y. */
  yaw: number;
  /** Avatar scale: the seat's own, times the local seat's config scale. */
  scale: number;
  /** Stool scale: full size pulled toward the avatar's scale by `seat.stoolFollow`. */
  stoolScale: number;
}

/**
 * Seat `seat`'s placement for both the avatar layer and the stools (M4-FX-01). The stool sits on the avatar's
 * root — back and down with a shown local avatar (`seat0`) — and takes its scale by `seat.stoolFollow`, so the
 * hips rest on the seat top whatever the seat's scale and a lowered avatar never pokes through a stool left
 * behind. A hidden local avatar (`seat0.show` false) leaves a plain stool on the anchor.
 */
export function seatPlacement(a: SeatAnchor, seat: number, cfg: Pick<AvatarConfig, 'seat' | 'seat0'>): SeatPlacement {
  const own = seat === 0 && cfg.seat0.show ? cfg.seat0 : undefined;
  const scale = a.scale * (own?.scale ?? 1);
  return { ...avatarRoot(a, own?.back, own?.drop), yaw: a.yaw, scale, stoolScale: 1 + (scale - 1) * cfg.seat.stoolFollow };
}
