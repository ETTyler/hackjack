/**
 * Experiment notebook: types, persistence (localStorage, keys prefixed `hackjack.option5.`), and helpers for
 * turning a finished simulator session into a stored experiment and back into Markdown.
 */
import {
  describeRules,
  formatInt,
  formatSigned,
  sessionMarkdown,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  type HistoryPoint,
  type RunResult,
  type SessionState,
  type SimSettings,
  type Stats,
  type StrategyName,
} from '../../../lib/sim';

export const STORAGE_PREFIX = 'hackjack.option5.';
const EXPERIMENTS_KEY = `${STORAGE_PREFIX}experiments.v1`;
const DRAFT_KEY = `${STORAGE_PREFIX}draft.v1`;
const RATES_KEY = `${STORAGE_PREFIX}rates.v1`;

/** At most this many history points are kept per strategy. */
export const MAX_HISTORY = 200;

export interface StrategyOutcome {
  strategy: StrategyName;
  stats: Stats;
  seconds: number;
  /** True when the run was stopped part-way and these are the figures so far. */
  partial: boolean;
  history: HistoryPoint[];
}

export interface Experiment {
  id: string;
  name: string;
  note: string;
  /** Experiments queued together (e.g. a penetration pair) share a group and open in compare when done. */
  group?: string;
  createdAt: number;
  finishedAt: number;
  status: 'done' | 'stopped' | 'error';
  error?: string;
  settings: SimSettings;
  /** The edge model perfect play used, described. */
  model: { label: string; source: 'bundled' | 'browser'; fittedHere: boolean } | null;
  seconds: number;
  results: StrategyOutcome[];
}

/** An experiment waiting to run (or running now). Not persisted. */
export interface Pending {
  id: string;
  name: string;
  note: string;
  group?: string;
  createdAt: number;
  settings: SimSettings;
}

