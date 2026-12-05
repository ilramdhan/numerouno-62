// M4-E2-S02 audio config (design/assets/vfx-audio-cues.md §1 sound column, §3 "audio stays on"). data/config/audio.json holds the
// sprite map (written by assets/m1/scripts/audio_build.mjs), the cue → sound mapping, bus volumes and the pitch-ladder knobs.
// Pure: no DOM, no Web Audio (the caller imports the JSON). Unlike motion.json, a structural mistake (unknown sprite or sound,
// missing cue) throws: a silent wrong sound is worse than a loud config error. Numeric knobs are clamped into their range.

/** The §1 cue table, one name per row (the Color-pick row has two: hover and confirm). */
export const CUE_NAMES = ['cardPlayed', 'stackGrew', 'bigDraw', 'colorHover', 'colorConfirm', 'roulette', 'swap', 'coin', 'mercyDanger', 'eliminate', 'mercyCall', 'catch', 'suddenDeath', 'win', 'timerLow'] as const;
export type CueName = (typeof CUE_NAMES)[number];
export const SPRITES = ['sfx', 'voice'] as const;
export type SpriteName = (typeof SPRITES)[number];

/** One sound of a cue: `sounds` holds one name, or several to pick from (by seat, so a voice stays with its player). */
export type SoundRef = { readonly sprite: SpriteName; readonly sounds: readonly string[]; readonly at: number; readonly gain: number };
export type CueDef = { readonly caption?: string; readonly ladder: boolean; readonly sounds: readonly SoundRef[] };
export type Segment = { readonly start: number; readonly dur: number };
export type SpriteDef = { readonly files: { readonly ogg: string; readonly m4a: string }; readonly map: Readonly<Record<string, Segment>> };
export type AudioConfig = {
  readonly buses: Readonly<Record<SpriteName, number>>;
  /** Stack pitch ladder: +`semitones` per `perTotal` cards of stack above 2, at most `maxSteps` steps. */
  readonly ladder: { readonly semitones: number; readonly perTotal: number; readonly maxSteps: number };
  /** Seconds a caption stays on screen. */
  readonly captionHold: number;
  readonly sprites: Readonly<Record<SpriteName, SpriteDef>>;
  readonly cues: Readonly<Record<CueName, CueDef>>;
};

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);
const fail = (path: string, why: string): never => { throw new RangeError(`audio.json ${path}: ${why}`); };
const num = (x: unknown, path: string): number => (typeof x === 'number' && Number.isFinite(x) ? x : fail(path, 'not a finite number'));
const dict = (x: unknown, path: string): Dict => (isDict(x) ? x : fail(path, 'not an object'));
/** A `{ value, min, max }` knob, clamped into the file's own range. */
function knob(x: unknown, path: string): number {
  const k = dict(x, path), min = num(k['min'], `${path}.min`), max = num(k['max'], `${path}.max`);
  if (min > max) fail(path, 'min > max');
  return Math.min(max, Math.max(min, num(k['value'], `${path}.value`)));
}

