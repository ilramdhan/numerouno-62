// M1-E4-S01 pure layout math: seat anchors (table-arenas.md §2) and camera presets (§3).
// No three.js here, so tests/unit/client/layout.test.ts runs it in Node as-is.
import arenasJson from '../../../data/config/arenas.json';

/** Every tunable of the Warung Kopi scene in one place (table-arenas.md §3 tuning table + lighting note). */
export const WARUNG_TUNING = {
  camera: {
    /** One FOV for portrait and landscape (§3). */
    fov: 40,
    /** Radius of the sphere the camera fits: table oval + seated avatars. Landscape fits it top to bottom. */
    fitRadius: 2.9,
    /** Height of the look target — the table surface. */
    targetY: 0.75,
    landscape: { elevationDeg: 32, targetZ: 0 },
    /**
     * Portrait pushes the target toward the player so the table sits in the upper ~55% (§3 mobile row).
     * It fits side to side, so it carries its own, wider radius: at 9-10 players the 9 and 3 o'clock
     * avatars sit nearer the camera than the table centre and were cut by the screen edge at 2.9.
     * 40° (not §3's 35° starting point): flat cards on the felt read ~12% taller, faces still show.
     */
    portrait: { elevationDeg: 40, targetZ: 1.3, fitRadius: 3.15 },
    /** 0.5, not 0.1: five times the depth precision for 4 mm card stacks seen from 17+ units in portrait. */
    near: 0.5,
    far: 60,
    /** Renderer pixel ratio cap (§3). */
    maxPixelRatio: 1.5,
  },
  seat: {
    /** Seat ring half-extents: anchors sit on this oval, outside the table top. */
    ovalX: 2.9,
    ovalZ: 2.2,
    /** Anchor distance on the ring, 1 = on the rim. */
    radius: 1,
    /** Avatar scale at 9–10 players so nameplates never overlap (§2). */
    crowdedScale: 0.85,
    /** Stool tints cycled per seat (brand palette.json suits + neutrals). */
    /** Elimination desaturate target for stools and avatars (art-bible mist). */
    mist: '#A89F94',
    stoolTints: ['#4EC283', '#D84436', '#F2C230', '#2F7FD0', '#FAF3E7', '#A89F94'] as const,
  },
  table: { ovalX: 2.2, ovalZ: 1.5, height: 0.75 },
  light: {
    /** Low warm sun through the awning (lighting note: near #FFF5E6, no hard key). */
    sun: { color: '#FFF5E6', intensity: 2.4, position: [-5, 3.5, 2.5] as const },
    /** Hemisphere fill: pale cream sky over warm ground (art-bible §5). */
    hemi: { sky: '#FAF3E7', ground: '#F0D48A', intensity: 1.4 },
    /** Soft pale sky tint for the background (lighting note, palette art-bible §3). */
    sky: '#FAF3E7',
    /**
     * Linear fog measured from the camera's own distance to the table: it starts `start` units behind
     * the table centre and is full `depth` units later. Camera-relative so portrait (camera ~2.3x
     * farther) hazes the same backdrop as landscape instead of washing out the table.
     */
    fog: { start: 6, depth: 20 },
    /** Baked lightmap gain. three's MeshBasicMaterial scales a lightmap by 1/π (meshbasic.glsl), which is why
     * the viewer reads darker than the Blender previews; π restores the bake. Tuned against
     * assets/m1/preview/warung_landscape.png. */
    lightMapIntensity: Math.PI,
    /** Renderer tone mapping ('none' keeps the baked colours as authored) and exposure; same tuning target. */
    toneMapping: 'none' as 'none' | 'neutral' | 'aces',
    exposure: 1.0,
  },
} as const;

/** One seat anchor on the table rim. Angles are world-space: +z faces the camera (6 o'clock). */
export interface SeatAnchor {
  x: number;
  z: number;
  /** Facing the table centre, radians around +y. */
  yaw: number;
  /** Avatar scale (0.85 at 9–10 players, else 1). */
  scale: number;
}

// Named clock-hour layouts for small counts (§2: 2p at 12; 3–4p 10/12/2; 5–7p add 9 and 3).
const HOURS: Record<number, readonly number[]> = {
  2: [12],
  3: [10, 2],
  4: [10, 12, 2],
  5: [9, 10, 2, 3],
  6: [9, 10, 12, 2, 3],
};