export interface Draft {
  name: string;
  note: string;
  settings: SimSettings;
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

export const loadExperiments = () => read<Experiment[]>(EXPERIMENTS_KEY, []).filter((e) => e && e.id && e.settings && Array.isArray(e.results));
export const saveExperiments = (list: Experiment[]) => write(EXPERIMENTS_KEY, list);
export const loadDraft = () => read<Draft | null>(DRAFT_KEY, null);
export const saveDraft = (d: Draft) => write(DRAFT_KEY, d);

/** Measured rounds per second per worker, for time estimates: counting and exact strategies separately. */
export interface Rates {
  fast: number;
  slow: number;
}
export const DEFAULT_RATES: Rates = { fast: 400_000, slow: 10_000 };
export const loadRates = () => ({ ...DEFAULT_RATES, ...read<Partial<Rates>>(RATES_KEY, {}) });
export const saveRates = (r: Rates) => write(RATES_KEY, r);

/** Evenly thins a history to at most `max` points, keeping the first and last. */
export function downsample(points: readonly HistoryPoint[], max = MAX_HISTORY): HistoryPoint[] {
  if (points.length <= max) return points.map(round);
  const out: HistoryPoint[] = [];
  for (let i = 0; i < max; i++) out.push(round(points[Math.round((i * (points.length - 1)) / (max - 1))]!));
  return out;
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const round = (p: HistoryPoint): HistoryPoint => ({
  rounds: p.rounds,
  seconds: Math.round(p.seconds * 100) / 100,
  edgePct: r6(p.edgePct),
  edgeSePct: r6(p.edgeSePct),
  evPer100: r6(p.evPer100),
  sdPer100: r6(p.sdPer100),
});

/** Builds a stored experiment from a finished (or stopped) session. */
export function toExperiment(p: Pending, state: SessionState, fittedHere: boolean): Experiment {
  const results: StrategyOutcome[] = [];
  for (const step of state.steps) {
    if (step.kind !== 'strategy') continue;
    if (step.result) {
      results.push({ strategy: step.strategy, stats: step.result.stats, seconds: step.result.seconds, partial: false, history: downsample(step.result.history) });
    } else if (step.progress && step.progress.roundsDone > 0) {
      results.push({ strategy: step.strategy, stats: step.progress.stats, seconds: step.progress.seconds, partial: true, history: downsample(step.progress.history) });
    }
  }
  const model = state.model && state.settings?.strategies.includes('perfect')
    ? { label: describeRules(state.model.rules), source: state.model.source, fittedHere }
    : null;
  return {
    id: p.id,
    name: p.name,
    note: p.note,
    ...(p.group ? { group: p.group } : {}),
    createdAt: p.createdAt,
    finishedAt: state.finishedAt ?? Date.now(),
    status: state.status === 'done' ? 'done' : state.status === 'error' ? 'error' : 'stopped',
    ...(state.error ? { error: state.error } : {}),
    settings: p.settings,
    model,
    seconds: ((state.finishedAt ?? Date.now()) - (state.startedAt ?? Date.now())) / 1000,
    results,
  };
}

/** Markdown for one experiment: the same table as `npm run perfect`, then risk figures and settings. */
export function experimentMarkdown(e: Experiment): string {
  const complete = e.results.filter((r) => !r.partial);
  // sessionMarkdown only reads each result's strategy, seed, rules and stats.
  const fake = {
    steps: complete.map((r) => ({
      kind: 'strategy',
      result: { config: { strategy: r.strategy, seed: e.settings.seed, rules: e.settings.rules }, stats: r.stats } as unknown as RunResult,
    })),
  } as unknown as SessionState;
  const title = e.name || 'Simulation results';
  const lines: string[] = [];
  lines.push(complete.length ? sessionMarkdown(fake, title) : `# ${title}`);
  if (e.note) lines.push('', `> ${e.note.replace(/\n/g, '\n> ')}`);
  if (e.results.length) {
    lines.push(
      '',
      `Risk with a ${formatInt(e.settings.bankroll)}-unit bankroll, ${formatInt(e.settings.sessionLength)}-round sessions:`,
      '',
      '| Strategy | Risk of ruin | Session ruin | Median drawdown | 95th pct drawdown |',
      '| --- | --- | --- | --- | --- |',
      ...e.results.map(({ strategy, stats: s, partial }) => {
        const sess = s.sessions > 0;
        return `| ${STRATEGY_INFO[strategy].name}${partial ? ' (partial)' : ''} | ${s.riskOfRuinPct.toFixed(2)}% | ${sess ? `${s.sessionRuinPct.toFixed(2)}%` : 'n/a'} | ${sess ? s.drawdownMedian.toFixed(0) : 'n/a'} | ${sess ? s.drawdownP95.toFixed(0) : 'n/a'} |`;
      }),
    );
  }
  const partial = e.results.filter((r) => r.partial);
  if (partial.length) {
    lines.push('', `Stopped early: ${partial.map((r) => `${STRATEGY_INFO[r.strategy].name} ${formatInt(r.stats.rounds)} rounds, edge ${formatSigned(r.stats.edgePct)}% ± ${r.stats.edgeSePct.toFixed(3)}`).join('; ')}.`);
  }
  lines.push(
    '',
    `Settings: ${describeRules(e.settings.rules)}${e.settings.rules.hitSplitAces ? ', hit split aces' : ''}; ${formatInt(e.settings.rounds)} rounds per strategy; seed ${e.settings.seed}; ${e.settings.workers} workers. Run ${new Date(e.finishedAt).toLocaleString()} in ${e.seconds.toFixed(1)}s.`,
  );
  if (e.model) lines.push(`Edge model for perfect play: ${e.model.label} (${e.model.source === 'bundled' ? 'bundled, fitted by the CLI' : 'fitted in this browser'}).`);
  return lines.join('\n');
}

/** Strategies of a settings object, in run order. */
export const orderedStrategies = (s: SimSettings) => STRATEGY_ORDER.filter((x) => s.strategies.includes(x));

/** Short rule summary for summary rows: "8D S17 DAS 75%". */
export function shortRules(s: SimSettings): string {
  const r = s.rules;
  return [
    `${r.decks}D`,
    r.dealerHitsSoft17 ? 'H17' : 'S17',
    r.doubleAfterSplit ? 'DAS' : 'noDAS',
    r.surrender === 'late' ? 'LS' : null,
    r.blackjackPayout === 1.2 ? '6:5' : null,
    `${Math.round(r.penetration * 100)}% pen`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Every setting as a labelled value, for detail lists and the compare diff. */
export function settingRows(s: SimSettings): { key: string; label: string; value: string }[] {
  const r = s.rules;
  return [
    { key: 'pen', label: 'Penetration', value: `${Math.round(r.penetration * 100)}%` },
    { key: 'decks', label: 'Decks', value: String(r.decks) },
    { key: 'h17', label: 'Soft 17', value: r.dealerHitsSoft17 ? 'Dealer hits (H17)' : 'Dealer stands (S17)' },
    { key: 'das', label: 'Double after split', value: r.doubleAfterSplit ? 'Yes' : 'No' },
    { key: 'resplit', label: 'Resplit', value: r.resplit === 'none' ? 'No resplit' : r.resplit === 'four' ? 'To 4 hands' : 'Unlimited' },
    { key: 'rsa', label: 'Resplit aces', value: r.resplitAces ? 'Yes' : 'No' },
    { key: 'hsa', label: 'Hit split aces', value: r.hitSplitAces ? 'Yes' : 'No' },
    { key: 'ls', label: 'Surrender', value: r.surrender === 'late' ? 'Late' : 'None' },
    { key: 'bj', label: 'Blackjack pays', value: r.blackjackPayout === 1.5 ? '3:2' : '6:5' },
    { key: 'strategies', label: 'Strategies', value: orderedStrategies(s).map((x) => STRATEGY_INFO[x].name).join(', ') },
    { key: 'rounds', label: 'Rounds / strategy', value: formatInt(s.rounds) },
    { key: 'seed', label: 'Seed', value: String(s.seed) },
    { key: 'bankroll', label: 'Bankroll', value: `${formatInt(s.bankroll)} units` },
    { key: 'session', label: 'Session length', value: `${formatInt(s.sessionLength)} rounds` },
    { key: 'workers', label: 'Workers', value: String(s.workers) },
    { key: 'fit', label: 'Edge-model fit rounds', value: formatInt(s.fitRounds) },
  ];
}

// ── Number display ─────────────────────────────────────────

export const fmtEdge = (s: Stats) => `${formatSigned(s.edgePct)}%`;
export const fmtSe = (s: Stats) => `± ${s.edgeSePct.toFixed(3)}`;
export const fmtEv = (n: number) => formatSigned(n, 2);
export const fmtN0 = (s: Stats) => (s.n0 === null ? 'no edge' : formatInt(s.n0));
export function fmtPct(n: number): string {
  if (n >= 99.95) return '100%';
  if (n > 0 && n < 0.01) return '<0.01%';
  return `${n < 10 ? n.toFixed(2) : n.toFixed(1)}%`;
}
export const hasSessions = (s: Stats) => s.sessions > 0;
