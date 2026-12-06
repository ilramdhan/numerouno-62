// M4-FX-04 free camera, pure math. The player's view is stored as offsets from the layout preset
// (layout.ts `cameraPreset`): azimuth and elevation offsets, a zoom ratio of the preset distance and a pan
// of the look target on the table plane. Offsets, not absolute coordinates, so an orientation change keeps
// the player's turn and zoom on the new preset, and "reset" is just "all offsets zero". Every limit and speed
// comes from data/config/motion.json `freeCam` (resolved per motion profile; per arena under `arenas`).
// No three.js and no DOM, like cameraMath.ts: the input layer (freeCamInput.ts) feeds it, main.ts hands its
// view to the camera director as the rest view, so action-focus shots still win and then return to it.

import type { CameraView } from './cameraMath';

/** The limits of one arena: how far the player may turn, tilt, zoom and pan away from the preset. */
export type FreeCamLimits = {
  /** Largest azimuth turn either side of the preset, degrees (keeps the camera off the stall/wall side). */
  readonly azimuthRangeDeg: number;
  /** Lowest elevation above the look target, degrees: never at or under the table top / floor. */
  readonly elevationMinDeg: number;
  /** Highest elevation, degrees (90 = straight down). */
  readonly elevationMaxDeg: number;
  /** Closest zoom as a share of the preset distance. */
  readonly zoomInRatio: number;
  /** Farthest zoom as a share of the preset distance. */
  readonly zoomOutRatio: number;
  /** Largest distance of the look target from the preset target on the table plane, scene units. */
  readonly panRadius: number;
};

/** Speeds and feel of the free camera (`Profile['freeCam']` without its `arenas` table satisfies it). */
export type FreeCamTuning = {
  /** Orbit per dragged pixel, degrees. */
  readonly orbitDegPerPx: number;
  /** Pan per dragged pixel, as a share of the current distance. */
  readonly panPerPx: number;
  /** Zoom per wheel delta pixel: distance × exp(deltaY · wheelZoom). */
  readonly wheelZoom: number;
  /** Keyboard orbit speed, degrees per second. */
  readonly keyOrbitDegPerSec: number;
  /** Keyboard zoom speed: distance × exp(±keyZoomPerSec · dt). */
  readonly keyZoomPerSec: number;
  /** Smoothing rate toward the asked view, 1/s. 0 = snap (no glide: the reduced profile). */
  readonly dampingK: number;
  /** Pointer travel, CSS px, under which a press is a tap (select a card), not a drag. */
  readonly tapPx: number;
  /** Offset size under which the view counts as the preset (degrees, zoom ratio and scene units alike). */
  readonly viewEpsilon: number;
};

/** The free camera of one table. All methods allocate nothing. */
export type FreeCam = {
  /** Turns by `dAzDeg` (positive = camera moves counter-clockwise seen from above) and tilts by `dElDeg` (positive = higher). */
  orbit(dAzDeg: number, dElDeg: number): void;
  /** Orbit from a pointer drag of (dx, dy) CSS px: drag right turns the table right, drag down looks more from above. */
  orbitPx(dx: number, dy: number): void;
  /** Pan from a pointer drag of (dx, dy) CSS px: the table follows the pointer (grab feel). */
  panPx(dx: number, dy: number): void;
  /** Multiplies the distance by `factor` (> 1 zooms out), within the zoom limits. */
  zoom(factor: number): void;
  /** Back to the preset: glides with `dampingK`, snaps when it is 0. */
  reset(): void;
  /** Replaces the preset (resize, orientation change); the player's offsets are kept and re-clamped. */
  setPreset(view: CameraView): void;
  /** Replaces the limits (arena change); the offsets are re-clamped. */
  setLimits(limits: FreeCamLimits): void;
  /** Replaces the speeds (a new match picked another motion profile). */
  setTuning(tuning: FreeCamTuning): void;
  /** Advances the glide by `dt` seconds and returns the view. The object is reused: copy it to keep it. */
  step(dt: number): CameraView;
  /** True while the asked view is not the preset (the reset button shows). */
  readonly changed: boolean;
  /** The speeds in use. */
  readonly tuning: FreeCamTuning;
};

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Offsets from the preset: azimuth and elevation in radians, zoom as a ratio, pan in scene units. */
type Offsets = { az: number; el: number; zoom: number; px: number; pz: number };

/**
 * Creates the free camera.
 * @param tuning speeds and feel (motion profile `freeCam`)
 * @param limits the arena's limits (motion profile `freeCam.arenas.<id>`)
 * @param preset the layout preset for the window (copied)
 */
