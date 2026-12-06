// Post-game + name-label glue, lazy-loaded with the HUD: owns offline match totals, builds the end overlay and the seat labels.
import type { ServerMessage } from '@numerouno/protocol';
import type { OfflineView } from '../offline/host';
import { createEndOverlay } from './endOverlay';
import { createNameLabels, type Project } from './nameLabels';
import { seatName } from './seats';
import { matchChampion, rankStandings } from './standings';

type RoundEnd = Extract<ServerMessage, { type: 'roundEnd' }>;
export type PostgameOpts = { project: Project; onNext(): void; onRematch(): void; onMenu?: () => void };

/** `frame` runs every draw; `online(end)` shows (or with null hides) the server's round-end result. */
export function createPostgame(parent: HTMLElement, o: PostgameOpts) {
  const labels = createNameLabels(parent);
  let totals: number[] = [], shown = -1, isOnline = false, lastView: OfflineView | undefined;
  const reset = (): void => { totals = []; shown = -1; };
  const names = (v: OfflineView): string[] => v.players.map((_, i) => seatName(v, i));
  const overlay = createEndOverlay(parent, {
    // Online keeps the overlay up showing "waiting for others" until the server's next round hides it.
    next: () => { shown = -1; if (!isOnline) overlay.hide(); o.onNext(); }, rematch: () => { reset(); if (!isOnline) overlay.hide(); o.onRematch(); },
    ...(o.onMenu ? { menu: () => { overlay.hide(); o.onMenu!(); } } : {}),
  });
  const online = (end: RoundEnd | null): void => {
    isOnline = true;
    if (!end) { overlay.hide(); return; }
    const v = lastView; if (!v) return;
    const over = end.matchWinner !== null;
    overlay.show({
      rows: rankStandings({ names: names(v), counts: v.players.map(p => p.count), eliminated: v.players.map(p => p.eliminated), totals: end.totals, winner: end.winner, me: v.me, places: end.standings }),
      target: end.target, matchOver: over, winnerName: seatName(v, over ? end.matchWinner! : end.winner), score: end.score, canNext: !over, canRematch: over,
    });
  };
  return {
    online,
    resetTotals: reset,
    frame(v: OfflineView, idle: boolean, project: Project): void {
      lastView = v;
      labels.update(v, project);
      if (isOnline) return; // the adapter calls online() itself
      if (v.phase === 'playing') { if (shown >= 0) { shown = -1; overlay.hide(); } return; }
      if (!idle || !v.result || shown === v.seq) return;
      shown = v.seq;
      const n = v.players.length; if (totals.length !== n) totals = Array(n).fill(0);
      totals[v.result.winner]! += v.result.score;
      const champ = matchChampion(totals, v.result.target);
      overlay.show({
        rows: rankStandings({ names: names(v), counts: v.players.map(p => p.count), eliminated: v.players.map(p => p.eliminated), totals, winner: v.result.winner, me: v.me }),
        target: v.result.target, matchOver: champ !== null, winnerName: seatName(v, champ ?? v.result.winner), score: v.result.score, canNext: champ === null, canRematch: champ !== null,
      });
    },
    /** Online "ready" was sent: lock the buttons that wait on others. */
    wait: () => overlay.wait(),
    destroy(): void { labels.destroy(); overlay.hide(); },
  };
}
