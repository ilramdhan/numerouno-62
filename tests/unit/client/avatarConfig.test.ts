// M4-E1-S04 avatar tuning: data/config/avatars.json → validated, clamped (avatarConfig.ts), and the seat
// math that places the table flair and the avatar roots.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/avatars.json';
import { avatarRoot, AVATAR_DEFAULTS, DEFAULT_AVATAR_CONFIG, flairSpot, loadAvatarConfig } from '../../../src/client/scene/avatarConfig';
import { seatAnchors, WARUNG_TUNING } from '../../../src/client/scene/layout';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
/** 1 on the table rim, < 1 inside. */
const rimShare = (x: number, z: number): number => Math.hypot(x / WARUNG_TUNING.table.ovalX, z / WARUNG_TUNING.table.ovalZ);

describe('loadAvatarConfig', () => {
  it('loads the shipped avatars.json with zero clamps and nothing defaulted', () => {
    const r = loadAvatarConfig(shipped);
    expect(r.clamped).toEqual([]);
    expect(r.defaulted).toEqual([]);
  });

  it('keeps the defaults constant a mirror of the shipped file', () => {
    expect(clone(AVATAR_DEFAULTS)).toEqual(shipped);
  });

  it('resolves knobs to numbers and switches to booleans', () => {
    const c = loadAvatarConfig(shipped).config;
    expect(c.blend.fade).toBe(shipped.blend.fade.value);
    expect(c.seat0.show).toBe(shipped.seat0.show);
    expect(c).toEqual(DEFAULT_AVATAR_CONFIG);
  });

  it('clamps a value outside its safe range and reports it', () => {
    const raw = clone(shipped);
    raw.flair.inset.value = 9;
    const r = loadAvatarConfig(raw);
    expect(r.config.flair.inset).toBe(AVATAR_DEFAULTS.flair.inset.max);
    expect(r.clamped).toEqual([{ path: 'flair.inset', from: 9, to: AVATAR_DEFAULTS.flair.inset.max }]);
  });

  it('never lets a file widen a safe range', () => {
    const raw = clone(shipped);
    raw.idle.altChance = { value: 5, min: 0, max: 10 };
    expect(loadAvatarConfig(raw).config.idle.altChance).toBe(AVATAR_DEFAULTS.idle.altChance.max);
  });

  it('defaults a missing knob, a malformed switch and a non-object file without throwing', () => {
    const raw = clone(shipped) as Record<string, Record<string, unknown>>;
    delete raw['blend']!['fade'];
    raw['seat0']!['show'] = 'yes';
    const r = loadAvatarConfig(raw);
    expect(r.defaulted).toEqual(['blend.fade', 'seat0.show']);
    expect(r.config.blend.fade).toBe(AVATAR_DEFAULTS.blend.fade.value);
    expect(r.config.seat0.show).toBe(AVATAR_DEFAULTS.seat0.show);
    expect(loadAvatarConfig(null).config).toEqual(DEFAULT_AVATAR_CONFIG);
  });
});

describe('flairSpot', () => {
  const cfg = DEFAULT_AVATAR_CONFIG.flair;

  it('stands inside the table rim at every seat of every player count', () => {
    for (const n of PLAYER_COUNTS) {
      const anchors = seatAnchors(n);
      for (let seat = 0; seat < n; seat++) {
        const s = flairSpot(anchors, seat, cfg);
        expect(rimShare(s.x, s.z), `${n}p seat ${seat}`).toBeLessThan(1);
        expect(s.yaw).toBe(anchors[seat]!.yaw);
      }
    }
  });

  it('keeps the inset from the rim (measured along the ray from the table centre)', () => {
    for (const n of PLAYER_COUNTS) {
      const anchors = seatAnchors(n);
      for (let seat = 0; seat < n; seat++) {
        const s = flairSpot(anchors, seat, cfg), r = Math.hypot(s.x, s.z);
        expect(r / rimShare(s.x, s.z) - r, `${n}p seat ${seat}`).toBeCloseTo(cfg.inset, 6);
      }
    }
  });

  it('sits to the avatar\'s right: screen-left of the far seat, screen-right of your own', () => {
    const anchors = seatAnchors(2); // seat 1 at 12 o'clock faces the camera, so its right is −x
    expect(flairSpot(anchors, 1, cfg).x).toBeLessThan(0);
    expect(flairSpot(anchors, 0, cfg).x).toBeGreaterThan(0);
  });

  it('never puts two flairs on one spot, even at a full table', () => {
    for (const n of PLAYER_COUNTS) {
      const spots = seatAnchors(n).map((_, seat, anchors) => flairSpot(anchors, seat, cfg));
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        expect(Math.hypot(spots[a]!.x - spots[b]!.x, spots[a]!.z - spots[b]!.z), `${n}p seats ${a}/${b}`).toBeGreaterThan(0.3);
      }
    }
  });

  it('caps the sideways offset by the gap to the neighbour at a crowded table', () => {
    const anchors = seatAnchors(10), seat = 5;
    const fromOwnRim = (gapShare: number): number => {
      const s = flairSpot(anchors, seat, { ...cfg, gapShare, inset: 0 }), a = anchors[seat]!, k = 1 / rimShare(a.x, a.z);
      return Math.hypot(s.x - a.x * k, s.z - a.z * k);
    };
    expect(fromOwnRim(0.2)).toBeLessThan(fromOwnRim(0.5));
    expect(fromOwnRim(0.5)).toBeLessThan(cfg.side);
  });
});

describe('avatarRoot', () => {
  it('is the seat anchor on the floor by default', () => {
    const a = seatAnchors(4)[2]!;
    expect(avatarRoot(a)).toEqual({ x: a.x, y: -0, z: a.z });
  });

  it('moves back away from the table centre and down', () => {
    const a = seatAnchors(4)[0]!; // 6 o'clock: straight toward the camera
    const r = avatarRoot(a, 0.5, 0.25);
    expect(r.x).toBeCloseTo(0, 9);
    expect(r.z).toBeCloseTo(a.z + 0.5, 9);
    expect(r.y).toBe(-0.25);
  });
});
