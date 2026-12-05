// M4-E2-S02 audio layer (vfx-audio-cues.md §1, §3). Loaded by main.ts with a dynamic import() after the first user
// gesture, so none of it is in the boot chunk. Two gain buses (sfx, voice) feed the context; each sprite file is fetched and
// decoded once; a cue plays its sounds as sprite segments. Audio is NOT tied to reduced motion. Voice/crowd cues also show a
// caption in an aria-live region (works muted, works in reduced motion, no animation).
import audioJson from '../../../data/config/audio.json';
import { audioContext } from '../hook';
import { t } from '../i18n';
import { loadAudio, planCue, SPRITES, type CueName, type SpriteName } from './audioConfig';

// Sprite files by basename. Eager ?url globs are URL strings only; the single-file build carries no audio (captions still show).
const urls: Record<string, string> = import.meta.env.MODE === 'single' ? {} : Object.fromEntries(
  Object.entries(import.meta.glob('../../../assets/m4/audio/*.{ogg,m4a}', { query: '?url', import: 'default', eager: true }) as Record<string, string>)
    .map(([p, u]) => [p.split('/').pop()!, u]),
);

/** The audio layer: `cue` fires one §1 cue. */
export type AudioLayer = {
  cue(name: CueName, who?: { player?: number; total?: number }): void;
  /** What the layer last scheduled, for evidence captures (window.audioLog). */
  readonly log: { cue: string; sounds: string[]; caption?: string }[];
};

/**
 * Builds the layer. `muted` is read at every cue (live setting); `ctx` lets a check inject the AudioContext (default hook.ts's).
 * Never throws on a missing file or a context that cannot start: the cue is dropped, the caption still shows.
 */
export function createAudioLayer(muted: () => boolean, ctx: () => AudioContext = audioContext): AudioLayer {
  const config = loadAudio(audioJson);
  const log: AudioLayer['log'] = [];
  let ac: AudioContext | undefined, buses: Record<SpriteName, GainNode> | undefined;
  const buffers = new Map<SpriteName, Promise<AudioBuffer | undefined>>();
  const ogg = typeof Audio === 'undefined' || new Audio().canPlayType('audio/ogg; codecs=opus') !== ''; // Safari < 18.4 lacks Ogg Opus: m4a/aac then

  const caption = document.createElement('div');
  caption.className = 'cue-caption'; caption.setAttribute('role', 'status'); caption.setAttribute('aria-live', 'polite'); caption.hidden = true;
  // Dark pill, near-white text: ~15:1 contrast. Above the HUD hint, never blocks input.
  caption.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:30;max-width:90vw;padding:6px 18px;border-radius:18px;background:#1c1713;color:#fff8ec;font:700 22px system-ui,sans-serif;text-align:center;pointer-events:none';
  document.body.append(caption);
  let hide: ReturnType<typeof setTimeout> | undefined;
  const say = (key: string): void => {
    caption.hidden = false; caption.textContent = ''; // clear first so the same line is announced again
    queueMicrotask(() => { caption.textContent = t(key); });
    clearTimeout(hide); hide = setTimeout(() => { caption.hidden = true; }, config.captionHold * 1000);
  };

  const start = (): AudioContext | undefined => {
    try {
      if (!ac) {
        ac = ctx(); buses = {} as Record<SpriteName, GainNode>;
        for (const s of SPRITES) { const g = ac.createGain(); g.gain.value = config.buses[s]; g.connect(ac.destination); buses[s] = g; }
      }
      if (ac.state === 'suspended') void ac.resume();
      return ac;
    } catch { return undefined; }
  };
  const load = (s: SpriteName, a: AudioContext): Promise<AudioBuffer | undefined> => {
    let p = buffers.get(s);
    if (!p) {
      const file = urls[ogg ? config.sprites[s].files.ogg : config.sprites[s].files.m4a];
      p = file ? fetch(file).then(r => r.arrayBuffer()).then(b => a.decodeAudioData(b)).catch(() => undefined) : Promise.resolve(undefined);
      buffers.set(s, p);
    }
    return p;
  };
  // Decode both sprites as soon as the layer exists (first gesture), so the first cue is not late.
  const warm = start(); if (warm) for (const s of SPRITES) void load(s, warm);

  return {
    log,
    cue(name, who) {
      const plan = planCue(config, name, who);
      log.push({ cue: name, sounds: plan.plays.map(p => `${p.sprite}:${p.sound}`), ...(plan.caption ? { caption: plan.caption } : {}) });
      if (log.length > 200) log.shift();
      if (plan.caption) say(plan.caption);
      if (muted()) return;
      const a = start();
      if (!a || !buses) return;
      for (const p of plan.plays) {
        void load(p.sprite, a).then(buf => {
          if (!buf || !buses || muted()) return;
          const src = a.createBufferSource(), g = a.createGain();
          src.buffer = buf; src.playbackRate.value = p.rate; g.gain.value = p.gain;
          src.connect(g).connect(buses[p.sprite]);
          const when = a.currentTime + p.at;
          src.start(when, p.start, p.dur);
        });
      }
    },
  };
}
