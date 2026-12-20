/** B − A differences per strategy, the verdict text, and the combined Markdown report. */
import { STRATEGY_INFO, STRATEGY_ORDER, describeRules, formatInt, formatSigned, sessionMarkdown, type SessionState, type Stats, type StrategyName } from '../../../lib/sim';
import { VAR_LABEL, formatVar, meaningfulDiffs, type Vars } from './vars';

export interface SideStats {
  stats: Stats;
  /** True while the strategy is still running (live figures). */
  live: boolean;
}

/** Latest stats per strategy for a session: final result if done, else the live snapshot. */
export function statsByStrategy(state: SessionState): Partial<Record<StrategyName, SideStats>> {
  const out: Partial<Record<StrategyName, SideStats>> = {};
  for (const step of state.steps) {
    if (step.kind !== 'strategy') continue;
    if (step.result) out[step.strategy] = { stats: step.result.stats, live: false };
    else if (step.progress && step.progress.roundsDone > 0) out[step.strategy] = { stats: step.progress.stats, live: true };
  }
  return out;
}

export interface Diff {
  strategy: StrategyName;
  a: SideStats;
  b: SideStats;
  edge: number;
  /** Combined SE of the edge difference, treating A and B as independent. */
  edgeSe: number;
  z: number;
  ev: number;
  sd: number;
  n0: number | null;
  ror: number;
  sessionRuin: number;
  ddMedian: number;
  ddP95: number;
  avgBet: number;
  live: boolean;
}

export function computeDiffs(a: SessionState, b: SessionState): Diff[] {
  const sa = statsByStrategy(a);
  const sb = statsByStrategy(b);
  const out: Diff[] = [];
  for (const s of STRATEGY_ORDER) {
    const x = sa[s];
    const y = sb[s];
    if (!x || !y) continue;
    const A = x.stats;
    const B = y.stats;
    const edge = B.edgePct - A.edgePct;
    const edgeSe = Math.sqrt(A.edgeSePct ** 2 + B.edgeSePct ** 2);
    out.push({
      strategy: s,
      a: x,
      b: y,
      edge,
      edgeSe,
      z: edgeSe > 0 ? edge / edgeSe : 0,
      ev: B.evPer100 - A.evPer100,
      sd: B.sdPer100 - A.sdPer100,
      n0: A.n0 !== null && B.n0 !== null ? B.n0 - A.n0 : null,
      ror: B.riskOfRuinPct - A.riskOfRuinPct,
      sessionRuin: B.sessionRuinPct - A.sessionRuinPct,
      ddMedian: B.drawdownMedian - A.drawdownMedian,
      ddP95: B.drawdownP95 - A.drawdownP95,
      avgBet: B.avgBet - A.avgBet,
      live: x.live || y.live,
    });
  }
  return out;
}

export type VerdictKind = 'B' | 'A' | 'tie';

export function verdict(d: Diff): { kind: VerdictKind; text: string } {
  const size = Math.abs(d.edge).toFixed(3);
  const se = d.edgeSe.toFixed(3);
  const z = Math.abs(d.z).toFixed(1);
  if (Math.abs(d.z) < 2) {
    return {
      kind: 'tie',
      text: `No clear difference: B − A = ${formatSigned(d.edge, 3)}% ± ${se}, only ${z} SE. More rounds would tell.`,
    };
  }
  const better = d.edge > 0 ? 'B' : 'A';
  return { kind: better, text: `${better} is better by ${size}% ± ${se}, about ${z} SE.` };
}

/** Text for a side in reports: what differs from the other side, or the shared rules. */
export function sideSummary(self: Vars, other: Vars): string {
  const keys = meaningfulDiffs(self, other);
  return keys.length ? keys.map((k) => `${VAR_LABEL[k]} ${formatVar(k, self)}`).join(', ') : 'same as the other side';
}

export function abMarkdown(a: SessionState, b: SessionState, va: Vars, vb: Vars): string {
  const mdA = a.settings ? sessionMarkdown(a, `A: ${describeRules(a.settings.rules)}`) : '';
  const mdB = b.settings ? sessionMarkdown(b, `B: ${describeRules(b.settings.rules)}`) : '';
  const diffs = computeDiffs(a, b);
  const changed = meaningfulDiffs(va, vb);
  const lines: string[] = ['# A/B comparison', ''];
  lines.push(
    changed.length
      ? `What differs: ${changed.map((k) => `${VAR_LABEL[k]} ${formatVar(k, va)} (A) vs ${formatVar(k, vb)} (B)`).join('; ')}.`
      : 'A and B use the same settings.',
    '',
  );
  if (mdA) lines.push(mdA.replace(/^# /m, '## '), '');
  if (mdB) lines.push(mdB.replace(/^# /m, '## '), '');
  if (diffs.length) {
    lines.push(
      '## Difference (B − A)',
      '',
      'Combined SE treats A and B as independent runs, so it is conservative when both share a seed.',
      '',
      '| Strategy | Edge % (± SE) | z | EV / 100 | SD / 100 | N0 | Risk of ruin % | Verdict |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...diffs.map((d) => {
        const n0 = d.n0 === null ? 'n/a' : formatSigned(d.n0, 0);
        return `| ${STRATEGY_INFO[d.strategy].name} | ${formatSigned(d.edge, 3)} ± ${d.edgeSe.toFixed(3)} | ${d.z.toFixed(1)} | ${formatSigned(d.ev, 2)} | ${formatSigned(d.sd, 1)} | ${n0} | ${formatSigned(d.ror, 2)} | ${verdict(d).text}${d.live ? ' (provisional)' : ''} |`;
      }),
    );
  }
  return lines.join('\n');
}

export const fmtN0 = (n: number | null) => (n === null ? 'no edge' : formatInt(n));
