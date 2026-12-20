import { STRATEGY_INFO, formatSigned, type SessionState, type SimSettings, type StepState, type StrategyName } from '../../../lib/sim';

/** Rough single-worker speeds, used only for estimates before a run has measured its own. */
export const FAST_RPS = 400_000;
export const SLOW_FACTOR = 40;

export const isSlowStep = (s: StepState) => s.kind === 'strategy' && STRATEGY_INFO[s.strategy].slow;
export const isSlowStrategy = (s: StrategyName) => STRATEGY_INFO[s].slow;

/** Seconds the session should take on this machine, before it starts. */
export function estimateSeconds(settings: SimSettings, needsFit: boolean): number {
  const rps = FAST_RPS * Math.max(1, settings.workers);
  let s = needsFit && settings.strategies.includes('perfect') ? settings.fitRounds / rps : 0;
  for (const st of settings.strategies) s += settings.rounds / (isSlowStrategy(st) ? rps / SLOW_FACTOR : rps);
  return s;
}

/** Work weight of a step, so a slow step counts for more of the overall bar. */
const weight = (s: StepState) => s.rounds * (isSlowStep(s) ? SLOW_FACTOR : 1);

export interface Overall {
  fraction: number;
  etaSeconds: number | null;
  elapsed: number;
}

/** Overall progress and ETA across every step, from what has been measured so far. */
export function overallProgress(state: SessionState, now: number): Overall {
  const steps = state.steps;
  const total = steps.reduce((a, s) => a + weight(s), 0) || 1;
  let done = 0;
  for (const s of steps) {
    if (s.status === 'done') done += weight(s);
    else if (s.progress) done += weight(s) * s.progress.fraction;
  }
  const end = state.finishedAt ?? now;
  const elapsed = state.startedAt ? (end - state.startedAt) / 1000 : 0;

  let eta: number | null = null;
  if (state.status === 'running') {
    // Measured rounds/s per speed class (fast counting, slow exact).
    let fast: number | null = null;
    let slow: number | null = null;
    for (const s of steps) {
      const rps = s.result ? s.result.stats.rounds / Math.max(1e-6, s.result.seconds) : s.progress?.roundsPerSecond;
      if (!rps || !Number.isFinite(rps) || (s.progress?.seconds ?? 1) < 0.5) continue;
      if (isSlowStep(s)) slow = rps;
      else fast = rps;
    }
    if (fast == null && slow != null) fast = slow * SLOW_FACTOR;
    if (slow == null && fast != null) slow = fast / SLOW_FACTOR;
    const cur = steps[state.current];
    if (cur?.progress?.etaSeconds != null && fast != null && slow != null) {
      eta = cur.progress.etaSeconds;
      for (const s of steps.slice(state.current + 1)) eta += s.rounds / (isSlowStep(s) ? slow : fast);
    }
  }
  return { fraction: Math.min(1, done / total), etaSeconds: eta, elapsed };
}

export const pct = (v: number, digits = 3) => `${formatSigned(v, digits)}%`;

export function fmtPctPlain(v: number): string {
  if (v === 0) return '0%';
  if (v < 0.01) return '<0.01%';
  if (v < 10) return `${v.toFixed(2)}%`;
  return `${v.toFixed(1)}%`;
}

export const fmtUnits = (v: number, digits = 1) => v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtRate = (rps: number) => {
  if (rps >= 1e6) return `${(rps / 1e6).toFixed(2)}M/s`;
  if (rps >= 1e3) return `${(rps / 1e3).toFixed(rps >= 1e5 ? 0 : 1)}k/s`;
  return `${Math.round(rps)}/s`;
};

/** Sign word for an edge: positive is the player's edge, negative the house's. */
export const edgeWord = (v: number) => (v > 0 ? 'player edge' : v < 0 ? 'house edge' : 'break-even');
