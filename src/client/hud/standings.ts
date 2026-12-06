// Pure helpers for the end-of-round overlay and the seat name labels (no DOM). Unit-tested in tests/unit/client/standings.test.ts.

export type StandingInput = {
  names: readonly string[]; counts: readonly number[]; eliminated: readonly boolean[]; totals: readonly number[];
  winner: number; me: number;
  /** Server places (online, match over); else rank is derived from `totals`. */
  places?: readonly { player: number; place: number }[] | null;
};
export type StandingRow = { seat: number; name: string; place: number; total: number; cards: number; eliminated: boolean; winner: boolean; me: boolean };

/** One row per seat, best place first. Without server places: more points ranks higher, equal points share a place, the round winner breaks nothing but sorts first within a tie. */
export function rankStandings(i: StandingInput): StandingRow[] {
  const rows = i.names.map((name, seat): StandingRow => ({
    seat, name, place: 0, total: i.totals[seat] ?? 0, cards: i.counts[seat] ?? 0, eliminated: i.eliminated[seat] ?? false, winner: seat === i.winner, me: seat === i.me,
  }));
  if (i.places) for (const p of i.places) { const r = rows[p.player]; if (r) r.place = p.place; }
  const placed = rows.every(r => r.place > 0);
  rows.sort((a, b) => placed ? a.place - b.place || a.seat - b.seat : b.total - a.total || Number(b.winner) - Number(a.winner) || a.seat - b.seat);
  if (!placed) rows.forEach((r, k) => { r.place = k > 0 && rows[k - 1]!.total === r.total ? rows[k - 1]!.place : k + 1; });
  return rows;
}

/** Match winner for offline totals: the highest total at or over `target`, else null (mirrors rules `matchWinner`; rules never load on the main thread). */
export function matchChampion(totals: readonly number[], target: number): number | null {
  let best: number | null = null;
  totals.forEach((t, i) => { if (t >= target && (best === null || t > totals[best]!)) best = i; });
  return best;
}

/** Offline seat names: the human is undefined ("Kamu"), bots are "Bot Santai", numbered only when a level repeats. `label` maps a bot level to its display word. */
export function botNames(seats: readonly string[], label: (level: string) => string): (string | undefined)[] {
  const total = new Map<string, number>(), seen = new Map<string, number>();
  for (const s of seats) total.set(s, (total.get(s) ?? 0) + 1);
  return seats.map(s => {
    if (s === 'human') return undefined;
    const n = (seen.get(s) ?? 0) + 1; seen.set(s, n);
    return total.get(s)! > 1 ? `${label(s)} ${n}` : label(s);
  });
}
