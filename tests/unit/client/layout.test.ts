// M1-E4-S01: seat anchors (table-arenas.md §2) and camera presets (§3). Pure math, no three.js.
import { describe, expect, it } from 'vitest';
import { cameraPreset, seatAnchors, WARUNG_TUNING as T } from '../../../src/client/scene/layout';

const deg = (rad: number) => (rad * 180) / Math.PI;
// Clock hour of an anchor as seen on screen: 12 at the far side (−z), 3 screen-right (+x),
// 6 toward the camera (+z). Derived from the un-ovaled direction (x/ovalX, z/ovalZ).
const hourOf = (a: { x: number; z: number }) => {
  const phi = deg(Math.atan2(a.x / T.seat.ovalX, a.z / T.seat.ovalZ)); // 0° = +z = 6 o'clock
  return (((6 - phi / 30) % 12) + 12) % 12 || 12;
};

describe('seatAnchors (§2 poker arc)', () => {
  it('rejects player counts outside 2–10', () => {
    expect(() => seatAnchors(1)).toThrow();
    expect(() => seatAnchors(11)).toThrow();
  });

  it('seat 0 (you) is always at 6 o\'clock', () => {
    for (let n = 2; n <= 10; n++) expect(hourOf(seatAnchors(n)[0]!)).toBeCloseTo(6, 5);
  });

  it('2p: the one opponent sits at 12', () => {
    expect(hourOf(seatAnchors(2)[1]!)).toBeCloseTo(12, 5);
  });

  it('4p: opponents at 10 / 12 / 2', () => {
    const hours = seatAnchors(4).slice(1).map(hourOf);
    expect(hours[0]).toBeCloseTo(10, 5);
    expect(hours[1]).toBeCloseTo(12, 5);
    expect(hours[2]).toBeCloseTo(2, 5);
  });

  it('10p: full arc inside 8→4, even spacing ≈26°, no seat at your end', () => {
    const opp = seatAnchors(10).slice(1);
    // Un-oval before measuring, as hourOf does: spacing is even on the seating circle.
    const angles = opp.map(a => deg(Math.atan2(a.x / T.seat.ovalX, a.z / T.seat.ovalZ)));
    for (const a of angles) expect(Math.abs(a)).toBeGreaterThan(55); // clear of the 6 o'clock seat
    for (let i = 1; i < angles.length; i++) {
      const d = Math.abs(angles[i]! - angles[i - 1]!);
      const step = Math.min(d, 360 - d); // atan2 wraps at ±180°

      expect(step).toBeGreaterThan(20);
      expect(step).toBeLessThan(30);
    }
  });

  it('avatars scale 0.85 only at 9–10 players', () => {
    expect(seatAnchors(8).every(a => a.scale === 1)).toBe(true);
    expect(seatAnchors(9).slice(1).every(a => a.scale === 0.85)).toBe(true);
    expect(seatAnchors(10).slice(1).every(a => a.scale === 0.85)).toBe(true);
  });

  it('all anchors sit on the table oval rim radius', () => {
    for (const a of seatAnchors(7)) {
      const r = Math.hypot(a.x / T.seat.ovalX, a.z / T.seat.ovalZ);
      expect(r).toBeCloseTo(T.seat.radius, 5);
    }
  });
});

describe('cameraPreset (§3, FOV 40 both orientations)', () => {
  it('FOV is 40 in both presets', () => {
    expect(cameraPreset(16 / 9).fov).toBe(40);
    expect(cameraPreset(9 / 16).fov).toBe(40);
  });

  it('landscape: 32° elevation; portrait: 35°', () => {
    expect(cameraPreset(16 / 9).elevationDeg).toBe(32);
    expect(cameraPreset(9 / 16).elevationDeg).toBe(35);
  });

  it('portrait distance grows by the aspect term (fit-sphere refit)', () => {
    const land = cameraPreset(16 / 9), port = cameraPreset(9 / 16);
    const base = T.camera.fitRadius / Math.tan((40 * Math.PI) / 360);
    expect(land.distance).toBeCloseTo(base, 5); // min(1, aspect) = 1
    expect(port.distance).toBeCloseTo(base / (9 / 16), 5);
  });

  it('camera position is above the table, looking at it, never under', () => {
    for (const aspect of [9 / 16, 1, 16 / 9, 21 / 9]) {
      const p = cameraPreset(aspect);
      expect(p.position.y).toBeGreaterThan(0);
      expect(p.position.z).toBeGreaterThan(0); // behind seat 0 (6 o'clock, +z)
    }
  });

  it('portrait aims the look target toward the player so the table sits in the upper screen', () => {
    expect(cameraPreset(9 / 16).target.z).toBeGreaterThan(cameraPreset(16 / 9).target.z);
  });
});
