/**
 * View-model helpers for the Strategy race page: turns a SessionState (or the plan for the current settings)
 * into one lane per strategy, works out the time estimates, the shared edge axis and the pairwise gaps.
 * Pure functions; no simulation logic lives here.
 */
import {
  DEFAULT_SETTINGS,
  LIMITS,
  STRATEGY_INFO,
  planSteps,
  type SessionState,
  type SimSettings,
  type Stats,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';

export type LaneStatus = 'queued' | 'running' | 'done' | 'stopped' | 'error';

export interface Lane {
  strategy: StrategyName;
  status: LaneStatus;
  /** Live stats while running, final stats when done, partial stats when stopped; null before any rounds. */
  stats: Stats | null;
  roundsTotal: number;
  fraction: number;
  roundsPerSecond: number;
  seconds: number;
  etaSeconds: number | null;
  /** Position in run order (0-based), used to break ties and to order lanes with no data. */
  runIndex: number;
  /** Estimated seconds left for this lane (queued: whole run, running: ETA, finished: 0). */
  estimateSeconds: number | null;
}

/** Rough rounds per second per worker on a typical laptop, used before a run has measured anything. */
const PRIOR_RATE = { fast: 450_000, slow: 11_000 } as const;
/** Exact strategies are about this many times slower than counting ones (STRATEGY_INFO.slow). */
const SLOW_FACTOR = 40;

const isSlow = (s: StrategyName) => STRATEGY_INFO[s].slow;

/** Measured rounds/sec per speed class from this session's steps (calibrate counts as a fast run). */
function measuredRates(steps: StepState[]): { fast: number | null; slow: number | null } {
  let fast: number | null = null;
  let slow: number | null = null;
  for (const s of steps) {
    const p = s.progress;
    if (!p || p.seconds < 1 || p.roundsPerSecond <= 0) continue;
    if (isSlow(s.strategy) && s.kind === 'strategy') slow = p.roundsPerSecond;
    else fast = p.roundsPerSecond;
  }
  return { fast, slow };
}

function rateFor(strategy: StrategyName, workers: number, measured: { fast: number | null; slow: number | null }): number {
  if (isSlow(strategy)) return measured.slow ?? (measured.fast ? measured.fast / SLOW_FACTOR : PRIOR_RATE.slow * workers);
  return measured.fast ?? (measured.slow ? measured.slow * SLOW_FACTOR : PRIOR_RATE.fast * workers);
}

function stepEstimate(step: StepState, workers: number, measured: { fast: number | null; slow: number | null }): number | null {
  if (step.status === 'done' || step.status === 'stopped' || step.status === 'error') return 0;
  if (step.status === 'running') {
    if (step.progress?.etaSeconds != null) return step.progress.etaSeconds;
    return step.rounds / rateFor(step.strategy, workers, measured);
  }
  return step.rounds / rateFor(step.strategy, workers, measured);
}

/** The steps to show: the session's when it has run, otherwise the plan for the current settings. */
export function viewSteps(state: SessionState, settings: SimSettings): StepState[] {
  return state.settings ? state.steps : planSteps(settings);
}

export function buildLanes(steps: StepState[], workers: number): Lane[] {
  const measured = measuredRates(steps);
  return steps
    .filter((s) => s.kind === 'strategy')
    .map((s, runIndex): Lane => {
      const p = s.progress;
      const stats = s.result?.stats ?? (p && p.roundsDone > 0 ? p.stats : null);
      return {
        strategy: s.strategy,
        status: s.status,
        stats,
        roundsTotal: s.rounds,
        fraction: s.status === 'done' ? 1 : (p?.fraction ?? 0),
        roundsPerSecond: p?.roundsPerSecond ?? 0,
        seconds: s.result?.seconds ?? p?.seconds ?? 0,
        etaSeconds: p?.etaSeconds ?? null,
        runIndex,
        estimateSeconds: stepEstimate(s, workers, measured),
      };
    });
}

/** Total estimated seconds left across every step (calibration included). */
export function totalEstimate(steps: StepState[], workers: number): number | null {
  const measured = measuredRates(steps);
  let total = 0;
  for (const s of steps) {
    const e = stepEstimate(s, workers, measured);
    if (e == null) return null;
    total += e;
  }
  return total;
}

/** Lanes ordered by current edge (best first); lanes with no data yet follow in run order. */
export function rankLanes(lanes: Lane[]): Lane[] {
  return [...lanes].sort((a, b) => {
    if (a.stats && b.stats) return b.stats.edgePct - a.stats.edgePct || a.runIndex - b.runIndex;
    if (a.stats) return -1;
    if (b.stats) return 1;
    return a.runIndex - b.runIndex;
  });
}

// ── Axis ─────────────────────────────────────────────────────────────────────────

export interface Domain {
  min: number;
  max: number;
  step: number;
}

const STEPS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];
/** The edge axis never zooms out further than this, so one noisy early estimate cannot squash the others. */
export const AXIS_LIMIT = 8;

