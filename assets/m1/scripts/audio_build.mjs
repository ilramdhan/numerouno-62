// M4-E2-S02 audio sprites. Re-run: node assets/m1/scripts/audio_build.mjs   (needs ffmpeg at /opt/homebrew/bin/ffmpeg or on PATH)
//
// Writes assets/m4/audio/{sfx,voice}.{ogg,m4a} and rewrites the `sprites` block of data/config/audio.json (cue mapping, buses and
// knobs in that file are hand-authored and kept).
//  - sfx sprite:   ORIGINAL sounds synthesized here from sines, noise, Karplus-Strong and biquads (seeded: byte-identical per run).
//  - voice sprite: ElevenLabs clips from assets/m4/audio/src/vo/*.mp3 (see docs/licenses/assets.md); crowd layers are mixed here.
//  - every sound is RMS-normalised to a bus target and peak-capped, 3 ms faded, packed with 100 ms silence between sounds.
//  - ogg/opus is the main format; m4a/aac is the fallback for Safari builds without Ogg Opus (the client picks with canPlayType).
// ponytail: loudness = RMS over active samples, not ITU-R BS.1770 LUFS; upgrade to ffmpeg loudnorm per sound if mixing needs it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = join(ROOT, 'assets/m4/audio'), VO = join(OUT, 'src/vo'), CONFIG = join(ROOT, 'data/config/audio.json');
const FFMPEG = process.env.FFMPEG ?? (statSync('/opt/homebrew/bin/ffmpeg', { throwIfNoEntry: false }) ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg');
const SR = 48000, GAP = 0.1, TARGET = { sfx: -21, voice: -19 }, PEAK = 0.89;

// ---- DSP helpers --------------------------------------------------------------------------
let seed = 20261205;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const N = s => Math.round(s * SR);
const zeros = s => new Float32Array(N(s));
const TAU = Math.PI * 2;
/** Adds `src` into `dst` at `at` seconds. */
function add(dst, src, at = 0, gain = 1) { const o = N(at); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * gain; }
/** Fills a buffer of `dur` s with f(t, i). */
const gen = (dur, f) => { const b = zeros(dur); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); return b; };
/** RBJ biquad: type lp | hp | bp. */
function biquad(x, type, f, q = 0.707) {
  const w = TAU * f / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = a; b1 = 0; b2 = -a; }
  const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a, y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; y[i] = v; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; }
  return y;
}
const decay = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
const tone = (dur, freq, a, d, shape = 'sine') => { let ph = 0; return gen(dur, (t) => { ph += TAU * (typeof freq === 'function' ? freq(t) : freq) / SR; const s = shape === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : shape === 'saw' ? ((ph / TAU) % 1) * 2 - 1 : Math.sin(ph); return s * decay(t, a, d); }); };
const noise = (dur, a, d) => gen(dur, (t) => rnd() * decay(t, a, d));
/** Karplus-Strong plucked string. */
function pluck(freq, dur, damp = 0.996) {
  const L = Math.round(SR / freq), line = Float32Array.from({ length: L }, rnd), y = zeros(dur);
  for (let i = 0, p = 0; i < y.length; i++) { y[i] = line[p]; line[p] = damp * 0.5 * (line[p] + line[(p + 1) % L]); p = (p + 1) % L; }
  return biquad(y, 'lp', 5000);
}
const semi = (base, n) => base * 2 ** (n / 12);

