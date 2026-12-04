// M4-E2-S01 pure camera math (design/assets/table-arenas.md §3 "Camera tuning numbers"; feel studied in
// docs/research/reference-mainwarga62-motion.md, values our own). Action focus is stated as "fit a sphere
// of radius R": the camera keeps its view angle and changes only its look target and distance, moves by
// exponential smoothing (no fixed duration, so any new request can interrupt), holds, then eases back to
// the rest view. No three.js: plain { x, y, z } like `Pose`, so it runs in Node tests as-is.

/** A point or direction in scene units. */
export type Vec3 = { x: number; y: number; z: number };

/** Where the camera is and what it looks at. */
export type CameraView = { position: Vec3; target: Vec3 };

/**
 * One action-focus request: frame the sphere of radius `R` centred on (x, y, z). `yawRate` (rad/s) drifts
 * the camera around the target while the shot holds (elimination drift, win orbit); 0 = still.
 */
export type Shot = { x: number; y: number; z: number; R: number; yawRate: number };

/** The lens the refit needs: vertical FOV in degrees and viewport width / height. */
export type Lens = { readonly fovDeg: number; readonly aspect: number };

/** The events that earn the longer `cam_reaction` hold (table-arenas §3). */
export type ReactionKind = 'elimination' | 'win' | 'bigDraw';

/** The part of a motion profile the director reads (`Profile` from motionConfig.ts satisfies it). */
export type CameraTuning = {
  /** false ⇒ the director is inert: always the rest view (reduced motion). */
  readonly cameraMoves: boolean;
  /** false ⇒ `react` does nothing (cam_reaction disabled). */
  readonly cameraReaction: boolean;
  readonly camera: {
    /** Smoothing rate k toward a shot, 1/s. */
    readonly smoothingK: number;
    /** Smoothing rate k back to the rest view, 1/s. */
    readonly easeBackK: number;
    /** Seconds a plain focus holds after the last request. */
    readonly hold: number;
    /** Seconds a `react` holds. */
    readonly reactionHold: number;
    /** Lowest camera elevation above its target, degrees: never under the table. */
    readonly elevationFloorDeg: number;
    /** Closest a shot may bring the camera to its target, scene units. */
    readonly minDistance: number;
    /** Distance from the rest view (position and target) under which the ease-back snaps and ends. */
    readonly restEpsilon: number;
  };
};

const RAD = Math.PI / 180;

/**
 * Distance at which a sphere of radius `R` fills the shorter screen axis:
 * `R / (tan(fov/2) · min(1, aspect))`. The aspect term backs the camera off in portrait.
 */
export function refitDistance(R: number, fovDeg: number, aspect: number): number {
  return R / (Math.tan((fovDeg * RAD) / 2) * Math.min(1, aspect));
}

/**
 * Exponential smoothing factor for one step: `1 − exp(−dt·k)`. Frame-rate independent: two steps of
 * dt/2 cover exactly what one step of dt covers.
 */
export function smoothingAlpha(dt: number, k: number): number {
  return 1 - Math.exp(-dt * k);
}

/**
 * Elevation floor: if `position` sits lower than `floorDeg` above `target`, swings it up to the floor,
 * keeping its distance and heading. Writes to `out` (default: `position` itself) and returns it.
 */
export function clampElevation(position: Vec3, target: Vec3, floorDeg: number, out: Vec3 = position): Vec3 {
  const dx = position.x - target.x, dy = position.y - target.y, dz = position.z - target.z;
  const flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy), floor = floorDeg * RAD;
  if (d === 0 || Math.atan2(dy, flat) >= floor) { out.x = position.x; out.y = position.y; out.z = position.z; return out; }
  // Straight below the target there is no heading to keep: come up on the +z (player) side.
  const s = flat > 0 ? (d * Math.cos(floor)) / flat : 0;
  out.x = target.x + dx * s;
  out.z = target.z + (flat > 0 ? dz * s : d * Math.cos(floor));
  out.y = target.y + d * Math.sin(floor);
  return out;
}

/** The camera director: a deterministic focus → hold → ease-back state machine. `step(dt)` is its only clock. */
export type CameraDirector = {
  /** Frames `shot` now, replacing any shot in progress, and (re)starts the hold. No-op when `cameraMoves` is off. */
  focus(shot: Shot): void;
  /**
   * `cam_reaction`: like `focus` but with the longer reaction hold. Without `shot` it re-frames the last
   * one. No-op when `cameraMoves` or `cameraReaction` is off.
   */
  react(kind: ReactionKind, shot?: Shot): void;
  /** Replaces the view the director rests on and returns to (resize, orientation change). */
  setRest(view: CameraView): void;
  /** Replaces the lens used by the refit (resize). */
  setLens(lens: Lens): void;
  /** Ends the current hold now and eases back to the rest view (the table is the player's again). No-op at rest. */
  release(): void;
  /** Drops any shot and snaps to the rest view (skip). */
  reset(): void;
  /**
   * Advances by `dt` seconds and returns the view to render. The returned object is reused on every
   * call (no per-frame allocation): copy it if you keep it.
   */
  step(dt: number): CameraView;
  /** `rest` on the rest view · `focus` holding a shot · `return` easing back. */
  readonly state: 'rest' | 'focus' | 'return';
};

