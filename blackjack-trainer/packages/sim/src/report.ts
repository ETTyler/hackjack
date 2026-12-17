import { VALUE_LABELS, type Rules } from '@bj/engine';
import type { FittedModel } from './calibrate';
import type { ComparisonRow } from './compare';
import type { StrategyName } from './play';
import { BASELINE_HOUSE_EDGE, RULE_EFFECTS_SOURCE } from './published';
import type { SimResult } from './run';
import type { Stats } from './tally';

const signed = (n: number, digits = 2) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;
const int = (n: number) => Math.round(n).toLocaleString('en-US');

export const STRATEGY_LABELS: Record<StrategyName, string> = {
  flat: 'flat 1-unit bet, basic strategy',
  ramp: 'bet ramp 1–12 units, basic strategy',
  counter: 'bet ramp 1–12 units, Illustrious 18 + Fab 4, insurance at +3',
  'exact-flat': 'flat 1-unit bet, exact play from the cards left',
  'exact-play': 'Hi-Lo bet ramp, exact play from the cards left',
  perfect: 'bet ramp from the exact-composition edge, exact play',
};

/** Side-by-side results for several strategies on one rule set. */
export function formatStrategies(results: readonly SimResult[], title: string): string {
  const r0 = results[0]!;
  const lines = [
    `# ${title}`,
    '',
    `${int(r0.stats.rounds)} rounds per strategy, seed ${r0.config.seed}. Rules: ${describeRules(r0.config.rules)}. Edge in percent of initial bets (± 1 SE).`,
    '',
    '| Strategy | Edge % | Average bet | EV / 100 (units) | SD / 100 (units) | N0 (rounds) |',
    '| --- | --- | --- | --- | --- | --- |',
    ...results.map(({ config, stats: s }) => {
      const n0 = s.n0 === null ? 'no edge' : int(s.n0);
      return `| ${STRATEGY_LABELS[config.strategy]} | ${edgeCell(s)} | ${s.avgBet.toFixed(2)} | ${signed(s.evPer100)} | ${s.sdPer100.toFixed(1)} | ${n0} |`;
    }),
  ];
  return lines.join('\n');
}

/** The fitted edge model as a table of weights, beside the Hi-Lo tags for comparison. */
export function formatEdgeModel(fitted: FittedModel, rules: Rules): string {
  const { model, weightErrors } = fitted;
  const hiLo = [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1];
  return [
    `# Exact-composition edge model`,
    '',
    `Fitted on ${int(model.rounds)} flat-bet basic-strategy rounds. Rules: ${describeRules(rules)}.`,
    `Off the top: ${signed(100 * model.intercept, 3)}%. Hi-Lo fit from the same rounds: edge ≈ ${signed(100 * model.tcIntercept, 3)}% + ${(100 * model.tcSlope).toFixed(3)}% × true count.`,
    '',
    'Each weight is the change in the player edge, in percentage points, for one card of that value per deck missing beyond its share. The 8 is the reference, and the weights are shifted so a whole deck sums to zero, as published effects of removal are.',
    '',
    '| Value | Weight (pts) | ± SE | Hi-Lo tag |',
    '| --- | --- | --- | --- |',
    ...VALUE_LABELS.map((v, i) => {
      const se = weightErrors[i];
      return `| ${v === 'T' ? '10' : v} | ${signed(100 * model.weights[i]!, 3)} | ${se === null || se === undefined ? 'reference' : (100 * se).toFixed(3)} | ${signed(hiLo[i]!, 0)} |`;
    }),
  ].join('\n');
}

export function describeRules(r: Rules): string {
  const resplit = r.resplit === 'none' ? 'no resplit' : r.resplit === 'four' ? 'split to 4' : 'unlimited resplits';
  return [
    `${r.decks} deck${r.decks === 1 ? '' : 's'}`,
    r.dealerHitsSoft17 ? 'H17' : 'S17',
    r.doubleAfterSplit ? 'DAS' : 'no DAS',
    resplit,
    r.resplitAces ? 'RSA' : null,
    r.surrender === 'late' ? 'late surrender' : 'no surrender',
    r.blackjackPayout === 1.5 ? '3:2' : '6:5',
    `${Math.round(r.penetration * 100)}% penetration`,
  ]
    .filter(Boolean)
    .join(', ');
}

