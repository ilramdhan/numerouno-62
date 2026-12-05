// M1-E4-S04: the HUD's pure view -> state mappings (no DOM). Views are minimal casts of OfflineView.
import { describe, expect, it } from 'vitest';
import { meterState } from '../../../src/client/hud/mercyMeter';
import { stackState } from '../../../src/client/hud/stackCounter';
import { ampunState } from '../../../src/client/hud/ampunButton';
import { handState } from '../../../src/client/hud/hand';
import { pickerState } from '../../../src/client/hud/colourPicker';
import { seatsState, winnerState } from '../../../src/client/hud/seats';
import type { OfflineView } from '../../../src/client/offline/host';
import type { Fx } from '../../../src/client/scene/animator';

const cards = [
  { id: 0, type: 'n7', color: 'red' }, { id: 1, type: 'n3', color: 'blue' }, { id: 2, type: 'wildDraw6', color: null }, { id: 3, type: 'discardAll', color: 'red' },
];
const play = (card: number, extra: object = {}) => ({ type: 'play', player: 0, card, ...extra });
const mk = (o: object = {}): OfflineView => ({
  me: 0, phase: 'playing', current: 0, winner: null, pendingDraw: null, catchWindow: null, drawCount: 30,
  config: { mercyEnabled: true, mercyLimit: 25 }, cards, hand: [0, 1, 2],
  players: [{ count: 3, eliminated: false, called: false }, { count: 5, eliminated: false, called: false }, { count: 20, eliminated: false, called: false }],
  legal: [], ...o,
}) as unknown as OfflineView;
const fx = (o: Partial<Fx> = {}): Fx => ({ desatPlayer: -1, desat: 0, stampTotal: 0, stampScale: 1, stampOpacity: 0, tickerPlayer: -1, tickerCount: 0, winner: -1, winPop: 0, ...o });

describe('mercy meter', () => {
  it('walks safe, warn, warn, shattered at 0, 12, 21, 25', () => {
    expect([0, 12, 21, 25].map(n => meterState(n, 25).tier)).toEqual(['safe', 'warn', 'warn', 'shattered']);
  });
  it('fills count over limit and clamps out-of-range counts', () => {
    expect(meterState(12, 25).ratio).toBeCloseTo(0.48);
    expect(meterState(40, 25).ratio).toBe(1);
    expect(meterState(-3, 25).ratio).toBe(0);
  });
  it('prints count/limit and glows from 20', () => {
    expect(meterState(18, 25).label).toBe('18/25');
    expect([19, 20].map(n => meterState(n, 25).glow)).toEqual([false, true]);
  });
});

describe('stack counter', () => {
  it('is hidden with no pending draw and no stamp', () => {
    expect(stackState(mk(), fx()).visible).toBe(false);
  });
  it('shows the view total when a stack is pending', () => {
    const s = stackState(mk({ pendingDraw: { total: 14, lastValue: 4 } }), fx());
    expect(s).toMatchObject({ visible: true, total: 14, stamp: 10, scale: 1, opacity: 1 });
  });
  it('uses the running stamp total, scale and opacity while it animates', () => {
    const s = stackState(mk({ pendingDraw: { total: 2, lastValue: 2 } }), fx({ stampTotal: 6, stampScale: 1.8, stampOpacity: 0.5 }));
    expect(s).toMatchObject({ total: 6, stamp: 6, scale: 1.8, opacity: 0.5 });
  });
});

describe('AMPUN button', () => {
  it('is idle when call is legal, even off turn', () => {
    expect(ampunState(mk({ current: 1, legal: [{ type: 'call', player: 0 }] })).kind).toBe('idle');
  });
  it('is catch when only catch is legal, naming the offender', () => {
    const s = ampunState(mk({ catchWindow: { offender: 2 }, legal: [{ type: 'catch', player: 0 }] }));
    expect(s).toMatchObject({ kind: 'catch', offender: 2 });
  });
  it('is disabled with neither', () => {
    expect(ampunState(mk({ legal: [play(0)] })).kind).toBe('disabled');
  });
});

describe('hand', () => {
  it('flags only cards with a legal play', () => {
    const h = handState(mk({ legal: [play(0), play(2, { color: 'red' })] }), false);
    expect(h.cards.map(c => c.playable)).toEqual([true, false, true]);
  });
  it('locks every card while the table animates or the host is busy', () => {
    expect(handState(mk({ legal: [play(0)] }), true).cards.every(c => !c.playable)).toBe(true);
  });
  it('gives each card a glyph and a label, not colour alone', () => {
    const [c] = handState(mk(), false).cards;
    expect(c).toMatchObject({ id: 0, color: 'red', glyph: '▲', label: '7' });
  });
});

describe('colour picker', () => {
  const colours = ['red', 'yellow', 'green', 'blue'] as const;
  const wild = colours.map(color => play(2, { color }));
  it('plays a plain card at once', () => {
    expect(pickerState([play(0)] as never, 0, {}).kind).toBe('done');
  });
  it('opens for a wild with the four colours', () => {
    expect(pickerState(wild as never, 2, {})).toEqual({ kind: 'choose', field: 'color', options: [...colours] });
  });
  it('is done once the colour is picked', () => {
    const s = pickerState(wild as never, 2, { color: 'green' });
    expect(s).toMatchObject({ kind: 'done', action: { color: 'green' } });
  });
  it('asks for the second field after the first', () => {
    const acts = colours.flatMap(color => colours.map(discard => play(2, { color, discard })));
    const s = pickerState(acts as never, 2, { color: 'red' });
    expect(s).toMatchObject({ kind: 'choose', field: 'discard' });
  });
  it('closes when the card is no longer legal', () => {
    expect(pickerState([play(1)] as never, 2, {}).kind).toBe('closed');
  });
});

describe('seats and winner', () => {
  it('lists opponents only, with tier and turn', () => {
    const s = seatsState(mk({ current: 2 }), fx());
    expect(s.map(x => x.seat)).toEqual([1, 2]);
    expect(s[1]).toMatchObject({ turn: true, tier: 'warn', count: 20 });
  });
  it('shows the +N kartu ticker on its seat', () => {
    const s = seatsState(mk(), fx({ tickerPlayer: 1, tickerCount: 4 }));
    expect(s.map(x => x.ticker)).toEqual([4, 0]);
  });
  it('marks the catch offender', () => {
    expect(seatsState(mk({ catchWindow: { offender: 1 } }), fx())[0]!.offender).toBe(true);
  });
  it('names the winner from fx during the beat and from the view after', () => {
    expect(winnerState(mk(), fx({ winner: 1, winPop: 0.4 }))).toMatchObject({ seat: 1, pop: 0.4 });
    expect(winnerState(mk({ phase: 'roundOver', winner: 0 }), fx())).toMatchObject({ seat: 0, pop: 1 });
    expect(winnerState(mk(), fx())).toBeNull();
  });
});

describe('seatName', () => {
  it('own seat is "you", names win, falls back to Pemain N', async () => {
    const { seatName } = await import('../../../src/client/hud/seats');
    const { STR } = await import('../../../src/client/hud/strings');
    expect(seatName({ me: 0 }, 0)).toBe(STR.you);
    expect(seatName({ me: 0 }, 2)).toBe(STR.seat(2));
    expect(seatName({ me: 0, names: ['A', 'Budi', undefined] }, 1)).toBe('Budi');
    expect(seatName({ me: 0, names: ['A', 'Budi', undefined] }, 2)).toBe(STR.seat(2));
  });
});
