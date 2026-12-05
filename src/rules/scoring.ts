// GDD §4 scoring, match target and standings (AC-11, AC-12, AC-13). Pure; the host keeps per-round totals (ADR-003).
import { CARD_TYPES, type Card } from './cards';
import type { RoomConfig } from './config';
import type { GameState } from './engine';

/** Point value of one card left in a hand (GDD §4.1). */
export function cardPoints(card: Card, config: RoomConfig): number {
  const kind = CARD_TYPES[card.type].kind;
  if (config.mode === 'allWild') return card.type === 'awWild' ? 20 : 50;
  if (kind === 'number') return Number(card.type.slice(1)); // type ids are n0..n10
  return kind === 'action' ? config.actionPointValue : 50;
}

/** The winner's round score: surviving opponents' hands plus `mercyBonus` per mercy-eliminated player (a forfeit adds 0). */
export function roundScore(state: GameState): number {
  if (state.phase !== 'roundOver' || state.winner === null) throw new Error('round is not over');
  let score = 0;
  state.players.forEach((p, i) => {
    if (p.eliminated) score += p.forfeited ? 0 : state.config.mercyBonus;
    else if (i !== state.winner) for (const id of p.hand) score += cardPoints(state.cards[id]!, state.config);
  });
  return score;
}

/** Match target for `players` seated at match start: round(base × N / 6). */
export const targetPoints = (baseTarget: number, players: number) => Math.round((baseTarget * players) / 6);

/**
 * Seat that wins the match after a round, or null. Several crossing → highest total.
 * ponytail: an exact tie at the top returns the lower seat; route it through `standings` if playtests hit it.
 */
export function matchWinner(totals: readonly number[], target: number): number | null {
  let best: number | null = null;
  totals.forEach((t, i) => { if (t >= target && (best === null || t > totals[best]!)) best = i; });
  return best;
}

/** One player's match summary, collected by the host. */
export type StandingRow = { player: number; points: number; roundWins: number; bestRound: number; left: boolean };

/** Final places (GDD §4.3): finishers before leavers; points, round wins, best round; full ties share a dense place. */
export function standings(rows: readonly StandingRow[]): { player: number; place: number }[] {
  const key = (r: StandingRow) => [r.left ? 1 : 0, -r.points, -r.roundWins, -r.bestRound];
  const cmp = (a: StandingRow, b: StandingRow) => {
    const ka = key(a), kb = key(b);
    return ka.reduce((d, v, i) => d || v - kb[i]!, 0);
  };
  const sorted = [...rows].sort((a, b) => cmp(a, b) || a.player - b.player);
  let place = 0;
  return sorted.map((r, i) => ({ player: r.player, place: i > 0 && cmp(sorted[i - 1]!, r) === 0 ? place : ++place }));
}
