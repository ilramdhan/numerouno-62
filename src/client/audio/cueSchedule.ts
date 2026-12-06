// AUDIO-CUES-01: pure scheduling for the timer-low / mercy-danger cues (rules: docs/research/official-rules-audit-2026-12-06.md Q6).
// No DOM, no audio: the caller feeds it the server deadline and its clock and plays what comes back. Thresholds live in
// data/config/cues.json (clamped like the other knob files).

export type CueConfig = { readonly warnFraction: number; readonly tickLastSec: number; readonly mercyFromRatio: number };
type Dict = Record<string, unknown>;
const asDict = (x: unknown): Dict => (typeof x === 'object' && x !== null ? (x as Dict) : {});
const knob = (x: unknown, fallback: number): number => {
  const k = asDict(x), v = k['value'], lo = k['min'], hi = k['max'];
  if (typeof v !== 'number' || typeof lo !== 'number' || typeof hi !== 'number' || !Number.isFinite(v) || lo > hi) return fallback;
  return Math.min(hi, Math.max(lo, v));
};
/** Reads data/config/cues.json; a missing or malformed knob falls back to the documented default. */
export function loadCueConfig(raw: unknown): CueConfig {
  const r = asDict(raw), t = asDict(r['timer']), m = asDict(r['mercyDanger']);
  return { warnFraction: knob(t['warnFraction'], 0.25), tickLastSec: Math.round(knob(t['tickLastSec'], 10)), mercyFromRatio: knob(m['fromRatio'], 0.8) };
}

/** Per-deadline memory: which whole second last ticked and whether the zero sting fired. Keyed by the deadline so a reconnect (same deadline) never repeats. */
export type TimerCueState = { readonly deadline: number | null; readonly lastTick: number; readonly stung: boolean };
export const TIMER_IDLE: TimerCueState = { deadline: null, lastTick: Infinity, stung: false };
export type TimerCues = { readonly warn: boolean; readonly urgent: boolean; readonly tick: boolean; readonly sting: boolean; readonly state: TimerCueState };

/**
 * One poll of the turn timer. `deadline` is the server's epoch-ms end already translated to the local clock (null = none running),
 * `now` the local clock in ms, `totalSec` the full turn length, `mine` whether it is this device's turn (only the acting player hears ticks).
 * `warn` = at or below warnFraction of the turn left (colour); `urgent` = inside the tick window (mirror on buttons, also silent);
 * `tick` = a new whole second inside the window, at most once per second and never for seconds already elapsed when first seen;
 * `sting` = deadline reached, once.
 */
export function timerCues(prev: TimerCueState, deadline: number | null, now: number, totalSec: number, mine: boolean, cfg: CueConfig): TimerCues {
  if (deadline === null) return { warn: false, urgent: false, tick: false, sting: false, state: TIMER_IDLE };
  const st = prev.deadline === deadline ? prev : { deadline, lastTick: Infinity, stung: false };
  const left = (deadline - now) / 1000, secs = Math.max(0, Math.ceil(left));
  const warn = left <= totalSec * cfg.warnFraction, urgent = left <= cfg.tickLastSec;
  const tick = mine && left > 0 && urgent && secs < st.lastTick;
  const sting = mine && left <= 0 && !st.stung;
  return { warn, urgent, tick, sting, state: { deadline, lastTick: tick ? secs : st.lastTick, stung: st.stung || left <= 0 } };
}

/** True on the update that carries the own hand INTO the mercy danger zone (from `mercyFromRatio` of the limit, the meter's glow); not again while it stays there. */
export function mercyDangerEdge(prevCount: number | null, count: number, limit: number, cfg: CueConfig): boolean {
  if (limit <= 0 || prevCount === null) return false;
  const inZone = (n: number): boolean => n / limit >= cfg.mercyFromRatio;
  return inZone(count) && !inZone(prevCount);
}
