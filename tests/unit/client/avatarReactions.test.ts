// M4-E1-S04 avatar reactions: assets/m1/avatars/reactions.json decides which clip + face an avatar
// plays for a host event (design/assets/avatars.md reaction table). Pure: no three.js.
import { describe, expect, it } from 'vitest';
import shipped from '../../../assets/m1/avatars/reactions.json';
import facesJson from '../../../assets/m1/avatars/faces_atlas.json';
import {
  EVENT_REACTION_KEYS, loadReactions, reactionFor, reactionsFor, resolveReaction, seededRng, usedClips,
} from '../../../src/client/scene/avatarReactions';

const table = loadReactions(shipped);
const { drawPile, bigDraw } = table.thresholds;
/** A fixed RNG: always returns `x`. */
const fixed = (x: number) => (): number => x;
const PLAYERS = 4;

describe('loadReactions', () => {
  it('loads the shipped reactions.json', () => {
    expect(table.thresholds.drawPile).toBeLessThan(table.thresholds.bigDraw);
    expect(Object.keys(table.reactions).length).toBeGreaterThan(0);
  });

  it('has every reaction key the game code uses', () => {
    for (const key of EVENT_REACTION_KEYS) expect(table.reactions, key).toHaveProperty(key);
  });

  it('names only clips that are in the clips table, faces in the atlas, and reachable `then` keys', () => {
    const faces = new Set((facesJson as { faces: { id: string }[] }).faces.map(f => f.id));
    for (const [key, row] of Object.entries(table.reactions)) {
      for (const pick of row.choice ?? [row]) {
        expect(table.clips, `${key}.clip`).toHaveProperty(pick.clip!);
        expect(faces.has(pick.face!), `${key}.face ${pick.face}`).toBe(true);
      }
      if (row.crowded?.clip) expect(table.clips, `${key}.crowded.clip`).toHaveProperty(row.crowded.clip);
      if (row.settleFace) expect(faces.has(row.settleFace), `${key}.settleFace`).toBe(true);
      if (row.then) expect(table.reactions, `${key}.then`).toHaveProperty(row.then);
      if (row.prop) expect(table.props, `${key}.prop`).toHaveProperty(row.prop);
    }
    for (const idle of table.idles) expect(table.clips[idle]?.loop, idle).toBe(true);
    for (const e of table.emotes) expect(table.reactions).toHaveProperty(`emote_${e}`);
  });

  it('lists every clip a reaction or idle can play, once', () => {
    const clips = usedClips(table);
    expect(new Set(clips).size).toBe(clips.length);
    for (const name of ['idle', 'idle_b', 'collapse', 'slump_idle', 'clap', 'sulk', 'recoil', 'draw_card_pile']) expect(clips).toContain(name);
    for (const row of Object.values(shipped.reactions)) if ('crowded' in row) expect(clips, 'crowded clip').toContain(row.crowded.clip);
  });

  it('throws on a file that names a missing clip, a missing `then` or inverted thresholds', () => {
    const bad = (edit: (t: typeof shipped) => void): unknown => { const c = JSON.parse(JSON.stringify(shipped)) as typeof shipped; edit(c); return c; };
    expect(() => loadReactions(bad(t => { t.reactions.play_card.clip = 'nope'; }))).toThrow(/nope/);
    expect(() => loadReactions(bad(t => { t.reactions.mercy_eliminated.then = 'nope'; }))).toThrow(/nope/);
    expect(() => loadReactions(bad(t => { t.thresholds.drawPile = t.thresholds.bigDraw; }))).toThrow(/thresholds/);
    expect(() => loadReactions(bad(t => { t.reactions.mercy_eliminated.crowded.clip = 'nope_far'; }))).toThrow(/nope_far/);
    expect(() => loadReactions(null)).toThrow();
  });
});

