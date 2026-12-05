// M4-E2-S02 audio config: every §1 cue maps to real sprite segments, bad input is rejected, the animator carries the cues.
import { describe, expect, it } from 'vitest';
import shipped from '../../../data/config/audio.json';
import en from '../../../data/i18n/en.json';
import id from '../../../data/i18n/id.json';
import { CUE_NAMES, ladderRate, loadAudio, planCue, SPRITES } from '../../../src/client/audio/audioConfig';
import { stepsFor } from '../../../src/client/scene/animator';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const cfg = loadAudio(shipped);

describe('audio.json', () => {
  it('maps every §1 cue to at least one sound that exists in its sprite with duration > 0', () => {
    for (const cue of CUE_NAMES) {
      const plan = planCue(cfg, cue, { total: 4 });
      expect(plan.plays.length, cue).toBeGreaterThan(0);
      for (const p of plan.plays) expect(cfg.sprites[p.sprite].map[p.sound]?.dur, `${cue}:${p.sound}`).toBeGreaterThan(0);
    }
    expect(Object.keys(shipped.cues).sort()).toEqual([...CUE_NAMES].sort());
  });
  it('has a caption string in both languages for every captioned cue, and sprite segments stay inside the sprite', () => {
    for (const d of Object.values(cfg.cues)) if (d.caption) { expect(id).toHaveProperty([d.caption]); expect(en).toHaveProperty([d.caption]); }
    for (const s of SPRITES) for (const [n, g] of Object.entries(cfg.sprites[s].map)) expect(g.start + g.dur, n).toBeLessThan(30);
  });
  it('rejects bad input', () => {
    const bad = (f: (c: any) => void) => { const c = clone(shipped) as any; f(c); expect(() => loadAudio(c)).toThrow(RangeError); };
    bad(c => { delete c.cues.win; });
    bad(c => { c.cues.win.sounds[0].sound = 'nope'; });
    bad(c => { c.cues.win.sounds[0].sprite = 'music'; });
    bad(c => { c.cues.win.sounds = []; });
    bad(c => { c.sprites.sfx.map.card_snap.dur = 0; });
    bad(c => { c.buses.sfx.value = 'loud'; });
    bad(c => { c.cues.win.sounds[0].at = -1; });
    expect(() => loadAudio(null)).toThrow(RangeError);
  });
  it('clamps knobs into their range', () => {
    const c = clone(shipped) as any; c.buses.sfx.value = 9; c.caption.hold.value = 0;
    const l = loadAudio(c);
    expect([l.buses.sfx, l.captionHold]).toEqual([1, 0.8]);
  });
  it('climbs the sting pitch per stack step up to the cap', () => {
    expect(ladderRate(cfg, 2)).toBe(1);
    expect(ladderRate(cfg, 6)).toBeGreaterThan(ladderRate(cfg, 4));
    expect(ladderRate(cfg, 99)).toBe(ladderRate(cfg, 2 + cfg.ladder.perTotal * cfg.ladder.maxSteps));
  });
  it('picks the male or female shout by seat', () => {
    expect(planCue(cfg, 'mercyCall', { player: 0 }).plays[0]!.sound).toBe('vo_ampun_m');
    expect(planCue(cfg, 'mercyCall', { player: 1 }).plays[0]!.sound).toBe('vo_ampun_f');
  });
});

describe('animator sound cues', () => {
  const soundsOf = (e: Parameters<typeof stepsFor>[0], p?: Parameters<typeof stepsFor>[2]) => stepsFor(e, 0, p).flatMap(s => s.cues).filter(c => c.type === 'sound').map(c => (c as { cue: string }).cue);
  it('emits the cue of each event', () => {
    expect(soundsOf({ type: 'CardPlayed', player: 1, card: 3 })).toContain('cardPlayed');
    expect(soundsOf({ type: 'StackGrew', total: 4 })).toEqual(['stackGrew']);
    expect(soundsOf({ type: 'CardsDrawn', player: 1, count: 10 })).toEqual(['bigDraw']);
    expect(soundsOf({ type: 'CardsDrawn', player: 1, count: 1 })).toEqual([]);
    expect(soundsOf({ type: 'HandsSwapped', a: 0, b: 1 })).toEqual(['swap']);
    expect(soundsOf({ type: 'PlayerEliminated', player: 1 })).toEqual(['eliminate']);
    expect(soundsOf({ type: 'MercyCalled', player: 1 })).toEqual(['mercyCall']);
    expect(soundsOf({ type: 'CallCaught', by: 0, offender: 1 })).toEqual(['catch']);
    expect(soundsOf({ type: 'CoinUsed', player: 1, side: 'mercy' })).toEqual(['coin']);
    expect(soundsOf({ type: 'RoundEnded', winner: 1 })).toEqual(['win']);
  });
});
