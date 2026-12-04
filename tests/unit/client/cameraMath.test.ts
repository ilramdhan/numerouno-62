// M4-E2-S01 pure camera math (table-arenas.md §3 "Camera tuning numbers"): fit-sphere refit,
// exponential smoothing, elevation floor and the focus → hold → ease-back director.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/motion.json';
import { clampElevation, createCameraDirector, refitDistance, smoothingAlpha, type CameraView, type Shot, type Vec3 } from '../../../src/client/scene/cameraMath';
import { loadMotion, profile } from '../../../src/client/scene/motionConfig';

const motion = loadMotion(shipped).motion;
const NORMAL = profile(motion, 'normal'), REDUCED = profile(motion, 'reduced');
const FOV = 40, LANDSCAPE = 16 / 9, PORTRAIT = 430 / 932;
const LENS = { fovDeg: FOV, aspect: LANDSCAPE };
/** A 32° landscape rest view of the table centre, 7.97 away (the layout.ts preset shape). */
const REST: CameraView = { position: { x: 0, y: 0.75 + 7.9677 * Math.sin(32 * Math.PI / 180), z: 7.9677 * Math.cos(32 * Math.PI / 180) }, target: { x: 0, y: 0.75, z: 0 } };
const SEAT: Shot = { x: -2.5, y: 1.1, z: -1.1, R: 1.5, yawRate: 0 };
const PILE: Shot = { x: 0.22, y: 0.775, z: -0.05, R: 2, yawRate: 0 };
const STEP = 1 / 60;

const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const elevationDeg = (v: CameraView) => Math.asin((v.position.y - v.target.y) / dist(v.position, v.target)) * 180 / Math.PI;
const azimuth = (v: CameraView) => Math.atan2(v.position.x - v.target.x, v.position.z - v.target.z);
const copy = (v: CameraView): CameraView => ({ position: { ...v.position }, target: { ...v.target } });
const run = (d: ReturnType<typeof createCameraDirector>, seconds: number, dt = STEP): CameraView => {
  let v = d.step(0);
  for (let i = 0; i < Math.round(seconds / dt); i++) v = d.step(dt);
  return copy(v);
};

describe('refitDistance', () => {
  it('fits a sphere in landscape 16:9 by the vertical FOV alone', () => {
    expect(refitDistance(2.9, FOV, LANDSCAPE)).toBeCloseTo(7.96768, 4); // 2.9 / tan(20°) = 2.9 / 0.36397022
    expect(refitDistance(1.5, FOV, LANDSCAPE)).toBeCloseTo(4.12122, 4);
  });
  it('backs off by the aspect term in portrait 430×932', () => {
    expect(refitDistance(2.9, FOV, PORTRAIT)).toBeCloseTo(17.26949, 4); // 7.96768 / (430 / 932)
    expect(refitDistance(1.5, FOV, PORTRAIT)).toBeCloseTo(8.9325, 4);
  });
});

describe('smoothingAlpha', () => {
  it('is 1 − exp(−dt·k)', () => {
    expect(smoothingAlpha(0, 4.5)).toBe(0);
    expect(smoothingAlpha(0.1, 4.5)).toBeCloseTo(1 - Math.exp(-0.45), 12);
  });
  it('is frame-rate independent: two half steps cover what one full step covers', () => {
    for (const k of [4.5, 7]) {
      const full = smoothingAlpha(1 / 30, k), half = smoothingAlpha(1 / 60, k);
      expect(1 - (1 - half) ** 2).toBeCloseTo(full, 12);
    }
  });
});

describe('clampElevation', () => {
  it('lifts a camera below the floor up to it, keeping distance and heading', () => {
    const target = { x: 0, y: 0.75, z: 0 }, low = { x: 3, y: 0.2, z: 4 };
    const d0 = dist(low, target), az0 = Math.atan2(low.x, low.z);
    const out = clampElevation(low, target, 13, { x: 0, y: 0, z: 0 });
    expect(elevationDeg({ position: out, target })).toBeCloseTo(13, 9);
    expect(dist(out, target)).toBeCloseTo(d0, 9);
    expect(Math.atan2(out.x, out.z)).toBeCloseTo(az0, 9);
  });
  it('leaves a camera above the floor alone', () => {
    const out = clampElevation(REST.position, REST.target, 13, { x: 0, y: 0, z: 0 });
    expect(out).toEqual(REST.position);
  });
});