const anchorAt = (phiDeg: number, scale: number): SeatAnchor => {
  const phi = (phiDeg * Math.PI) / 180;
  const { ovalX, ovalZ, radius } = WARUNG_TUNING.seat;
  const x = Math.sin(phi) * ovalX * radius;
  const z = Math.cos(phi) * ovalZ * radius;
  return { x, z, yaw: Math.atan2(-x, -z), scale };
};

/**
 * Seat anchors for 2–10 players (table-arenas.md §2). Index 0 is always you, at 6 o'clock;
 * opponents spread across the far arc. Throws outside 2–10.
 */
export function seatAnchors(players: number): SeatAnchor[] {
  if (!Number.isInteger(players) || players < 2 || players > 10) {
    throw new RangeError(`players must be 2-10, got ${players}`);
  }
  const scale = players >= 9 ? WARUNG_TUNING.seat.crowdedScale : 1;
  // phi measured from +z (6 o'clock), clockwise on screen; hour h sits at phi = (6 - h) * 30.
  const toPhi = (hour: number): number => (6 - hour) * 30;
  const named = HOURS[players];
  const opponents = named
    ? named.map(h => anchorAt(toPhi(h), scale))
    : // 7–10 players: full arc at ~26° spacing centred on 12 o'clock (§2).
      Array.from({ length: players - 1 }, (_, i) => {
        const c = players - 1;
        return anchorAt(180 - (i - (c - 1) / 2) * 26, scale);
      });
  return [anchorAt(0, 1), ...opponents];
}

/** A camera placement for one aspect ratio. Plain numbers, no three.js types. */
export interface CameraPreset {
  orientation: 'portrait' | 'landscape';
  fov: number;
  elevationDeg: number;
  /** Distance from target: fit-sphere refit, R / (tan(fov/2) * min(1, aspect)) (§3). */
  distance: number;
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
}

/**
 * Camera preset for an aspect ratio (table-arenas.md §3): FOV 40 in both orientations,
 * 32° elevation landscape / 40° portrait, portrait framed wider via the aspect term and its own
 * fit radius. Elevation is fixed per preset, so the camera is always well above the table top.
 */
export function cameraPreset(aspect: number): CameraPreset {
  const c = WARUNG_TUNING.camera;
  const portrait = aspect < 1;
  const o = portrait ? c.portrait : c.landscape;
  const distance = (portrait ? c.portrait.fitRadius : c.fitRadius) / (Math.tan((c.fov * Math.PI) / 360) * Math.min(1, aspect));
  const el = (o.elevationDeg * Math.PI) / 180;
  const target = { x: 0, y: c.targetY, z: o.targetZ };
  return {
    orientation: portrait ? 'portrait' : 'landscape',
    fov: c.fov,
    elevationDeg: o.elevationDeg,
    distance,
    position: { x: 0, y: target.y + distance * Math.sin(el), z: target.z + distance * Math.cos(el) },
    target,
  };
}

// ---- M4-E1-S01 arena registry: data/config/arenas.json (one entry per arena beyond warung, whose tuning is
// WARUNG_TUNING.light). Adding an arena = a JSON entry + its i18n label `arena.<id>` + its files in assets/m4/arenas/<id>/.

/** Lights, sky / fog and bake gain of one arena (WARUNG_TUNING.light's shape). */
export interface ArenaLight {
  sun: { color: string; intensity: number; position: readonly [number, number, number] };
  hemi: { sky: string; ground: string; intensity: number };
  sky: string;
  fog: { start: number; depth: number };
  lightMapIntensity: number;
  toneMapping: 'none' | 'neutral' | 'aces';
  exposure: number;
}
/** A named node of the arena's animated glbs that spins about its local Z (empty at the pivot). Static under reduced motion. */
export interface ArenaSpin { node: string; radPerSec: number }
/** One arena: lights, animated glb file names (in assets/m4/arenas/<id>/) and the nodes they spin. */
/** Sinusoidal sway of a named node about one local axis (kites, kentongan, smoke), plus an optional Y bob in metres. Held at rest under reduced motion. */
export interface ArenaSway { node: string; axis: 'x' | 'y' | 'z'; amplitudeDeg: number; periodSec: number; bobM?: number; phaseDeg?: number }
export interface ArenaTuning { light: ArenaLight; animated: readonly string[]; spin: readonly ArenaSpin[]; sway: readonly ArenaSway[] }

