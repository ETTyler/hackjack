/**
 * Planner maths for the bankroll lens: turns the simulator's per-round figures (in betting units) into the
 * pounds-and-hours a player plans with. Nothing here simulates; it only rescales the simulator's Stats.
 */
import { STRATEGY_INFO, type SessionState, type Stats, type StepState, type StrategyName } from '../../../lib/sim';

export interface Plan {
  /** £ per betting unit. */
  unit: number;
  handsPerHour: number;
  /** Target bankroll in £. */
  bankroll: number;
  /** Hours shown on the expected-path chart. */
  horizonHours: number;
}

export const DEFAULT_PLAN: Plan = { unit: 10, handsPerHour: 100, bankroll: 10_000, horizonHours: 200 };

export interface Lens {
  strategy: StrategyName;
  /** 'live' while the step is running, 'final' once it finished, 'partial' if stopped part-way. */
  phase: 'live' | 'final' | 'partial';
  stats: Stats;
  /** Rounds played for these figures. */
  rounds: number;
  /** £ per hour. */
  hourlyWin: number;
  hourlySd: number;
  /** Hours for the expected win to equal one SD (N0 / hands per hour); null when EV <= 0. */
  hoursToN0: number | null;
  drawdownMedian: number;
  drawdownP95: number;
  /** 1 SE of EV per 100 hands, in units. */
  evSePer100: number;
}

export function lensFor(step: StepState, plan: Plan): Lens | null {
  const stats = step.result?.stats ?? step.progress?.stats;
  if (!stats || stats.rounds <= 0) return null;
  const phase = step.result ? 'final' : step.status === 'running' ? 'live' : 'partial';
  const perHour = plan.handsPerHour / 100;
  return {
    strategy: step.strategy,
    phase,
    stats,
    rounds: stats.rounds,
    hourlyWin: stats.evPer100 * perHour * plan.unit,
    hourlySd: stats.sdPer100 * Math.sqrt(perHour) * plan.unit,
    hoursToN0: stats.n0 == null ? null : stats.n0 / plan.handsPerHour,
    drawdownMedian: stats.drawdownMedian * plan.unit,
    drawdownP95: stats.drawdownP95 * plan.unit,
    evSePer100: (10 * stats.sdPer100) / Math.sqrt(stats.rounds),
  };
}

/** One lens per strategy step that has figures, in run order. */
export function lenses(state: SessionState, plan: Plan): Lens[] {
  return state.steps.filter((s) => s.kind === 'strategy').map((s) => lensFor(s, plan)).filter((l): l is Lens => l !== null);
}

export const bankrollUnits = (plan: Plan) => Math.max(10, Math.min(1_000_000, Math.round(plan.bankroll / Math.max(0.01, plan.unit))));

/** Expected cumulative win (£) and its SD after `hours`, from EV and SD per 100 hands. */
export function pathAt(stats: Stats, plan: Plan, hours: number): { mean: number; sd: number } {
  const hands = hours * plan.handsPerHour;
  return { mean: (stats.evPer100 / 100) * hands * plan.unit, sd: stats.sdPer100 * Math.sqrt(hands / 100) * plan.unit };
}

/** Rough single-worker speed, only for estimates before a run has measured its own. */
const FAST_RPS = 400_000;
export const SLOW_FACTOR = 40;
export const stepWeight = (s: StepState) => s.rounds * (s.kind === 'strategy' && STRATEGY_INFO[s.strategy].slow ? SLOW_FACTOR : 1);

export function estimateSeconds(strategies: StrategyName[], rounds: number, workers: number, fitRounds: number): number {
  const rps = FAST_RPS * Math.max(1, workers);
  let s = fitRounds / rps;
  for (const st of strategies) s += rounds / (STRATEGY_INFO[st].slow ? rps / SLOW_FACTOR : rps);
  return s;
}

/** Overall progress across steps, weighting slow steps by their cost. */
export function overall(state: SessionState, now: number): { fraction: number; elapsed: number; eta: number | null } {
  const total = state.steps.reduce((a, s) => a + stepWeight(s), 0) || 1;
  let done = 0;
  for (const s of state.steps) done += stepWeight(s) * (s.status === 'done' ? 1 : (s.progress?.fraction ?? 0));
  const elapsed = state.startedAt ? ((state.finishedAt ?? now) - state.startedAt) / 1000 : 0;
  let eta: number | null = null;
  if (state.status === 'running') {
    const cur = state.steps[state.current];
    const p = cur?.progress;
    if (cur && p && p.roundsPerSecond > 0 && p.etaSeconds != null) {
      // Remaining time of this step, plus later steps at the speed measured here, scaled by their relative cost.
      const costPerRound = stepWeight(cur) / Math.max(1, cur.rounds);
      let later = 0;
      for (let i = state.current + 1; i < state.steps.length; i++) later += stepWeight(state.steps[i]!);
      eta = p.etaSeconds + later / costPerRound / p.roundsPerSecond;
    }
  }
  return { fraction: done / total, elapsed, eta };
}

const gbp0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const gbp2 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** £ amount; pence below £100. Uses a true minus sign. */
export function gbp(n: number, signed = false): string {
  const a = Math.abs(n);
  const s = (a < 100 ? gbp2 : gbp0).format(a);
  if (Number(a.toFixed(a < 100 ? 2 : 0)) === 0) return s;
  return n < 0 ? `−${s}` : signed ? `+${s}` : s;
}

export function hours(h: number | null): string {
  if (h == null || !Number.isFinite(h)) return '—';
  if (h >= 10_000) return `${Math.round(h / 1000)}k h`;
  if (h >= 100) return `${Math.round(h).toLocaleString('en-GB')} h`;
  return `${h.toFixed(1)} h`;
}

export function pct(n: number, digits = 1): string {
  if (n > 0 && n < 0.05 && digits <= 1) return '<0.1%';
  return `${n.toFixed(digits)}%`;
}
