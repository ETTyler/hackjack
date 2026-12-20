/**
 * Sweep definitions for option 6: which rule variable is swept, the values it takes, and how a sweep is turned
 * into a queue of simulator sessions. No simulation logic lives here; every number comes from lib/sim.
 */
import {
  DEFAULT_SETTINGS,
  LIMITS,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  findModel,
  planSteps,
  type SessionState,
  type SimSettings,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';

export type Rules = SimSettings['rules'];

export type SweepVar = 'penetration' | 'decks' | 'payout' | 'dealer' | 'surrender' | 'das' | 'resplitAces';

export interface SweepVarInfo {
  id: SweepVar;
  /** Axis / sentence name. */
  name: string;
  /** Unit or note shown with the axis. */
  axis: string;
  /** The fixed rule input this sweep takes over. */
  rule: keyof Rules;
}

export const SWEEP_VARS: Record<SweepVar, SweepVarInfo> = {
  penetration: { id: 'penetration', name: 'Penetration', axis: 'Penetration (share of the shoe dealt)', rule: 'penetration' },
  decks: { id: 'decks', name: 'Deck count', axis: 'Decks in the shoe', rule: 'decks' },
  payout: { id: 'payout', name: 'Blackjack payout', axis: 'Blackjack payout', rule: 'blackjackPayout' },
  dealer: { id: 'dealer', name: 'Soft 17 rule', axis: 'Dealer on soft 17', rule: 'dealerHitsSoft17' },
  surrender: { id: 'surrender', name: 'Late surrender', axis: 'Late surrender', rule: 'surrender' },
  das: { id: 'das', name: 'Double after split', axis: 'Double after split', rule: 'doubleAfterSplit' },
  resplitAces: { id: 'resplitAces', name: 'Resplit aces', axis: 'Resplit aces', rule: 'resplitAces' },
};

export const SWEEP_VAR_ORDER: SweepVar[] = ['penetration', 'decks', 'payout', 'dealer', 'surrender', 'das', 'resplitAces'];

export interface SweepConfig {
  variable: SweepVar;
  /** Penetration range, in whole percent. */
  penFrom: number;
  penTo: number;
  penStep: number;
  /** Deck counts to include. */
  decks: number[];
}

export interface SweepPoint {
  key: string;
  /** Short label for axis ticks and grid rows. */
  label: string;
  apply: (rules: Rules) => Rules;
}

/** Penetration values for a range, clamped to the engine limits, at most 20 points. */
export function penetrationValues(from: number, to: number, step: number): number[] {
  const lo = Math.max(LIMITS.penetration.min * 100, Math.min(from, to));
  const hi = Math.min(LIMITS.penetration.max * 100, Math.max(from, to));
  const st = Math.max(1, Math.abs(step) || 1);
  const out: number[] = [];
  for (let v = lo; v <= hi + 1e-9 && out.length < 20; v += st) out.push(Math.round(v * 10) / 10);
  return out;
}

export function sweepPoints(c: SweepConfig): SweepPoint[] {
  switch (c.variable) {
    case 'penetration':
      return penetrationValues(c.penFrom, c.penTo, c.penStep).map((p) => ({
        key: `pen${p}`,
        label: `${p}%`,
        apply: (r) => ({ ...r, penetration: p / 100 }),
      }));
    case 'decks':
      return [...c.decks]
        .sort((a, b) => a - b)
        .map((d) => ({ key: `d${d}`, label: `${d} deck${d === 1 ? '' : 's'}`, apply: (r) => ({ ...r, decks: d }) }));
    case 'payout':
      return [
        { key: '3to2', label: '3:2', apply: (r) => ({ ...r, blackjackPayout: 1.5 as const }) },
        { key: '6to5', label: '6:5', apply: (r) => ({ ...r, blackjackPayout: 1.2 as const }) },
      ];
    case 'dealer':
      return [
        { key: 's17', label: 'Stands (S17)', apply: (r) => ({ ...r, dealerHitsSoft17: false }) },
        { key: 'h17', label: 'Hits (H17)', apply: (r) => ({ ...r, dealerHitsSoft17: true }) },
      ];
    case 'surrender':
      return [
        { key: 'nols', label: 'Off', apply: (r) => ({ ...r, surrender: 'none' as const }) },
        { key: 'ls', label: 'Late', apply: (r) => ({ ...r, surrender: 'late' as const }) },
      ];
    case 'das':
      return [
        { key: 'nodas', label: 'Off', apply: (r) => ({ ...r, doubleAfterSplit: false }) },
        { key: 'das', label: 'On', apply: (r) => ({ ...r, doubleAfterSplit: true }) },
      ];
    case 'resplitAces':
      return [
        { key: 'norsa', label: 'Off', apply: (r) => ({ ...r, resplitAces: false }) },
        { key: 'rsa', label: 'On', apply: (r) => ({ ...r, resplitAces: true }) },
      ];
  }
}

/** Every setting the page owns. */
export interface LabSettings {
  sweep: SweepConfig;
  strategies: StrategyName[];
  rules: Rules;
  /** Rounds per counting strategy (flat, ramp, counter). */
  rounds: number;
  /** Rounds per exact strategy (exact-flat, exact-play, perfect), which run about 40x slower. */
  exactRounds: number;
  seed: number;
  bankroll: number;
  sessionLength: number;
  workers: number;
  fitRounds: number;
  /** 'value': each sweep value in turn; 'fast-first': counting strategies across the sweep, then exact ones. */
  order: 'value' | 'fast-first';
}

export const DEFAULT_LAB: LabSettings = {
  sweep: { variable: 'penetration', penFrom: 50, penTo: 90, penStep: 5, decks: [1, 2, 6, 8] },
  strategies: ['flat', 'counter'],
  rules: DEFAULT_SETTINGS.rules,
  rounds: 500_000,
  exactRounds: 20_000,
  seed: DEFAULT_SETTINGS.seed,
  bankroll: DEFAULT_SETTINGS.bankroll,
  sessionLength: DEFAULT_SETTINGS.sessionLength,
  workers: 2,
  fitRounds: DEFAULT_SETTINGS.fitRounds,
  order: 'value',
};

export type Group = 'fast' | 'slow';

/** One session in the queue: one sweep value and one speed group of strategies. */
export interface Job {
  id: string;
  valueIndex: number;
  group: Group;
  settings: SimSettings;
}

export const isSlow = (s: StrategyName) => STRATEGY_INFO[s].slow;

export function buildJobs(lab: LabSettings, points: SweepPoint[]): Job[] {
  const chosen = STRATEGY_ORDER.filter((s) => lab.strategies.includes(s));
  const fast = chosen.filter((s) => !isSlow(s));
  const slow = chosen.filter(isSlow);
  const make = (i: number, group: Group): Job | null => {
    const strategies = group === 'fast' ? fast : slow;
    if (!strategies.length) return null;
    return {
      id: `${points[i]!.key}-${group}`,
      valueIndex: i,
      group,
      settings: {
        rules: points[i]!.apply(lab.rules),
        strategies,
        rounds: group === 'fast' ? lab.rounds : lab.exactRounds,
        seed: lab.seed,
        bankroll: lab.bankroll,
        sessionLength: lab.sessionLength,
        workers: lab.workers,
        fitRounds: lab.fitRounds,
      },
    };
  };
  const jobs: (Job | null)[] = [];
  if (lab.order === 'value') {
    points.forEach((_, i) => jobs.push(make(i, 'fast'), make(i, 'slow')));
  } else {
    points.forEach((_, i) => jobs.push(make(i, 'fast')));
    points.forEach((_, i) => jobs.push(make(i, 'slow')));
  }
  return jobs.filter((j): j is Job => j !== null);
}

/** Model readiness for perfect play at one rule set. */
export function modelStatus(rules: Rules): 'bundled' | 'browser' | 'missing' {
  const m = findModel(rules);
  return m ? m.source : 'missing';
}

// ── Work, rates and ETA ────────────────────────────────────────────────

export type Kind = 'fast' | 'slow' | 'calibrate';

export const stepKind = (s: StepState): Kind => (s.kind === 'calibrate' ? 'calibrate' : isSlow(s.strategy) ? 'slow' : 'fast');

/** Relative cost of one round, for the overall progress bar before real speeds are known. */
const COST: Record<Kind, number> = { fast: 1, slow: 40, calibrate: 1.3 };
/** Rounds per second per worker assumed before anything has been measured. */
const ASSUMED_FAST_RPS = 350_000;

export type Rates = Partial<Record<Kind, number>>;

/** Measured rounds per second for each kind of step, from the most recent step of that kind. */
export function measureRates(states: (SessionState | null)[]): Rates {
  const rates: Rates = {};
  for (const st of states) {
    if (!st) continue;
    for (const s of st.steps) {
      const k = stepKind(s);
      if (s.result && s.result.seconds > 0.3) rates[k] = s.result.stats.rounds / s.result.seconds;
      else if (s.status === 'running' && s.progress && s.progress.seconds > 1 && s.progress.roundsPerSecond > 0) rates[k] = s.progress.roundsPerSecond;
    }
  }
  return rates;
}

function rateFor(k: Kind, rates: Rates, workers: number): number {
  if (rates[k]) return rates[k]!;
  const fast = rates.fast ?? (rates.calibrate ? rates.calibrate * 1.3 : ASSUMED_FAST_RPS * Math.max(1, workers));
  return fast / COST[k];
}

export interface Totals {
  workDone: number;
  workTotal: number;
  /** Seconds left, from measured speeds where known. */
  secondsLeft: number;
  cellsDone: number;
  cellsTotal: number;
  fits: number;
}

/** Overall progress of a queue. Steps of jobs not yet started come from `planSteps`. */
export function totals(jobs: Job[], states: (SessionState | null)[], rates: Rates, workers: number): Totals {
  let workDone = 0;
  let workTotal = 0;
  let secondsLeft = 0;
  let cellsDone = 0;
  let cellsTotal = 0;
  let fits = 0;
  jobs.forEach((job, j) => {
    const st = states[j];
    const steps = st && st.steps.length ? st.steps : planSteps(job.settings);
    for (const s of steps) {
      const k = stepKind(s);
      const done = s.result ? s.rounds : s.progress ? s.progress.roundsDone : 0;
      workTotal += s.rounds * COST[k];
      workDone += Math.min(done, s.rounds) * COST[k];
      if (k === 'calibrate') fits++;
      else {
        cellsTotal++;
        if (s.result) cellsDone++;
      }
      if (!s.result) secondsLeft += Math.max(0, s.rounds - done) / rateFor(k, rates, workers);
    }
  });
  return { workDone, workTotal, secondsLeft, cellsDone, cellsTotal, fits };
}

/** Rough duration of a queue before it starts. */
export function estimateSeconds(jobs: Job[], workers: number): number {
  return totals(jobs, jobs.map(() => null), {}, workers).secondsLeft;
}