export function niceDomain(lo: number, hi: number, minSpan = 0.5): Domain {
  lo = Math.max(-AXIS_LIMIT, Math.min(lo, 0));
  hi = Math.min(AXIS_LIMIT, Math.max(hi, 0));
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = Math.min(lo, mid - minSpan / 2);
    hi = Math.max(hi, mid + minSpan / 2);
  }
  const span = hi - lo;
  const step = STEPS.find((s) => span / s <= 7) ?? 10;
  return { min: Math.floor(lo / step - 1e-9) * step, max: Math.ceil(hi / step + 1e-9) * step, step };
}

export function ticks(d: Domain): number[] {
  const out: number[] = [];
  for (let v = d.min; v <= d.max + d.step / 2; v += d.step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Percentage position (0–100) of a value on the domain, clamped. */
export const pos = (d: Domain, v: number) => Math.max(0, Math.min(100, ((v - d.min) / (d.max - d.min)) * 100));

export function formatTick(v: number, step: number): string {
  const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return '0';
  return `${v < 0 ? '−' : '+'}${s}`;
}

// ── Gaps ─────────────────────────────────────────────────────────────────────────

export type GapMetric = 'edge' | 'ev';

export interface Gap {
  a: Lane;
  b: Lane;
  diff: number;
  se: number;
  z: number;
  verdict: 'clearly-better' | 'clearly-worse' | 'leaning-better' | 'leaning-worse' | 'noise';
  provisional: boolean;
}

/** Value and 1 SE of a lane on the chosen metric. EV/100 SE = 100·SD/√n = edge SE × average bet. */
export function metricOf(s: Stats, metric: GapMetric): { v: number; se: number } {
  return metric === 'edge' ? { v: s.edgePct, se: s.edgeSePct } : { v: s.evPer100, se: s.edgeSePct * s.avgBet };
}

export function gapOf(a: Lane, b: Lane, metric: GapMetric): Gap | null {
  if (!a.stats || !b.stats) return null;
  const ma = metricOf(a.stats, metric);
  const mb = metricOf(b.stats, metric);
  const diff = ma.v - mb.v;
  const se = Math.sqrt(ma.se ** 2 + mb.se ** 2);
  const z = se > 0 ? diff / se : 0;
  const verdict = z >= 2 ? 'clearly-better' : z <= -2 ? 'clearly-worse' : z >= 1 ? 'leaning-better' : z <= -1 ? 'leaning-worse' : 'noise';
  return { a, b, diff, se, z, verdict, provisional: a.status !== 'done' || b.status !== 'done' };
}

// ── Settings persistence ─────────────────────────────────────────────────────────

const STORAGE_KEY = 'hackjack.sim.option4.settings.v1';

export function loadSettings(fallbackWorkers: number): SimSettings {
  const base: SimSettings = { ...DEFAULT_SETTINGS, strategies: ['flat', 'counter', 'perfect'], rounds: 200_000, workers: fallbackWorkers };
  if (typeof localStorage === 'undefined') return base;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<SimSettings>;
    return { ...base, ...saved, rules: { ...base.rules, ...(saved.rules ?? {}) } };
  } catch {
    return base;
  }
}

export function saveSettings(s: SimSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: settings just won't persist */
  }
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export { LIMITS };