describe('reactionFor', () => {
  it('CardPlayed plays play_card on that player', () => {
    const r = reactionFor(table, { type: 'CardPlayed', player: 2 });
    expect(r).toMatchObject({ player: 2, key: 'play_card', clip: shipped.reactions.play_card.clip, face: shipped.reactions.play_card.face, hold: false, loop: false });
  });

  it('CardsDrawn picks the row by the thresholds of the file (boundary values)', () => {
    const keyAt = (count: number): string | undefined => reactionFor(table, { type: 'CardsDrawn', player: 1, count })?.key;
    expect(keyAt(1)).toBe('draw_card');
    expect(keyAt(drawPile - 1)).toBe('draw_card');
    expect(keyAt(drawPile)).toBe('draw_card_pile');
    expect(keyAt(bigDraw - 1)).toBe('draw_card_pile');
    expect(keyAt(bigDraw)).toBe('big_draw_received');
    expect(keyAt(bigDraw + 10)).toBe('big_draw_received');
  });

  it('reads the thresholds from the data, not from a constant', () => {
    const t2 = loadReactions({ ...shipped, thresholds: { drawPile: 2, bigDraw: 4 } });
    expect(reactionFor(t2, { type: 'CardsDrawn', player: 0, count: 2 })?.key).toBe('draw_card_pile');
    expect(reactionFor(t2, { type: 'CardsDrawn', player: 0, count: 4 })?.key).toBe('big_draw_received');
  });

  it('carries the settle face of the draw rows', () => {
    const r = reactionFor(table, { type: 'CardsDrawn', player: 1, count: bigDraw });
    expect(r).toMatchObject({ clip: 'recoil', settleFace: shipped.reactions.big_draw_received.settleFace, settleAt: shipped.reactions.big_draw_received.settleAt });
  });

  it('PlayerEliminated collapses, holds, then slumps, and surfaces the prop as data', () => {
    const r = reactionFor(table, { type: 'PlayerEliminated', player: 3 });
    expect(r).toMatchObject({ player: 3, key: 'mercy_eliminated', clip: 'collapse', hold: true, then: 'slump', prop: 'speech_ampun' });
    const next = resolveReaction(table, r!.then!, 3);
    expect(next).toMatchObject({ player: 3, clip: 'slump_idle', loop: true });
  });

  it('MercyCalled shouts', () => {
    expect(reactionFor(table, { type: 'MercyCalled', player: 1 })).toMatchObject({ player: 1, key: 'mercy_call', clip: 'shout' });
  });

  it('returns null for an unknown event and for an event without its player', () => {
    expect(reactionFor(table, { type: 'TurnPassed' })).toBeNull();
    expect(reactionFor(table, { type: 'None' })).toBeNull();
    expect(reactionFor(table, { type: 'CardPlayed' })).toBeNull();
  });
});

describe('reactionsFor RoundEnded', () => {
  it('the winner wins; every other player still in claps or sulks by the injected RNG', () => {
    const low = reactionsFor(table, { type: 'RoundEnded', winner: 1 }, { players: PLAYERS, isOut: p => p === 3, rng: fixed(0) });
    expect(low.map(r => [r.player, r.key, r.clip])).toEqual([[1, 'win', 'win'], [0, 'lose', 'clap'], [2, 'lose', 'clap']]);
    const high = reactionsFor(table, { type: 'RoundEnded', winner: 1 }, { players: PLAYERS, rng: fixed(0.99) });
    expect(high.map(r => [r.player, r.clip, r.face])).toEqual([[1, 'win', 'laugh'], [0, 'sulk', 'sulk'], [2, 'sulk', 'sulk'], [3, 'sulk', 'sulk']]);
  });

  it('with no player count, only the winner reacts', () => {
    expect(reactionsFor(table, { type: 'RoundEnded', winner: 2 }).map(r => r.player)).toEqual([2]);
  });

  it('honours the choice weights', () => {
    const t2 = loadReactions({ ...shipped, reactions: { ...shipped.reactions, lose: { choice: [{ clip: 'clap', face: 'grin', weight: 3 }, { clip: 'sulk', face: 'sulk', weight: 1 }] } } });
    expect(resolveReaction(t2, 'lose', 0, fixed(0.74))?.clip).toBe('clap');
    expect(resolveReaction(t2, 'lose', 0, fixed(0.76))?.clip).toBe('sulk');
  });
});