/** Validates a parsed audio.json. Throws RangeError naming the path of the first mistake. */
export function loadAudio(raw: unknown): AudioConfig {
  const r = dict(raw, '$');
  const buses = dict(r['buses'], 'buses'), lad = dict(r['ladder'], 'ladder'), spr = dict(r['sprites'], 'sprites'), cues = dict(r['cues'], 'cues');
  const sprites = {} as Record<SpriteName, SpriteDef>;
  for (const s of SPRITES) {
    const d = dict(spr[s], `sprites.${s}`), files = dict(d['files'], `sprites.${s}.files`), map: Record<string, Segment> = {};
    for (const [name, seg] of Object.entries(dict(d['map'], `sprites.${s}.map`))) {
      const g = dict(seg, `sprites.${s}.map.${name}`), start = num(g['start'], `sprites.${s}.map.${name}.start`), dur = num(g['dur'], `sprites.${s}.map.${name}.dur`);
      if (start < 0 || dur <= 0) fail(`sprites.${s}.map.${name}`, 'needs start >= 0 and dur > 0');
      map[name] = { start, dur };
    }
    const f = (k: 'ogg' | 'm4a'): string => (typeof files[k] === 'string' && files[k] !== '' ? files[k] : fail(`sprites.${s}.files.${k}`, 'not a file name'));
    sprites[s] = { files: { ogg: f('ogg'), m4a: f('m4a') }, map };
  }
  const out = {} as Record<CueName, CueDef>;
  for (const c of CUE_NAMES) {
    const d = dict(cues[c], `cues.${c}`);
    if (!Array.isArray(d['sounds']) || d['sounds'].length === 0) fail(`cues.${c}.sounds`, 'needs at least one sound');
    const sounds = (d['sounds'] as unknown[]).map((x, i): SoundRef => {
      const p = `cues.${c}.sounds[${i}]`, s = dict(x, p), sprite = SPRITES.find(n => n === s['sprite']) ?? fail(`${p}.sprite`, 'unknown sprite');
      const names = typeof s['sound'] === 'string' ? [s['sound']] : Array.isArray(s['sound']) && s['sound'].length ? (s['sound'] as unknown[]) : fail(`${p}.sound`, 'needs a name or a non-empty list');
      for (const n of names) if (typeof n !== 'string' || !sprites[sprite].map[n]) fail(`${p}.sound`, `"${String(n)}" is not in the ${sprite} sprite map`);
      const at = s['at'] === undefined ? 0 : num(s['at'], `${p}.at`), gain = s['gain'] === undefined ? 1 : num(s['gain'], `${p}.gain`);
      if (at < 0 || at > 5) fail(`${p}.at`, 'outside 0..5 s');
      if (gain <= 0 || gain > 2) fail(`${p}.gain`, 'outside (0, 2]');
      return { sprite, sounds: names as string[], at, gain };
    });
    const caption = d['caption'];
    if (caption !== undefined && (typeof caption !== 'string' || caption === '')) fail(`cues.${c}.caption`, 'not an i18n key');
    out[c] = { ...(typeof caption === 'string' ? { caption } : {}), ladder: d['ladder'] === true, sounds };
  }
  return {
    buses: { sfx: knob(buses['sfx'], 'buses.sfx'), voice: knob(buses['voice'], 'buses.voice') },
    ladder: { semitones: knob(lad['semitones'], 'ladder.semitones'), perTotal: knob(lad['perTotal'], 'ladder.perTotal'), maxSteps: Math.round(knob(lad['maxSteps'], 'ladder.maxSteps')) },
    captionHold: knob(dict(r['caption'], 'caption')['hold'], 'caption.hold'),
    sprites, cues: out,
  };
}

/** Playback-rate factor of the stack sting for a stack of `total` cards: a pitch step per `perTotal` cards above 2, capped. */
export function ladderRate(c: AudioConfig, total: number): number {
  const steps = Math.min(c.ladder.maxSteps, Math.max(0, Math.floor((total - 2) / c.ladder.perTotal)));
  return 2 ** ((steps * c.ladder.semitones) / 12);
}

/** One scheduled sound of a played cue. */
export type Play = { readonly sprite: SpriteName; readonly sound: string; readonly start: number; readonly dur: number; readonly at: number; readonly gain: number; readonly rate: number };
/** What a cue does when it fires: its caption key and the sounds to schedule. `player` picks among alternatives, `total` is the stack size for the ladder. */
export function planCue(c: AudioConfig, cue: CueName, who: { readonly player?: number; readonly total?: number } = {}): { readonly caption?: string; readonly plays: readonly Play[] } {
  const d = c.cues[cue], rate = d.ladder && who.total !== undefined ? ladderRate(c, who.total) : 1, i = Math.abs(who.player ?? 0);
  const plays = d.sounds.map((s): Play => {
    const sound = s.sounds[i % s.sounds.length]!, seg = c.sprites[s.sprite].map[sound]!;
    return { sprite: s.sprite, sound, start: seg.start, dur: seg.dur, at: s.at, gain: s.gain, rate };
  });
  return d.caption === undefined ? { plays } : { caption: d.caption, plays };
}
