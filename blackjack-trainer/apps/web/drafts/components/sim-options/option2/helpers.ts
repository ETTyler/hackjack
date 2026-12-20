/** Pure helpers for the guided-wizard simulator page: run-time estimates, verdict wording and rule comparison. */
import type { Rules } from '@bj/engine';
import {
  STRATEGY_INFO,
  formatCompact,
  formatDuration,
  formatSigned,
  type Stats,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';

/* ── Speed estimates ─────────────────────────────────────── */

export type SpeedClass = 'fast' | 'exact' | 'calibrate';
export type Rates = Record<SpeedClass, number>;

/** Rounds a second per worker before this browser has measured anything (README: 300k–1M fast, ~40x slower exact). */
export const DEFAULT_RATES: Rates = { fast: 400_000, exact: 10_000, calibrate: 300_000 };
const RATE_KEY = 'hackjack.simOption2.rates.v1';

export function loadRates(): Rates {
  if (typeof localStorage === 'undefined') return DEFAULT_RATES;
  try {
    const stored = JSON.parse(localStorage.getItem(RATE_KEY) ?? '{}') as Partial<Rates>;
    return { ...DEFAULT_RATES, ...stored };
  } catch {
    return DEFAULT_RATES;
  }
}

/** Remembers the measured speed of a finished step so later estimates fit this machine. */
export function recordRate(cls: SpeedClass, roundsPerSecond: number, workers: number): Rates {
  const rates = loadRates();
  const perWorker = roundsPerSecond / Math.max(1, workers);
  if (!Number.isFinite(perWorker) || perWorker <= 0) return rates;
  const measured = typeof localStorage !== 'undefined' && localStorage.getItem(RATE_KEY) !== null;
  const next = { ...rates, [cls]: measured ? rates[cls] * 0.4 + perWorker * 0.6 : perWorker };
  try {
    localStorage.setItem(RATE_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: estimates stay at the defaults */
  }
  return next;
}

export function speedClass(step: Pick<StepState, 'kind' | 'strategy'>): SpeedClass {
  if (step.kind === 'calibrate') return 'calibrate';
  return STRATEGY_INFO[step.strategy].slow ? 'exact' : 'fast';
}

export function estimateStepSeconds(step: Pick<StepState, 'kind' | 'strategy' | 'rounds'>, workers: number, rates: Rates): number {
  return step.rounds / (rates[speedClass(step)] * Math.max(1, workers));
}

/** "about 3 minutes", "about 40 seconds", "under 5 seconds". */
export function aboutDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'an unknown time';
  if (seconds < 5) return 'under 5 seconds';
  if (seconds < 60) return `about ${Math.round(seconds / 5) * 5} seconds`;
  const minutes = seconds / 60;
  if (minutes < 1.5) return 'about a minute';
  if (minutes < 60) return `about ${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  if (hours < 1.5) return 'about an hour';
  return `about ${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hours`;
}

export { formatDuration };

/* ── Verdict wording ─────────────────────────────────────── */

export type Metric = 'ev' | 'edge';

export const METRIC_LABEL: Record<Metric, string> = { ev: 'EV per 100 hands', edge: 'Player edge' };

export function metricValue(s: Stats, m: Metric): number {
  return m === 'ev' ? s.evPer100 : s.edgePct;
}

/** One standard error of the metric. For EV per 100 hands: 100·sd/√n = 10·SD100/√n. */
export function metricSe(s: Stats, m: Metric): number {
  return m === 'ev' ? (10 * s.sdPer100) / Math.sqrt(Math.max(1, s.rounds)) : s.edgeSePct;
}

export function formatMetric(v: number, m: Metric): string {
  return m === 'ev' ? `${formatSigned(v, 2)} units` : `${formatSigned(v, 3)}%`;
}

export function formatMetricPlain(v: number, m: Metric): string {
  return m === 'ev' ? `${Math.abs(v).toFixed(2)} units per 100 hands` : `${Math.abs(v).toFixed(3)} percentage points`;
}

export interface Gap {
  gap: number;
  se: number;
  /** Gap in standard errors. */
  z: number;
  level: 'noise' | 'likely' | 'clear';
}

/** Compares a against b; the runs are treated as independent, so the SE of the gap is √(SEa² + SEb²). */
export function compareStats(a: Stats, b: Stats, m: Metric): Gap {
  const gap = metricValue(a, m) - metricValue(b, m);
  const se = Math.hypot(metricSe(a, m), metricSe(b, m));
  const z = se > 0 ? Math.abs(gap) / se : Infinity;
  return { gap, se, z, level: z < 2 ? 'noise' : z < 4 ? 'likely' : 'clear' };
}

export const LEVEL_WORDS: Record<Gap['level'], string> = {
  noise: 'within noise',
  likely: 'probably real',
  clear: 'clear',
};

/** Rounds per strategy needed for this gap to reach about 3 SE, if the gap holds. */
export function roundsToSeparate(rounds: number, z: number, target = 3): number | null {
  if (!Number.isFinite(z) || z <= 0) return null;
  return rounds * (target / z) ** 2;
}

export function zText(z: number): string {
  return Number.isFinite(z) ? `${z < 10 ? z.toFixed(1) : Math.round(z)} SE` : 'no noise';
}

/* ── Status sentence ─────────────────────────────────────── */

const VERB: Record<StrategyName, string> = {
  flat: 'Playing flat-bet rounds',
  ramp: 'Playing bet-ramp rounds',
  counter: 'Counting with Hi-Lo',
  'exact-flat': 'Working out exact decisions at a flat bet',
  'exact-play': 'Playing exact decisions with Hi-Lo bets',
  perfect: 'Playing perfect-information rounds',
};

export function stepVerb(step: Pick<StepState, 'kind' | 'strategy'>): string {
  return step.kind === 'calibrate' ? 'Fitting the edge model that perfect play needs (flat-bet calibration)' : VERB[step.strategy];
}

export function roundsOf(done: number, total: number): string {
  return `${formatCompact(done)} of ${formatCompact(total)}`;
}

/* ── Rules ───────────────────────────────────────────────── */

type RuleKey = keyof Rules;

const RULE_TEXT: { [K in RuleKey]: (r: Rules) => string } = {
  decks: (r) => `${r.decks} deck${r.decks === 1 ? '' : 's'}`,
  dealerHitsSoft17: (r) => (r.dealerHitsSoft17 ? 'dealer hits soft 17' : 'dealer stands on soft 17'),
  doubleAfterSplit: (r) => (r.doubleAfterSplit ? 'double after split' : 'no double after split'),
  resplit: (r) => (r.resplit === 'none' ? 'no resplitting' : r.resplit === 'four' ? 'split to 4 hands' : 'unlimited resplits'),
  resplitAces: (r) => (r.resplitAces ? 'aces may be resplit' : 'no resplitting aces'),
  hitSplitAces: (r) => (r.hitSplitAces ? 'split aces may be hit' : 'one card on split aces'),
  surrender: (r) => (r.surrender === 'late' ? 'late surrender' : 'no surrender'),
  blackjackPayout: (r) => (r.blackjackPayout === 1.5 ? 'blackjack pays 3:2' : 'blackjack pays 6:5'),
  penetration: (r) => `${Math.round(r.penetration * 100)}% penetration`,
};

/** The rules of `b` that differ from `a`, in words, e.g. ["50% penetration"]. */
export function ruleDiff(a: Rules, b: Rules): string[] {
  return (Object.keys(RULE_TEXT) as RuleKey[]).filter((k) => a[k] !== b[k]).map((k) => RULE_TEXT[k](b));
}

export function sameRules(a: Rules, b: Rules): boolean {
  return ruleDiff(a, b).length === 0;
}

export function penLabel(p: number): string {
  return `${Math.round(p * 100)}%`;
}
