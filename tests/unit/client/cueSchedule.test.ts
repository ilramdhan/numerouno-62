import { describe, expect, it } from 'vitest';
import cuesJson from '../../../data/config/cues.json';
import { loadCueConfig, mercyDangerEdge, timerCues, TIMER_IDLE, type TimerCueState } from '../../../src/client/audio/cueSchedule';

const cfg = loadCueConfig(cuesJson), TOTAL = 60, DL = 100_000;
const poll = (st: TimerCueState, leftSec: number, mine = true) => timerCues(st, DL, DL - leftSec * 1000, TOTAL, mine, cfg);

describe('loadCueConfig', () => {
  it('reads the shipped data file', () => expect(cfg).toEqual({ warnFraction: 0.25, tickLastSec: 10, mercyFromRatio: 0.8 }));
  it('clamps and falls back', () => {
    expect(loadCueConfig({ timer: { warnFraction: { value: 9, min: 0.1, max: 0.5 } } }).warnFraction).toBe(0.5);
    expect(loadCueConfig(null)).toEqual({ warnFraction: 0.25, tickLastSec: 10, mercyFromRatio: 0.8 });
  });
});

describe('timerCues', () => {
  it('is silent without a deadline', () => expect(timerCues(TIMER_IDLE, null, 0, TOTAL, true, cfg)).toMatchObject({ warn: false, tick: false, sting: false }));
  it('turns the warning colour at 25 % left (15 s of 60), silently', () => {
    expect(poll(TIMER_IDLE, 16)).toMatchObject({ warn: false });
    expect(poll(TIMER_IDLE, 15)).toMatchObject({ warn: true, urgent: false, tick: false });
  });
  it('ticks once per second in the last 10 s, then stings once at zero', () => {
    let st = TIMER_IDLE; const ticks: number[] = []; let stings = 0;
    for (let ms = 12_000; ms >= -500; ms -= 250) { const c = poll(st, ms / 1000); st = c.state; if (c.tick) ticks.push(Math.ceil(ms / 1000)); if (c.sting) stings++; }
    expect(ticks).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(stings).toBe(1);
  });
  it('ticks only on the acting player device, but still shows urgency', () => {
    expect(poll(TIMER_IDLE, 5, false)).toMatchObject({ tick: false, sting: false, urgent: true });
  });
  it('a reconnect mid-window ticks the current second once and never replays earlier seconds', () => {
    const a = poll(TIMER_IDLE, 4.5), b = poll(a.state, 4.4);
    expect(a.tick).toBe(true);
    expect(b.tick).toBe(false);
    expect(poll(TIMER_IDLE, 4.4).tick).toBe(true);
  });
  it('a new deadline (next turn) resets the memory', () => {
    const a = poll(TIMER_IDLE, 0), next = timerCues(a.state, 200_000, 200_000 - 9_500, TOTAL, true, cfg);
    expect(a.sting).toBe(true);
    expect(next.tick).toBe(true);
    expect(next.sting).toBe(false);
  });
});

describe('mercyDangerEdge', () => {
  it('fires only on entering the zone (20 of 25)', () => {
    expect(mercyDangerEdge(19, 20, 25, cfg)).toBe(true);
    expect(mercyDangerEdge(20, 21, 25, cfg)).toBe(false);
    expect(mercyDangerEdge(10, 11, 25, cfg)).toBe(false);
    expect(mercyDangerEdge(22, 19, 25, cfg)).toBe(false);
    expect(mercyDangerEdge(null, 22, 25, cfg)).toBe(false);
  });
});