// ---- SFX recipes --------------------------------------------------------------------------
const sfx = {
  card_snap: () => { const b = zeros(0.12); add(b, biquad(noise(0.05, 0.001, 0.008), 'hp', 2500), 0, 0.9); add(b, tone(0.06, 1900, 0.0005, 0.012), 0, 0.5); return b; },
  card_thock: () => { const b = zeros(0.2); add(b, tone(0.2, (t) => 150 - 70 * Math.min(1, t * 12), 0.002, 0.05), 0, 1); add(b, biquad(noise(0.06, 0.001, 0.01), 'lp', 900), 0, 0.7); add(b, biquad(noise(0.03, 0.0005, 0.005), 'hp', 3000), 0, 0.3); return b; },
  // two-note comic "uh-oh" (falling minor third), played at a ladder pitch by the client
  sting: () => { const b = zeros(0.55); const n = (f) => biquad(tone(0.22, (t) => f * (1 + 0.012 * Math.sin(t * 40)), 0.01, 0.07, 'tri'), 'lp', 2600); add(b, n(466), 0, 0.8); add(b, n(370), 0.2, 0.8); return b; },
  riffle: () => { const b = zeros(0.6); for (let i = 0; i < 16; i++) add(b, biquad(noise(0.04, 0.0008, 0.007), 'hp', 1800 + i * 90), i * 0.032, 0.7); return b; },
  slide_whistle_down: () => { let ph = 0; return gen(0.7, (t) => { ph += TAU * (1500 - 1250 * (t / 0.7)) / SR; return Math.sin(ph + 0.4 * Math.sin(t * 45)) * decay(t, 0.02, 0.4) * (t > 0.6 ? 1 - (t - 0.6) / 0.1 : 1); }); },
  pluck_1: () => pluck(semi(440, 0), 0.6), pluck_2: () => pluck(semi(440, 2), 0.6), pluck_3: () => pluck(semi(440, 4), 0.6), pluck_4: () => pluck(semi(440, 7), 0.6),
  chime: () => { const b = zeros(0.9); add(b, tone(0.9, 1320, 0.002, 0.25), 0, 0.6); add(b, tone(0.9, 1980, 0.002, 0.2), 0.06, 0.5); add(b, tone(0.9, 2640, 0.002, 0.15), 0.12, 0.3); return b; },
  ratchet: () => { const b = zeros(1.4); let t = 0, gap = 0.16; while (t < 1.25) { add(b, biquad(noise(0.03, 0.0005, 0.005), 'bp', 2200, 2), t, 0.9); add(b, tone(0.03, 900, 0.0005, 0.006), t, 0.4); t += gap; gap = Math.max(0.035, gap * 0.9); } return b; },
  sigh: () => { const f = biquad(noise(0.6, 0.08, 0.2), 'bp', 900, 1.2); return f.map((v, i) => v * (1 - i / f.length)); },
  whoosh: () => { const n = gen(0.45, () => rnd()); const lo = biquad(n, 'bp', 700, 0.8), hi = biquad(n, 'bp', 2600, 0.8), y = zeros(0.45); for (let i = 0; i < y.length; i++) { const t = i / SR, k = Math.min(1, t / 0.25); y[i] = (lo[i] * (1 - k) + hi[i] * k) * Math.sin(Math.PI * Math.min(1, t / 0.45)) ** 1.5; } return y; },
  shuffle: () => { const b = zeros(0.55); for (let i = 0; i < 9; i++) add(b, biquad(noise(0.07, 0.004, 0.015), 'bp', 2500 + 300 * ((i * 7) % 5), 0.9), i * 0.05 + 0.01 * ((i * 3) % 3), 0.55); return b; },
  heartbeat: () => { const b = zeros(0.9); add(b, tone(0.3, (t) => 62 - 20 * t, 0.01, 0.07), 0, 1); add(b, tone(0.3, (t) => 56 - 16 * t, 0.01, 0.06), 0.2, 0.75); return b; },
  knock: () => { const b = zeros(0.45); add(b, tone(0.45, 310, 0.0015, 0.07), 0, 1); add(b, tone(0.45, 523, 0.0015, 0.045), 0, 0.55); add(b, tone(0.45, 780, 0.0015, 0.025), 0, 0.3); add(b, biquad(noise(0.02, 0.0005, 0.004), 'bp', 1500, 1), 0, 0.5); return b; },
  slap: () => { const b = zeros(0.25); add(b, biquad(noise(0.1, 0.0004, 0.018), 'bp', 2200, 0.7), 0, 1); add(b, tone(0.1, 700, 0.0004, 0.015), 0, 0.5); return b; },
  gong: () => { const b = zeros(2.6), p = [[1, 1], [1.504, 0.7], [2.0, 0.5], [2.74, 0.4], [3.76, 0.25], [5.43, 0.12]]; for (const [r, g] of p) add(b, tone(2.6, 98 * r, 0.008, 0.9 / (0.6 + r * 0.4)), 0, g * 0.5); return biquad(b, 'lp', 6000); },
  coin_ring: () => { const b = zeros(1); add(b, tone(1, 2637, 0.001, 0.25), 0, 0.5); add(b, tone(1, 3520, 0.001, 0.18), 0, 0.4); add(b, tone(1, 4186, 0.001, 0.1), 0.02, 0.25); return b; },
  // fanfare with an Indonesian-pentatonic (pelog-ish) lilt: D E G A, then a held D major-ish chord
  fanfare: () => { const b = zeros(2); const note = (f, at, d) => add(b, biquad(tone(d, f, 0.012, d * 0.45, 'saw'), 'lp', 2200), at, 0.5); [[293.7, 0, 0.18], [329.6, 0.17, 0.18], [392, 0.34, 0.18], [440, 0.51, 0.3], [587.3, 0.85, 0.2], [440, 1.04, 0.15]].forEach(([f, at, d]) => note(f, at, d)); [293.7, 440, 587.3, 740].forEach((f) => note(f, 1.2, 0.8)); return b; },
  clock_tick: () => { const b = zeros(0.1); add(b, biquad(noise(0.03, 0.001, 0.006), 'bp', 1800, 1.2), 0, 0.8); add(b, tone(0.05, 1100, 0.001, 0.01), 0, 0.3); return b; },
};