/**
 * Validates a parsed arenas.json into id → tuning, warung (from WARUNG_TUNING) first. Throws on a malformed entry,
 * naming its path: the file ships in the bundle, so a bad edit must fail the unit test, not render a black arena.
 */
export function loadArenas(raw: unknown): Map<string, ArenaTuning> {
  const out = new Map<string, ArenaTuning>([['warung', { light: WARUNG_TUNING.light, animated: [], spin: [], sway: [] }]]);
  const need = (ok: unknown, at: string): void => { if (!ok) throw new Error(`arenas.json: bad ${at}`); };
  const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const n = (v: unknown, min = -Infinity): boolean => typeof v === 'number' && Number.isFinite(v) && v >= min;
  const hex = (v: unknown): boolean => typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
  need(isObj(raw), 'root');
  for (const [id, e] of Object.entries(raw as Record<string, any>)) {
    if (id.startsWith('_')) continue; // _doc
    need(/^[a-z]+$/.test(id) && !out.has(id), `or duplicate id "${id}"`);
    const L = e?.light, at = (k: string): string => `${id}.${k}`;
    need(isObj(L) && isObj(L.sun) && isObj(L.hemi) && isObj(L.fog), at('light'));
    for (const k of ['sky', 'sun.color', 'hemi.sky', 'hemi.ground']) need(hex(k.split('.').reduce((o, p) => o[p], L)), at(`light.${k}`));
    need(n(L.sun.intensity, 0), at('light.sun.intensity'));
    need(n(L.hemi.intensity, 0), at('light.hemi.intensity'));
    need(Array.isArray(L.sun.position) && L.sun.position.length === 3 && L.sun.position.every((v: unknown) => n(v)), at('light.sun.position'));
    need(n(L.fog.start) && n(L.fog.depth, 0.001), at('light.fog'));
    need(n(L.lightMapIntensity, 0) && n(L.exposure, 0), at('light.lightMapIntensity/exposure'));
    need(['none', 'neutral', 'aces'].includes(L.toneMapping), at('light.toneMapping'));
    const animated = e.animated ?? [], spin = e.spin ?? [], sway = e.sway ?? [];
    need(Array.isArray(animated) && animated.every((f: unknown) => typeof f === 'string' && /^[a-z_]+\.glb$/.test(f)), at('animated'));
    need(Array.isArray(spin) && spin.every((sp: any) => typeof sp?.node === 'string' && sp.node && n(sp.radPerSec)), at('spin'));
    need(Array.isArray(sway) && sway.every((w: any) => typeof w?.node === 'string' && w.node && ['x', 'y', 'z'].includes(w.axis) && n(w.amplitudeDeg, 0) && w.amplitudeDeg <= 45
      && n(w.periodSec, 0.1) && (w.bobM === undefined || (n(w.bobM, 0) && w.bobM < 0.1)) && (w.phaseDeg === undefined || n(w.phaseDeg))), at('sway'));
    out.set(id, { light: L as ArenaLight, animated, spin: spin.map(({ node, radPerSec }: ArenaSpin) => ({ node, radPerSec })), sway: sway.map((w: ArenaSway) => ({ ...w })) });
  }
  return out;
}

// ponytail: the runtime trusts the bundled file (cast, no validator in the boot JS, which sits at its 300 KB gz budget);
// tests/unit/client/layout.test.ts runs loadArenas on it, so a bad edit fails CI. Call loadArenas here if arenas ever come from a server.
const ARENA_TUNING = new Map<string, ArenaTuning>([['warung', { light: WARUNG_TUNING.light, animated: [], spin: [], sway: [] }],
  ...Object.entries(arenasJson).filter(([id]) => !id.startsWith('_')).map(([id, e]) => [id, { animated: [], spin: [], sway: [], ...(e as object) } as unknown as ArenaTuning] as const)]);
/** Arena ids, the default (and boot path) first. */
export const ARENAS: readonly string[] = [...ARENA_TUNING.keys()];
export type ArenaId = string;

/** Tuning for an arena id, undefined for anything unknown (untrusted input: settings, ?arena=). */
export function arenaTuning(id: unknown): ArenaTuning | undefined {
  return typeof id === 'string' ? ARENA_TUNING.get(id) : undefined;
}