export function formatRun(result: SimResult): string {
  const { config, stats: s } = result;
  const lines = [
    `Rules       ${describeRules(config.rules)}`,
    `Strategy    ${STRATEGY_LABELS[config.strategy]}`,
    `Rounds      ${int(s.rounds)} (seed ${config.seed}, ${result.seconds.toFixed(1)}s)`,
    '',
    `Edge        ${signed(s.edgePct, 3)}% ± ${s.edgeSePct.toFixed(3)} (1 SE; − = house edge)`,
    `Average bet ${s.avgBet.toFixed(2)} units`,
    `EV / 100    ${signed(s.evPer100)} units`,
    `SD / 100    ${s.sdPer100.toFixed(1)} units`,
  ];
  if (config.strategy !== 'flat') {
    lines.push(
      `N0          ${s.n0 === null ? 'n/a (no edge)' : `${int(s.n0)} rounds`}`,
      `Risk of ruin ${s.riskOfRuinPct.toFixed(1)}% for a ${int(s.bankroll)}-unit bankroll (long run)`,
      `            ${s.sessionRuinPct.toFixed(1)}% of ${int(s.sessions)} sessions of ${int(s.sessionLength)} rounds went broke`,
      `Drawdown    median ${int(s.drawdownMedian)}, 95th percentile ${int(s.drawdownP95)} units per ${int(s.sessionLength)}-round session`,
    );
  }
  return lines.join('\n');
}

const edgeCell = (s: Stats) => `${signed(s.edgePct, 3)} ± ${s.edgeSePct.toFixed(3)}`;
const effectCell = (row: ComparisonRow) => (row.effectPct === null ? '' : signed(row.effectPct, 3));

export function formatComparison(rows: readonly ComparisonRow[], strategy: StrategyName, rounds: number, seed: number): string {
  const head = [
    `# Rule comparison: ${STRATEGY_LABELS[strategy]}`,
    '',
    `${int(rounds)} rounds per rule set, seed ${seed}. Default table: ${describeRules(rows[0]!.rules)}. Edge in percent of initial bets (± 1 SE); − is a house edge.`,
    '',
  ];
  if (strategy === 'flat') {
    const table = [
      '| Rule set | Edge % | Effect vs default (pts) | Published (pts) | Check |',
      '| --- | --- | --- | --- | --- |',
      ...rows.map((r) => {
        const published = r.publishedPct === null ? '' : signed(r.publishedPct, 2);
        const check = r.pass === null ? `not checked${r.note ? `: ${r.note}` : ''}` : r.pass ? 'pass' : 'FAIL';
        return `| ${r.name} | ${edgeCell(r.stats)} | ${effectCell(r)} | ${published} | ${check} |`;
      }),
      '',
      `Published effects: Wizard of Odds rule variations (${RULE_EFFECTS_SOURCE}). Default-table edge: approximate, derived from ${BASELINE_HOUSE_EDGE.source}; tolerance ±${BASELINE_HOUSE_EDGE.tolerancePct} pts. Effects must be within max(0.05, 3 SE) points.`,
    ];
    return [...head, ...table].join('\n');
  }
  const b = rows[0]!.stats.bankroll;
  const table = [
    `| Rule set | Edge % | Effect vs default (pts) | EV / 100 (units) | SD / 100 (units) | N0 (rounds) | Risk of ruin, ${int(b)} units |`,
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => {
      const s = r.stats;
      return `| ${r.name} | ${edgeCell(s)} | ${effectCell(r)} | ${signed(s.evPer100)} | ${s.sdPer100.toFixed(1)} | ${s.n0 === null ? 'no edge' : int(s.n0)} | ${s.riskOfRuinPct.toFixed(1)}% |`;
    }),
  ];
  return [...head, ...table].join('\n');
}