describe('createCameraDirector', () => {
  it('rests on the rest view until asked', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    expect(run(d, 1)).toEqual(REST);
    expect(d.state).toBe('rest');
  });

  it('focus refits to the shot: same view angle, new target, refit distance', () => {
    const d = createCameraDirector({ ...NORMAL, camera: { ...NORMAL.camera, hold: 1.2 } }, REST, LENS);
    d.focus(PILE);
    for (let i = 0; i < 20; i++) { run(d, 0.25); d.focus(PILE); } // keep asking: the hold restarts, the view settles
    const v = run(d, 0.25);
    expect(dist(v.target, PILE)).toBeLessThan(1e-3);
    expect(dist(v.position, v.target)).toBeCloseTo(refitDistance(PILE.R, FOV, LANDSCAPE), 2);
    expect(elevationDeg(v)).toBeCloseTo(32, 2);
    expect(azimuth(v)).toBeCloseTo(0, 3);
  });

  it('holds after the last request, then eases back to the rest view exactly', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    d.focus(SEAT);
    run(d, NORMAL.camera.hold - 2 * STEP);
    expect(d.state).toBe('focus');
    const away = run(d, 4 * STEP);
    expect(d.state).toBe('return');
    expect(dist(away.target, REST.target)).toBeGreaterThan(0.5);
    expect(run(d, 6)).toEqual(REST);
    expect(d.state).toBe('rest');
  });

  it('is interruptible: a new focus retargets at once and restarts the hold', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    d.focus(SEAT);
    const a = run(d, 0.5);
    expect(a.target.x).toBeLessThan(-1); // heading for the seat on the left
    d.focus(PILE);
    const b = run(d, 0.5);
    expect(d.state).toBe('focus'); // 1.0 s after the first request, 0.5 s after the last
    expect(b.target.x).toBeGreaterThan(a.target.x); // already heading for the pile
    run(d, NORMAL.camera.hold);
    expect(d.state).toBe('return');
  });

  it('release() ends a hold early and eases back to rest; it is a no-op at rest', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    d.release();
    expect(d.state).toBe('rest');
    d.react('elimination', SEAT);
    const held = run(d, 0.2);
    expect(d.state).toBe('focus');
    d.release();
    expect(d.state).toBe('return');
    const back = run(d, 0.2);
    expect(dist(back.target, REST.target)).toBeLessThan(dist(held.target, REST.target)); // eased, not snapped
    expect(dist(back.target, REST.target)).toBeGreaterThan(0);
    run(d, 4);
    expect(d.state).toBe('rest');
  });

  it('moves the same whatever the frame rate', () => {
    const at = (dt: number) => { const d = createCameraDirector(NORMAL, REST, LENS); d.focus(SEAT); return run(d, 1.5, dt); };
    const a = at(1 / 30), b = at(1 / 60), c = at(1 / 120);
    for (const v of [b, c]) {
      expect(dist(v.position, a.position)).toBeLessThan(1e-9);
      expect(dist(v.target, a.target)).toBeLessThan(1e-9);
    }
  });

  it('never drops under the elevation floor, even from a low rest view', () => {
    const lowRest: CameraView = { position: { x: 0, y: 0.75 + 8 * Math.sin(5 * Math.PI / 180), z: 8 * Math.cos(5 * Math.PI / 180) }, target: { x: 0, y: 0.75, z: 0 } };
    const d = createCameraDirector(NORMAL, lowRest, LENS);
    d.focus(SEAT);
    for (let i = 0; i < 240; i++) {
      const v = d.step(STEP);
      if (d.state === 'focus') expect(elevationDeg(v)).toBeGreaterThanOrEqual(NORMAL.camera.elevationFloorDeg - 1e-6);
      expect(v.position.y).toBeGreaterThan(v.target.y);
    }
  });

  it('keeps a close-up outside the minimum distance and a wide shot inside the rest distance', () => {
    const settle = (R: number) => { const d = createCameraDirector({ ...NORMAL, camera: { ...NORMAL.camera, hold: 1.2 } }, REST, LENS); for (let i = 0; i < 30; i++) { d.focus({ ...PILE, R }); run(d, 0.25); } const v = run(d, 0); return dist(v.position, v.target); };
    expect(settle(0.01)).toBeCloseTo(NORMAL.camera.minDistance, 2);
    expect(settle(50)).toBeCloseTo(dist(REST.position, REST.target), 2);
  });

  it('react holds longer than a plain focus (cam_reaction)', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    d.react('elimination', SEAT);
    run(d, NORMAL.camera.hold + 0.2);
    expect(d.state).toBe('focus');
    run(d, NORMAL.camera.reactionHold);
    expect(d.state).not.toBe('focus');
  });

  it('a shot with a yaw rate drifts around its target at that rate, elevation kept', () => {
    const d = createCameraDirector({ ...NORMAL, camera: { ...NORMAL.camera, reactionHold: 2.5 } }, REST, LENS);
    const rate = 0.12;
    d.react('elimination', { ...SEAT, yawRate: rate });
    const a = run(d, 1.5), b = run(d, 0.5);
    expect(azimuth(b) - azimuth(a)).toBeCloseTo(rate * 0.5, 2);
    expect(elevationDeg(b)).toBeCloseTo(32, 1);
  });

  it('setRest moves the view it rests on and returns to', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    const moved: CameraView = { position: { x: 0, y: 9, z: 12 }, target: { x: 0, y: 0.75, z: 1.25 } };
    d.setRest(moved);
    expect(run(d, 0)).toEqual(moved);
    d.focus(PILE);
    expect(run(d, 10)).toEqual(moved);
  });

  it('reset drops the shot and snaps to rest (skip)', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    d.focus(SEAT); run(d, 0.4); d.reset();
    expect(run(d, 0)).toEqual(REST);
    expect(d.state).toBe('rest');
  });

  it('is inert under reduced motion: focus and react do nothing, the view is always the rest view', () => {
    const d = createCameraDirector(REDUCED, REST, LENS);
    d.focus(SEAT); d.react('win', SEAT);
    for (let i = 0; i < 60; i++) expect(d.step(STEP)).toEqual(REST);
    expect(d.state).toBe('rest');
  });

  it('react is a no-op when only cam_reaction is off', () => {
    const d = createCameraDirector({ ...NORMAL, cameraReaction: false }, REST, LENS);
    d.react('bigDraw', SEAT);
    expect(run(d, 0.5)).toEqual(REST);
    d.focus(SEAT);
    expect(dist(run(d, 0.5).target, REST.target)).toBeGreaterThan(0.1);
  });

  it('allocates nothing per step: the same view object comes back', () => {
    const d = createCameraDirector(NORMAL, REST, LENS);
    const a = d.step(STEP);
    d.focus(SEAT);
    expect(d.step(STEP)).toBe(a);
  });
});
