// M1-E4-S01: seat anchors (table-arenas.md §2) and camera presets (§3). Pure math, no three.js.
import { describe, expect, it } from 'vitest';
import { arenaTuning, ARENAS, cameraPreset, loadArenas, seatAnchors, WARUNG_TUNING as T } from '../../../src/client/scene/layout';
import arenasJson from '../../../data/config/arenas.json';
import en from '../../../data/i18n/en.json';
import idLocale from '../../../data/i18n/id.json';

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
  const tan = Math.tan((T.camera.fov * Math.PI) / 360);
  it('FOV is 40 in both presets', () => {
    expect(cameraPreset(16 / 9).fov).toBe(40);
    expect(cameraPreset(9 / 16).fov).toBe(40);
  });

  // M4-E2-S01 redo: portrait 35° → 40° (flat cards on the felt read taller); landscape unchanged.
  it('landscape: 32° elevation; portrait: 40°', () => {
    expect(cameraPreset(16 / 9).elevationDeg).toBe(32);
    expect(cameraPreset(9 / 16).elevationDeg).toBe(40);
  });

  it('portrait distance grows by the aspect term (fit-sphere refit)', () => {
    const land = cameraPreset(16 / 9), port = cameraPreset(9 / 16);
    expect(land.distance).toBeCloseTo(T.camera.fitRadius / tan, 5); // min(1, aspect) = 1
    // M4-E2-S01 redo: portrait fits its own radius (3.15, was the shared 2.9) so 10p avatars are not cut.
    expect(port.distance).toBeCloseTo(T.camera.portrait.fitRadius / tan / (9 / 16), 5);
    expect(T.camera.portrait.fitRadius).toBeGreaterThanOrEqual(T.camera.fitRadius);
  });

  it('portrait keeps the whole table top in the upper 55% of the screen', () => {
    for (const aspect of [9 / 16, 430 / 932, 9 / 21]) {
      const p = cameraPreset(aspect), el = (p.elevationDeg * Math.PI) / 180;
      // Screen y (0 top, 1 bottom) of the table's near rim: project onto the camera's forward/up axes.
      const dy = T.table.height - p.position.y, dz = T.table.ovalZ - p.position.z;
      const depth = -dy * Math.sin(el) - dz * Math.cos(el), up = dy * Math.cos(el) - dz * Math.sin(el);
      const y = 0.5 - up / (depth * tan) / 2;
      expect(y).toBeLessThan(0.55);
      expect(y).toBeGreaterThan(0.45); // and not wastefully high either
    }
  });

  it('the camera clears the table top by a wide margin in every preset (never grazes it)', () => {
    for (const aspect of [9 / 21, 9 / 16, 1, 16 / 9, 21 / 9]) {
      const p = cameraPreset(aspect);
      expect(p.elevationDeg).toBeGreaterThanOrEqual(30);
      expect(p.position.y - T.table.height).toBeGreaterThan(3);
    }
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

// M4-E1-S01: per-arena tuning lookup (light, fog, animated nodes) as data.
describe('arena tuning', () => {
  it('warung is first (the default and boot arena) and uses WARUNG_TUNING.light', () => {
    expect(ARENAS[0]).toBe('warung');
    expect(arenaTuning('warung')!.light).toBe(T.light);
  });
  it('pasarmalam: lavender sky/fog, unlit bake path, ferris wheel spin inside 0.05-0.08 rad/s', () => {
    const p = arenaTuning('pasarmalam')!;
    expect(p.light.sky).toBe('#D9CDE6');
    expect(p.light.lightMapIntensity).toBe(Math.PI);
    expect(p.light.toneMapping).toBe('none');
    expect(p.animated).toEqual(['ferris_wheel.glb']);
    expect(p.spin).toHaveLength(1);
    expect(p.spin[0]!.node).toBe('ferris_wheel');
    expect(p.spin[0]!.radPerSec).toBeGreaterThanOrEqual(0.05);
    expect(p.spin[0]!.radPerSec).toBeLessThanOrEqual(0.08);
  });
  it('unknown or inherited ids give undefined', () => {
    for (const id of ['mars', '', 'toString', '__proto__', null, 3]) expect(arenaTuning(id)).toBeUndefined();
  });
});

// M4-E1-S01: data/config/arenas.json validation (the registry S02/S03 extend).
describe('arena registry (arenas.json)', () => {
  const good = () => structuredClone(arenasJson) as Record<string, any>;
  it('the shipped file loads, warung first, and every arena has an i18n label in id and en', () => {
    const v = loadArenas(arenasJson);
    expect([...v.keys()]).toEqual(ARENAS);
    for (const a of ARENAS) expect(arenaTuning(a)).toEqual(v.get(a)); // the runtime's unvalidated read matches
    for (const a of ARENAS) {
      expect((en as Record<string, string>)[`arena.${a}`]).toBeTruthy();
      expect((idLocale as Record<string, string>)[`arena.${a}`]).toBeTruthy();
    }
  });
  it('every spin node is driven at a gentle rate (<= 0.1 rad/s) and every arena has animated glbs for its spins', () => {
    for (const a of ARENAS) {
      const t = arenaTuning(a)!;
      for (const sp of t.spin) expect(Math.abs(sp.radPerSec)).toBeLessThanOrEqual(0.1);
      if (t.spin.length) expect(t.animated.length).toBeGreaterThan(0);
    }
  });
  it('adding an arena is a data entry', () => {
    const raw = good();
    raw.testarena = { ...raw.pasarmalam, animated: undefined, spin: undefined };
    const m = loadArenas(raw);
    expect([...m.keys()]).toEqual([...ARENAS, 'testarena']);
    expect(m.get('testarena')!.spin).toEqual([]);
    expect(m.get('testarena')!.animated).toEqual([]);
  });
  it('sway entries load, stay gentle, and reference animated glbs', () => {
    for (const a of ARENAS) {
      const t = arenaTuning(a)!;
      for (const w of t.sway) { expect(w.amplitudeDeg).toBeLessThanOrEqual(45); expect(w.bobM ?? 0).toBeLessThan(0.1); }
      if (t.sway.length) expect(t.animated.length).toBeGreaterThan(0);
    }
    expect(arenaTuning('rooftop')!.sway.map(w => w.node)).toEqual(['kite_0', 'kite_1']);
  });
  it('rejects malformed sway', () => {
    const bad: any[] = [{ node: 'k', axis: 'w', amplitudeDeg: 6, periodSec: 4 }, { node: 'k', axis: 'z', amplitudeDeg: 90, periodSec: 4 },
      { node: 'k', axis: 'z', amplitudeDeg: 6, periodSec: 0 }, { node: 'k', axis: 'z', amplitudeDeg: 6, periodSec: 4, bobM: 0.5 }, { node: '', axis: 'z', amplitudeDeg: 6, periodSec: 4 }];
    for (const w of bad) { const r = good(); r.pasarmalam.sway = [w]; expect(() => loadArenas(r)).toThrow(/pasarmalam\.sway/); }
  });
  it('rejects malformed entries with the failing path', () => {
    const cases: [(r: Record<string, any>) => void, RegExp][] = [
      [r => { r.pasarmalam.light.sky = 'lavender'; }, /pasarmalam\.light\.sky/],
      [r => { r.pasarmalam.light.sun.intensity = -1; }, /light\.sun\.intensity/],
      [r => { r.pasarmalam.light.sun.position = [1, 2]; }, /sun\.position/],
      [r => { r.pasarmalam.light.toneMapping = 'filmic'; }, /toneMapping/],
      [r => { r.pasarmalam.light.fog.depth = 0; }, /light\.fog/],
      [r => { r.pasarmalam.spin = [{ node: '', radPerSec: 0.06 }]; }, /pasarmalam\.spin/],
      [r => { r.pasarmalam.animated = ['../x.glb']; }, /pasarmalam\.animated/],
      [r => { r.warung = r.pasarmalam; }, /duplicate id "warung"/],
      [r => { r['Bad-Id'] = r.pasarmalam; }, /duplicate id "Bad-Id"/],
    ];
    for (const [edit, msg] of cases) { const r = good(); edit(r); expect(() => loadArenas(r)).toThrow(msg); }
    expect(() => loadArenas(null)).toThrow(/root/);
  });
});