// ---- Voice: ElevenLabs sources + mixed crowd ------------------------------------------------
const decode = (f) => { const raw = execFileSync(FFMPEG, ['-v', 'error', '-i', join(VO, f), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)); };
/** Trims leading/trailing near-silence, keeping 20 ms. */
function trim(x) { let a = 0, z = x.length - 1; while (a < z && Math.abs(x[a]) < 0.005) a++; while (z > a && Math.abs(x[z]) < 0.005) z--; return x.slice(Math.max(0, a - N(0.02)), Math.min(x.length, z + N(0.04))); }
function crowd(prefix, count, spread, tail = 0) {
  const clips = Array.from({ length: count }, (_, i) => trim(decode(`${prefix}_${i + 1}.mp3`)));
  const len = Math.max(...clips.map((c, i) => c.length + N(i * spread))) + N(tail), b = new Float32Array(len);
  clips.forEach((c, i) => add(b, c, i * spread, 0.6));
  return biquad(b, 'hp', 90);
}
const voice = {
  vo_ampun_m: () => trim(decode('vo_ampun_m.mp3')), vo_ampun_f: () => trim(decode('vo_ampun_f.mp3')), vo_tangkap: () => trim(decode('vo_tangkap.mp3')),
  crowd_ampun: () => crowd('crowd_ampun', 4, 0.06), crowd_waduh: () => crowd('crowd_waduh', 4, 0.05),
  crowd_laugh: () => trim(decode('crowd_laugh.mp3')), crowd_cheer: () => trim(decode('crowd_cheer.mp3')),
};

// ---- Normalise, pack, encode ----------------------------------------------------------------
function normalise(x, db) {
  let sum = 0, n = 0, peak = 0;
  for (const v of x) { peak = Math.max(peak, Math.abs(v)); }
  for (const v of x) if (Math.abs(v) > peak * 0.01) { sum += v * v; n++; }
  let g = 10 ** (db / 20) / Math.sqrt(sum / Math.max(1, n));
  if (peak * g > PEAK) g = PEAK / peak;
  const y = x.map((v) => v * g), f = N(0.003);
  for (let i = 0; i < f && i < y.length; i++) { const k = i / f; y[i] *= k; y[y.length - 1 - i] *= k; }
  return y;
}
function pack(name, recipes, db, dir) {
  const map = {}, parts = [];
  let t = GAP;
  for (const [sound, make] of Object.entries(recipes)) {
    const s = normalise(make(), db);
    map[sound] = { start: Math.round(t * 1000) / 1000, dur: Math.round((s.length / SR) * 1000) / 1000 };
    parts.push([t, s]); t += s.length / SR + GAP;
  }
  const pcm = new Int16Array(N(t));
  for (const [at, s] of parts) { const o = N(at); for (let i = 0; i < s.length; i++) pcm[o + i] = Math.max(-32768, Math.min(32767, Math.round(s[i] * 32767))); }
  const wav = join(dir, `${name}.wav`), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length * 2, 40);
  writeFileSync(wav, Buffer.concat([h, Buffer.from(pcm.buffer)]));
  const sizes = {};
  for (const [ext, args] of [['ogg', ['-c:a', 'libopus', '-b:a', name === 'voice' ? '40k' : '32k', '-application', 'audio']], ['m4a', ['-c:a', 'aac', '-b:a', name === 'voice' ? '56k' : '48k', '-movflags', '+faststart']]]) {
    const out = join(OUT, `${name}.${ext}`);
    execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-fflags', '+bitexact', ...args, out]);
    sizes[ext] = statSync(out).size;
  }
  return { files: { ogg: `${name}.ogg`, m4a: `${name}.m4a` }, duration: Math.round(t * 1000) / 1000, map, sizes };
}

mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'audio_'));
try {
  const sprites = { sfx: pack('sfx', sfx, TARGET.sfx, tmp), voice: pack('voice', voice, TARGET.voice, tmp) };
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
  cfg.sprites = Object.fromEntries(Object.entries(sprites).map(([k, v]) => [k, { files: v.files, map: v.map }]));
  writeFileSync(CONFIG, `${JSON.stringify(cfg, null, 2)}\n`);
  for (const [k, v] of Object.entries(sprites)) console.log(`${k}: ${Object.keys(v.map).length} sounds, ${v.duration}s, ogg ${v.sizes.ogg} B, m4a ${v.sizes.m4a} B`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
