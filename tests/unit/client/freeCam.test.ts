// M4-FX-04 free camera (scene/freeCam.ts): orbit / pan / zoom clamps from data/config/motion.json `freeCam`,
// reset, the reduced-motion snap, and the camera director resting on (and returning to) the player's view.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/motion.json';
import { createCameraDirector, type CameraView, type Shot, type Vec3 } from '../../../src/client/scene/cameraMath';
import { createFreeCam, type FreeCamLimits } from '../../../src/client/scene/freeCam';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';
import { cameraPreset } from '../../../src/client/scene/layout';

const motion = loadMotion(shipped).motion;
const NORMAL = profile(motion, 'normal'), REDUCED = profile(motion, 'reduced');
const ARENAS = ['warung', 'pasarmalam', 'rooftop', 'posronda'] as const;
const LIMITS: FreeCamLimits = NORMAL.freeCam.arenas.warung;
const LAND = cameraPreset(16 / 9), PORT = cameraPreset(9 / 16);
const PRESET: CameraView = { position: LAND.position, target: LAND.target };
const PORTRAIT: CameraView = { position: PORT.position, target: PORT.target };
const STEP = 1 / 60, SETTLE_S = 3, BIG_PX = 10_000, BIG_ZOOM = 100;
const PILE: Shot = { x: 0.22, y: 0.775, z: -0.05, R: 2, yawRate: 0 };

const RAD = Math.PI / 180;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const elevationDeg = (v: CameraView) => Math.asin((v.position.y - v.target.y) / dist(v.position, v.target)) / RAD;
const azimuthDeg = (v: CameraView) => Math.atan2(v.position.x - v.target.x, v.position.z - v.target.z) / RAD;
const flat = (v: CameraView) => Math.hypot(v.target.x - PRESET.target.x, v.target.z - PRESET.target.z);
const copy = (v: CameraView): CameraView => ({ position: { ...v.position }, target: { ...v.target } });
const settle = (cam: ReturnType<typeof createFreeCam>, seconds = SETTLE_S): CameraView => {
  let v = cam.step(0);
  for (let i = 0; i < Math.round(seconds / STEP); i++) v = cam.step(STEP);
  return copy(v);
};
const near = (a: CameraView, b: CameraView, digits = 6) => {
  for (const k of ['x', 'y', 'z'] as const) { expect(a.position[k]).toBeCloseTo(b.position[k], digits); expect(a.target[k]).toBeCloseTo(b.target[k], digits); }
};

describe('motion.json freeCam', () => {
  it('ships limits for every arena, and the reduced profile has no glide', () => {
    for (const a of ARENAS) {
      const l = NORMAL.freeCam.arenas[a];
      expect(l.elevationMinDeg).toBeLessThan(l.elevationMaxDeg);
      expect(l.zoomInRatio).toBeLessThanOrEqual(1);
      expect(l.zoomOutRatio).toBeGreaterThanOrEqual(1);
    }
    expect(NORMAL.freeCam.dampingK).toBeGreaterThan(0);
    expect(REDUCED.freeCam.dampingK).toBe(0);
  });
});

