import { DEFAULT_RULES, type Rules } from '@bj/engine';
import type { StrategyName } from './play';
import { BASELINE_HOUSE_EDGE, RULE_EFFECTS } from './published';
import { simulate, type RunOptions } from './run';
import type { Stats } from './tally';

export interface ComparisonRow {
  name: string;
  rules: Rules;
  stats: Stats;
  /** Simulated change in edge against the baseline, percentage points. */
  effectPct: number | null;
  /** One standard error of effectPct, treating the two runs as independent (conservative). */
  effectSePct: number | null;
  publishedPct: number | null;
  checked: boolean;
  /** Whether the simulated figure is within tolerance of the published one; null when not checked. */
  pass: boolean | null;
  note?: string;
}

export interface ComparisonOptions extends RunOptions {
  strategy: StrategyName;
  rounds: number;
  seed: number;
  onRow?: (row: ComparisonRow) => void;
}

/** Allowed gap from a published figure: three standard errors, but never tighter than 0.05 points. */
export function tolerance(sePct: number): number {
  return Math.max(0.05, 3 * sePct);
}

/**
 * Run the default table, then each single rule change from the published table, all with the same
 * seed. For the flat-bet strategy every row is compared with its published figure.
 */
export async function compareRules(options: ComparisonOptions): Promise<ComparisonRow[]> {
  const { strategy, rounds, seed } = options;
  const flat = strategy === 'flat';
  const run = (rules: Rules) => simulate({ rules, strategy, rounds, seed }, options);

  const base = (await run(DEFAULT_RULES)).stats;
  const baseGap = Math.abs(-base.edgePct - BASELINE_HOUSE_EDGE.pct);
  const rows: ComparisonRow[] = [];
  const add = (row: ComparisonRow) => {
    rows.push(row);
    options.onRow?.(row);
  };
  const baseRow: ComparisonRow = {
    name: 'Default table',
    rules: DEFAULT_RULES,
    stats: base,
    effectPct: null,
    effectSePct: null,
    publishedPct: flat ? -BASELINE_HOUSE_EDGE.pct : null,
    checked: flat,
    pass: flat ? baseGap <= BASELINE_HOUSE_EDGE.tolerancePct + 3 * base.edgeSePct : null,
  };
  if (flat) baseRow.note = 'published house edge is approximate (derived)';
  add(baseRow);

  for (const effect of RULE_EFFECTS) {
    const rules = { ...DEFAULT_RULES, ...effect.change };
    const stats = (await run(rules)).stats;
    const effectPct = stats.edgePct - base.edgePct;
    const effectSePct = Math.hypot(stats.edgeSePct, base.edgeSePct);
    const checked = flat && effect.checked;
    const row: ComparisonRow = {
      name: effect.name,
      rules,
      stats,
      effectPct,
      effectSePct,
      publishedPct: flat ? effect.effectPct : null,
      checked,
      pass: checked ? Math.abs(effectPct - effect.effectPct) <= tolerance(effectSePct) : null,
    };
    if (flat && effect.note) row.note = effect.note;
    add(row);
  }
  return rows;
}