/**
 * Creates the camera director for one profile.
 * @param tuning the resolved motion profile (or just its camera part)
 * @param restView the default table view (layout.ts `cameraPreset`); copied
 * @param lens the FOV and aspect the shots are fitted for
 */
export function createCameraDirector(tuning: CameraTuning, restView: CameraView, lens: Lens): CameraDirector {
  const c = tuning.camera;
  const rest: CameraView = { position: { ...restView.position }, target: { ...restView.target } };
  const cur: CameraView = { position: { ...rest.position }, target: { ...rest.target } };
  const goal: Shot = { x: 0, y: 0, z: 0, R: 0, yawRate: 0 };
  let state: CameraDirector['state'] = 'rest', hasShot = false, holdLeft = 0, yaw = 0, fit = lens;
  // The rest view's angle and distance: a shot keeps the angle and never backs off further than this.
  let elevation = 0, azimuth = 0, restDistance = 0;

  const readRest = (): void => {
    const dx = rest.position.x - rest.target.x, dy = rest.position.y - rest.target.y, dz = rest.position.z - rest.target.z;
    restDistance = Math.hypot(dx, dy, dz);
    elevation = Math.atan2(dy, Math.hypot(dx, dz));
    azimuth = Math.atan2(dx, dz);
  };
  readRest();
  const toRest = (): void => {
    cur.position.x = rest.position.x; cur.position.y = rest.position.y; cur.position.z = rest.position.z;
    cur.target.x = rest.target.x; cur.target.y = rest.target.y; cur.target.z = rest.target.z;
  };
  const start = (shot: Shot, hold: number): void => {
    goal.x = shot.x; goal.y = shot.y; goal.z = shot.z; goal.R = shot.R; goal.yawRate = shot.yawRate;
    hasShot = true; holdLeft = hold; yaw = 0; state = 'focus';
  };
  /** Moves `cur` a share `a` of the way to a target point and a camera position. */
  const approach = (a: number, tx: number, ty: number, tz: number, px: number, py: number, pz: number): void => {
    cur.target.x += (tx - cur.target.x) * a; cur.target.y += (ty - cur.target.y) * a; cur.target.z += (tz - cur.target.z) * a;
    cur.position.x += (px - cur.position.x) * a; cur.position.y += (py - cur.position.y) * a; cur.position.z += (pz - cur.position.z) * a;
  };

  return {
    focus(shot) { if (tuning.cameraMoves) start(shot, c.hold); },
    react(_kind, shot) {
      if (!tuning.cameraMoves || !tuning.cameraReaction) return;
      if (shot) start(shot, c.reactionHold);
      else if (hasShot) start(goal, c.reactionHold);
    },
    setRest(view) {
      rest.position.x = view.position.x; rest.position.y = view.position.y; rest.position.z = view.position.z;
      rest.target.x = view.target.x; rest.target.y = view.target.y; rest.target.z = view.target.z;
      readRest();
    },
    setLens(l) { fit = l; },
    release() { if (state === 'focus') { holdLeft = 0; state = 'return'; } },
    reset() { state = 'rest'; hasShot = false; toRest(); },
    step(dt) {
      if (state === 'rest') { toRest(); return cur; }
      let left = dt;
      if (state === 'focus') {
        // Only the part of this step that is still inside the hold moves toward the shot, so the
        // result does not depend on where frame boundaries fall.
        const d = Math.min(left, holdLeft);
        yaw += goal.yawRate * d;
        const el = Math.max(elevation, c.elevationFloorDeg * RAD), az = azimuth + yaw;
        const dist = Math.min(restDistance, Math.max(c.minDistance, refitDistance(goal.R, fit.fovDeg, fit.aspect)));
        const flat = dist * Math.cos(el);
        approach(smoothingAlpha(d, c.smoothingK), goal.x, goal.y, goal.z, goal.x + flat * Math.sin(az), goal.y + dist * Math.sin(el), goal.z + flat * Math.cos(az));
        clampElevation(cur.position, cur.target, c.elevationFloorDeg);
        holdLeft -= d; left -= d;
        if (holdLeft <= 0) state = 'return';
      }
      if (state === 'return' && left > 0) {
        approach(smoothingAlpha(left, c.easeBackK), rest.target.x, rest.target.y, rest.target.z, rest.position.x, rest.position.y, rest.position.z);
        const off = Math.max(
          Math.hypot(cur.position.x - rest.position.x, cur.position.y - rest.position.y, cur.position.z - rest.position.z),
          Math.hypot(cur.target.x - rest.target.x, cur.target.y - rest.target.y, cur.target.z - rest.target.z),
        );
        if (off < c.restEpsilon) { state = 'rest'; toRest(); }
      }
      return cur;
    },
    get state() { return state; },
  };
}