describe('createFreeCam', () => {
  it('starts on the preset and is unchanged', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    near(settle(cam), PRESET);
    expect(cam.changed).toBe(false);
  });

  it('clamps the elevation to the arena range: never under the floor, never past top-down', () => {
    for (const a of ARENAS) {
      const l = NORMAL.freeCam.arenas[a], cam = createFreeCam(NORMAL.freeCam, l, PRESET);
      cam.orbitPx(0, -BIG_PX); // drag up: lower
      const low = settle(cam);
      expect(elevationDeg(low)).toBeCloseTo(l.elevationMinDeg, 4);
      expect(low.position.y).toBeGreaterThan(low.target.y);
      cam.orbitPx(0, BIG_PX);
      expect(elevationDeg(settle(cam))).toBeCloseTo(l.elevationMaxDeg, 4);
    }
  });

  it('clamps the azimuth to ± azimuthRangeDeg around the preset', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.orbitPx(BIG_PX, 0);
    expect(azimuthDeg(settle(cam))).toBeCloseTo(-LIMITS.azimuthRangeDeg, 4);
    cam.orbitPx(-2 * BIG_PX, 0);
    expect(azimuthDeg(settle(cam))).toBeCloseTo(LIMITS.azimuthRangeDeg, 4);
  });

  it('clamps the zoom to [zoomInRatio, zoomOutRatio] × the preset distance, in each orientation', () => {
    for (const p of [LAND, PORT]) {
      const view: CameraView = { position: p.position, target: p.target }, cam = createFreeCam(NORMAL.freeCam, LIMITS, view);
      cam.zoom(1 / BIG_ZOOM);
      let v = settle(cam);
      expect(dist(v.position, v.target)).toBeCloseTo(p.distance * LIMITS.zoomInRatio, 4);
      cam.zoom(BIG_ZOOM);
      v = settle(cam);
      expect(dist(v.position, v.target)).toBeCloseTo(p.distance * LIMITS.zoomOutRatio, 4);
      expect(cam.changed).toBe(true);
    }
  });

  it('ignores a zero, negative or non-finite zoom factor', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    for (const f of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) cam.zoom(f);
    expect(cam.changed).toBe(false);
  });

  it('keeps the pan inside panRadius of the preset target, on the table plane', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.panPx(BIG_PX, BIG_PX);
    const v = settle(cam);
    expect(flat(v)).toBeCloseTo(LIMITS.panRadius, 4);
    expect(v.target.y).toBeCloseTo(PRESET.target.y, 9);
  });

  it('pans with grab feel: a drag to the right moves the target to screen left (−x at the preset)', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.panPx(10, 0);
    expect(settle(cam).target.x).toBeLessThan(PRESET.target.x);
  });

  it('glides toward the asked view with dampingK (not there after one step), then arrives', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.orbit(LIMITS.azimuthRangeDeg / 2, 0);
    const first = copy(cam.step(STEP));
    expect(Math.abs(azimuthDeg(first))).toBeLessThan(LIMITS.azimuthRangeDeg / 2);
    expect(azimuthDeg(settle(cam))).toBeCloseTo(LIMITS.azimuthRangeDeg / 2, 4);
  });

  it('reduced profile: no glide (one step lands on the asked view) and reset snaps at once', () => {
    const cam = createFreeCam(REDUCED.freeCam, LIMITS, PRESET);
    cam.orbit(LIMITS.azimuthRangeDeg / 2, 0);
    expect(azimuthDeg(cam.step(STEP))).toBeCloseTo(LIMITS.azimuthRangeDeg / 2, 6);
    cam.reset();
    expect(cam.changed).toBe(false);
    near(copy(cam.step(0)), PRESET);
  });

  it('reset returns to the preset and clears `changed`', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.orbitPx(40, 20); cam.panPx(30, 10); cam.zoom(0.8);
    settle(cam);
    expect(cam.changed).toBe(true);
    cam.reset();
    expect(cam.changed).toBe(false);
    near(settle(cam), PRESET, 4);
  });

  it('keeps the player offsets over an orientation change (setPreset)', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.orbit(LIMITS.azimuthRangeDeg / 2, 0);
    settle(cam);
    cam.setPreset(PORTRAIT);
    const v = settle(cam);
    expect(azimuthDeg(v)).toBeCloseTo(LIMITS.azimuthRangeDeg / 2, 4);
    expect(dist(v.position, v.target)).toBeCloseTo(PORT.distance, 4);
  });

  it('re-clamps on an arena change (setLimits), and never clamps the preset itself', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    cam.orbit(LIMITS.azimuthRangeDeg, 0);
    settle(cam);
    const tight: FreeCamLimits = { ...LIMITS, azimuthRangeDeg: LIMITS.azimuthRangeDeg / 2, elevationMinDeg: LAND.elevationDeg + LIMITS.elevationMinDeg };
    cam.setLimits(tight);
    const v = settle(cam);
    expect(azimuthDeg(v)).toBeCloseTo(tight.azimuthRangeDeg, 4);
    expect(elevationDeg(v)).toBeCloseTo(LAND.elevationDeg, 4); // the floor is above the preset: the preset still holds
  });
});

describe('free camera under the camera director', () => {
  it('an action-focus shot wins while active, then the director returns to the player view, not the preset', () => {
    const cam = createFreeCam(NORMAL.freeCam, LIMITS, PRESET);
    const director = createCameraDirector(NORMAL, PRESET, { fovDeg: LAND.fov, aspect: 16 / 9 });
    cam.orbit(LIMITS.azimuthRangeDeg / 2, 0); cam.zoom(LIMITS.zoomOutRatio);
    const user = settle(cam);
    const frame = (): CameraView => { director.setRest(cam.step(STEP)); return copy(director.step(STEP)); };
    for (let i = 0; i < Math.round(SETTLE_S / STEP); i++) frame();
    director.focus(PILE);
    let v = frame();
    for (let i = 0; i < Math.round(NORMAL.camera.hold / STEP) - 2; i++) v = frame();
    expect(director.state).toBe('focus');
    expect(dist(v.target, { x: PILE.x, y: PILE.y, z: PILE.z })).toBeLessThan(dist(user.target, { x: PILE.x, y: PILE.y, z: PILE.z }));
    for (let i = 0; i < Math.round(SETTLE_S / STEP) * 2; i++) v = frame();
    expect(director.state).toBe('rest');
    near(v, user, 4);
    expect(dist(v.position, PRESET.position)).toBeGreaterThan(1);
  });

  it('reduced profile: the director is inert and shows the player view as is', () => {
    const cam = createFreeCam(REDUCED.freeCam, LIMITS, PRESET);
    const director = createCameraDirector(REDUCED, PRESET, { fovDeg: LAND.fov, aspect: 16 / 9 });
    cam.orbit(LIMITS.azimuthRangeDeg / 2, 0);
    director.focus(PILE);
    director.setRest(cam.step(STEP));
    near(copy(director.step(STEP)), copy(cam.step(0)));
  });
});