export function createFreeCam(tuning: FreeCamTuning, limits: FreeCamLimits, preset: CameraView): FreeCam {
  let t = tuning, lim = limits;
  const goal: Offsets = { az: 0, el: 0, zoom: 1, px: 0, pz: 0 }, cur: Offsets = { az: 0, el: 0, zoom: 1, px: 0, pz: 0 };
  const view: CameraView = { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 } };
  const pre = { tx: 0, ty: 0, tz: 0, az: 0, el: 0, dist: 1 };

  const readPreset = (v: CameraView): void => {
    pre.tx = v.target.x; pre.ty = v.target.y; pre.tz = v.target.z;
    const dx = v.position.x - v.target.x, dy = v.position.y - v.target.y, dz = v.position.z - v.target.z;
    pre.dist = Math.hypot(dx, dy, dz) || 1;
    pre.el = Math.atan2(dy, Math.hypot(dx, dz));
    pre.az = Math.atan2(dx, dz);
  };
  /** Pulls `o` back inside the limits. Every range always holds 0 offset, so the preset itself is never clamped. */
  const clampOffsets = (o: Offsets): void => {
    const az = lim.azimuthRangeDeg * RAD;
    o.az = clamp(o.az, -az, az);
    o.el = clamp(o.el, Math.min(0, lim.elevationMinDeg * RAD - pre.el), Math.max(0, lim.elevationMaxDeg * RAD - pre.el));
    o.zoom = clamp(o.zoom, Math.min(1, lim.zoomInRatio), Math.max(1, lim.zoomOutRatio));
    const r = Math.hypot(o.px, o.pz);
    if (r > lim.panRadius) { const s = lim.panRadius / r; o.px *= s; o.pz *= s; }
  };
  const copy = (from: Offsets, to: Offsets): void => { to.az = from.az; to.el = from.el; to.zoom = from.zoom; to.px = from.px; to.pz = from.pz; };
  readPreset(preset);

  const cam: FreeCam = {
    orbit(dAzDeg, dElDeg) { goal.az += dAzDeg * RAD; goal.el += dElDeg * RAD; clampOffsets(goal); },
    orbitPx(dx, dy) { cam.orbit(-dx * t.orbitDegPerPx, dy * t.orbitDegPerPx); },
    panPx(dx, dy) {
      // Screen right and screen forward on the table plane, for the asked azimuth.
      const az = pre.az + goal.az, k = t.panPerPx * pre.dist * goal.zoom;
      const rx = Math.cos(az), rz = -Math.sin(az), fx = -Math.sin(az), fz = -Math.cos(az);
      goal.px += -rx * dx * k + fx * dy * k;
      goal.pz += -rz * dx * k + fz * dy * k;
      clampOffsets(goal);
    },
    zoom(factor) { if (factor > 0 && Number.isFinite(factor)) { goal.zoom *= factor; clampOffsets(goal); } },
    reset() { goal.az = 0; goal.el = 0; goal.zoom = 1; goal.px = 0; goal.pz = 0; if (t.dampingK <= 0) copy(goal, cur); },
    setPreset(v) { readPreset(v); clampOffsets(goal); clampOffsets(cur); },
    setLimits(l) { lim = l; clampOffsets(goal); clampOffsets(cur); },
    setTuning(n) { t = n; },
    step(dt) {
      if (t.dampingK <= 0) copy(goal, cur);
      else {
        const a = 1 - Math.exp(-dt * t.dampingK); // cameraMath's smoothingAlpha, inlined so this chunk shares no code with the boot chunk
        cur.az += (goal.az - cur.az) * a; cur.el += (goal.el - cur.el) * a; cur.zoom += (goal.zoom - cur.zoom) * a;
        cur.px += (goal.px - cur.px) * a; cur.pz += (goal.pz - cur.pz) * a;
        if (Math.max(Math.abs(goal.az - cur.az), Math.abs(goal.el - cur.el), Math.abs(goal.zoom - cur.zoom), Math.abs(goal.px - cur.px), Math.abs(goal.pz - cur.pz)) < 1e-5) copy(goal, cur);
      }
      const az = pre.az + cur.az, el = pre.el + cur.el, d = pre.dist * cur.zoom, flat = d * Math.cos(el);
      view.target.x = pre.tx + cur.px; view.target.y = pre.ty; view.target.z = pre.tz + cur.pz;
      view.position.x = view.target.x + flat * Math.sin(az);
      view.position.y = view.target.y + d * Math.sin(el);
      view.position.z = view.target.z + flat * Math.cos(az);
      return view;
    },
    get tuning() { return t; },
    get changed() {
      const e = t.viewEpsilon;
      return Math.abs(goal.az) > e * RAD || Math.abs(goal.el) > e * RAD || Math.abs(goal.zoom - 1) > e || Math.hypot(goal.px, goal.pz) > e;
    },
  };
  return cam;
}
