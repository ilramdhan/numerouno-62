import type { OfflineView } from '../offline/host';
import type { Fx } from '../scene/animator';
import { createMeter, meterState, type MeterState } from './mercyMeter';
import { STR } from './strings';

export type SeatState = {
  seat: number; count: number; turn: boolean; eliminated: boolean; called: boolean; offender: boolean;
  /** "+N kartu" ticker count (0 = none), from fx. */
  ticker: number; tier: MeterState['tier']; meter: MeterState; showMeter: boolean;
};

/** Pure: one entry per opponent seat (never the viewer), in seat order. */
export function seatsState(view: OfflineView, fx: Readonly<Fx>): SeatState[] {
  const limit = view.config.mercyLimit;
  return view.players.flatMap((p, seat) => seat === view.me ? [] : [{
    seat, count: p.count, turn: view.phase === 'playing' && view.current === seat, eliminated: p.eliminated, called: p.called,
    offender: view.catchWindow?.offender === seat, ticker: fx.tickerPlayer === seat ? fx.tickerCount : 0,
    tier: meterState(p.count, limit).tier, meter: p.eliminated ? meterState(limit, limit) : meterState(p.count, limit), showMeter: view.config.mercyEnabled,
  }]);
}

/** Pure: who the win label names (the fx beat first, then the shown round-over view), with its pop 0..1+. */
export function winnerState(view: OfflineView, fx: Readonly<Fx>): { seat: number; pop: number } | null {
  if (fx.winner >= 0) return { seat: fx.winner, pop: fx.winPop };
  return view.phase === 'roundOver' && view.winner !== null ? { seat: view.winner, pop: 1 } : null;
}

/** Own seat is "you"; `names` (online room display names) beats the "Pemain N" fallback. */
export const seatName = (view: Pick<OfflineView, 'me'> & { names?: readonly (string | undefined)[] }, seat: number): string => seat === view.me ? STR.you : view.names?.[seat] || STR.seat(seat);

/** Top bar of opponent nameplates: name, card count, mini mercy meter, turn ring (gold + marker), tags as words. */
export function createSeats(): { el: HTMLElement; update(v: OfflineView, s: SeatState[]): void } {
  const el = document.createElement('div'); el.className = 'hud-seats'; el.setAttribute('role', 'list');
  type Plate = { root: HTMLElement; name: HTMLElement; info: HTMLElement; tag: HTMLElement; ticker: HTMLElement; meter: ReturnType<typeof createMeter> };
  const plates = new Map<number, Plate>(), keys = new Map<number, string>();
  return { el, update(v, list) {
    for (const s of list) {
      let p = plates.get(s.seat);
      if (!p) {
        const root = document.createElement('div'); root.className = 'hud-seat'; root.setAttribute('role', 'listitem');
        const name = document.createElement('span'); name.className = 'hud-seat-name';
        const info = document.createElement('span'); info.className = 'hud-seat-info';
        const tag = document.createElement('span'); tag.className = 'hud-seat-tag';
        const ticker = document.createElement('span'); ticker.className = 'hud-seat-ticker'; ticker.setAttribute('aria-live', 'polite');
        const meter = createMeter('mini');
        root.append(name, info, meter.el, tag, ticker); el.append(root);
        plates.set(s.seat, p = { root, name, info, tag, ticker, meter });
      }
      const k = JSON.stringify(s) + (v.names?.[s.seat] ?? "");
      if (keys.get(s.seat) === k) continue;
      keys.set(s.seat, k);
      p.root.classList.toggle('turn', s.turn); p.root.classList.toggle('out', s.eliminated); p.root.classList.toggle('offender', s.offender);
      p.name.textContent = `${s.turn ? '▶ ' : ''}${seatName(v, s.seat)}`;
      p.info.textContent = STR.cards(s.count);
      p.tag.textContent = s.eliminated ? STR.out : s.offender ? STR.offender : s.called ? STR.called : '';
      p.ticker.textContent = s.ticker ? STR.ticker(s.ticker) : '';
      p.meter.el.hidden = !s.showMeter; p.meter.update(s.meter);
    }
  } };
}
