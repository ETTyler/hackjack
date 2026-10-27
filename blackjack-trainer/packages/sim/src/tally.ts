/** Raw, mergeable totals from one or more chunks of simulated rounds. Amounts are in betting units. */
export interface Tally {
  rounds: number;
  /** Sum of initial bets (before doubles and splits); the denominator of the player edge. */
  wagered: number;
  net: number;
  sumSquares: number;
  /** Largest peak-to-trough fall within each completed session. */
  drawdowns: number[];
  ruinedSessions: number;
}

export function emptyTally(): Tally {
  return { rounds: 0, wagered: 0, net: 0, sumSquares: 0, drawdowns: [], ruinedSessions: 0 };
}

export function mergeTallies(tallies: readonly Tally[]): Tally {
  const out = emptyTally();
  for (const t of tallies) {
    out.rounds += t.rounds;
    out.wagered += t.wagered;
    out.net += t.net;
    out.sumSquares += t.sumSquares;
    out.ruinedSessions += t.ruinedSessions;
    for (const d of t.drawdowns) out.drawdowns.push(d);
  }
  return out;
}

export interface Stats {
  rounds: number;
  avgBet: number;
  /** Net result as a percentage of initial bets: negative = house edge, positive = player edge. */
  edgePct: number;
  /** One standard error of edgePct. */
  edgeSePct: number;
  evPer100: number;
  sdPer100: number;
  /** Rounds needed for the expected win to equal one standard deviation; null when EV <= 0. */
  n0: number | null;
  /** Long-run risk of ruin for `bankroll` units, from the diffusion approximation exp(-2·EV·B/variance). */
  riskOfRuinPct: number;
  sessions: number;
  sessionLength: number;
  bankroll: number;
  /** Share of sessions whose running result fell to -bankroll at some point. */
  sessionRuinPct: number;
  drawdownMedian: number;
  drawdownP95: number;
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted.at(i)!;
}

export function summarize(t: Tally, sessionLength: number, bankroll: number): Stats {
  const n = Math.max(1, t.rounds);
  const mean = t.net / n;
  const variance = Math.max(0, t.sumSquares / n - mean * mean);
  const sd = Math.sqrt(variance);
  const avgBet = t.wagered / n;
  const sorted = [...t.drawdowns].sort((a, b) => a - b);
  return {
    rounds: t.rounds,
    avgBet,
    edgePct: (100 * t.net) / Math.max(1, t.wagered),
    edgeSePct: (100 * sd) / Math.sqrt(n) / Math.max(avgBet, Number.MIN_VALUE),
    evPer100: 100 * mean,
    sdPer100: 10 * sd,
    n0: mean > 0 ? variance / (mean * mean) : null,
    riskOfRuinPct: mean > 0 && variance > 0 ? 100 * Math.exp((-2 * mean * bankroll) / variance) : 100,
    sessions: t.drawdowns.length,
    sessionLength,
    bankroll,
    sessionRuinPct: t.drawdowns.length ? (100 * t.ruinedSessions) / t.drawdowns.length : 0,
    drawdownMedian: quantile(sorted, 0.5),
    drawdownP95: quantile(sorted, 0.95),
  };
}