describe('resolveReaction', () => {
  it('resolves every emote of the file and null for an unknown key', () => {
    for (const e of table.emotes) expect(resolveReaction(table, `emote_${e}`, 0)).toMatchObject({ clip: shipped.reactions[`emote_${e}` as 'emote_laugh'].clip });
    expect(resolveReaction(table, 'emote_nope', 0)).toBeNull();
  });

  it('flags a queued reaction', () => {
    expect(resolveReaction(table, 'big_draw_played', 0)?.queue).toBe(true);
    expect(resolveReaction(table, 'play_card', 0)?.queue).toBe(false);
  });
});

describe('crowded seats (seat scale below thresholds.crowdedScaleBelow)', () => {
  const line = shipped.thresholds.crowdedScaleBelow, CROWDED = 0.85; // layout.ts crowdedScale at 9-10 players
  const far = shipped.reactions.mercy_eliminated.crowded.clip, farSlump = shipped.reactions.slump.crowded.clip;

  it('a crowded seat collapses with the far clip and chains into the far slump', () => {
    const r = reactionFor(table, { type: 'PlayerEliminated', player: 4 }, { scaleOf: () => CROWDED });
    expect(r).toMatchObject({ player: 4, key: 'mercy_eliminated', clip: far, face: 'dizzy', hold: true, then: 'slump', prop: 'speech_ampun' });
    expect(resolveReaction(table, r!.then!, 4, undefined, CROWDED)).toMatchObject({ clip: farSlump, face: 'dizzy', loop: true });
  });

  it('a full-size seat keeps the normal pair', () => {
    const r = reactionFor(table, { type: 'PlayerEliminated', player: 4 }, { scaleOf: () => 1 });
    expect(r).toMatchObject({ clip: 'collapse', then: 'slump' });
    expect(resolveReaction(table, r!.then!, 4, undefined, 1)).toMatchObject({ clip: 'slump_idle' });
    expect(reactionFor(table, { type: 'PlayerEliminated', player: 4 })?.clip).toBe('collapse');
  });

  it('never mixes the pair: both rows switch at the same scale', () => {
    for (const scale of [0.5, CROWDED, line - 0.001, line, 1.2]) {
      const a = resolveReaction(table, 'mercy_eliminated', 0, undefined, scale)!, b = resolveReaction(table, a.then!, 0, undefined, scale)!;
      expect([a.clip, b.clip], `scale ${scale}`).toEqual(scale < line ? [far, farSlump] : ['collapse', 'slump_idle']);
    }
  });

  it('asks the scale per player and leaves rows without `crowded` alone', () => {
    const scaleOf = (p: number): number => (p === 2 ? CROWDED : 1);
    expect(reactionFor(table, { type: 'PlayerEliminated', player: 2 }, { scaleOf })?.clip).toBe(far);
    expect(reactionFor(table, { type: 'PlayerEliminated', player: 3 }, { scaleOf })?.clip).toBe('collapse');
    expect(reactionFor(table, { type: 'CardPlayed', player: 2 }, { scaleOf })?.clip).toBe(shipped.reactions.play_card.clip);
  });

  it('without a crowdedScaleBelow threshold no seat is crowded', () => {
    const t2 = loadReactions({ ...shipped, thresholds: { drawPile: 3, bigDraw: 6 } });
    expect(resolveReaction(t2, 'mercy_eliminated', 0, undefined, CROWDED)?.clip).toBe('collapse');
  });
});

describe('seededRng', () => {
  it('repeats for the same seed and stream, differs across streams, stays in [0, 1)', () => {
    const a = seededRng(7, 1), b = seededRng(7, 1), c = seededRng(7, 2);
    const xs = Array.from({ length: 20 }, () => a()), ys = Array.from({ length: 20 }, () => b()), zs = Array.from({ length: 20 }, () => c());
    expect(xs).toEqual(ys);
    expect(xs).not.toEqual(zs);
    for (const x of xs) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
});
