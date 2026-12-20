'use client';

import { useMemo, useState } from 'react';
import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  describeRules,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  sessionMarkdown,
  type Stats,
  type StrategyName,
} from '../../../lib/sim';
import type { Grid } from './cells';
import { SweepLineChart, type ChartPoint, type ChartSeries } from './SweepLineChart';
import { SWEEP_VARS } from './sweep';
import type { SweepRun } from './useSweep';
import css from './lab.module.css';

const toPoint = (stats: Stats | null, final: boolean): ChartPoint | null =>
  stats ? { y: stats.edgePct, se: stats.edgeSePct, live: !final, rounds: stats.rounds } : null;

function Toggle({ value, onChange }: { value: 'chart' | 'table'; onChange: (v: 'chart' | 'table') => void }) {
  return (
    <div className={css.segmented} role="radiogroup" aria-label="View">
      {(['chart', 'table'] as const).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? css.segOn : ''} onClick={() => onChange(v)}>
          {v === 'chart' ? 'Chart' : 'Table'}
        </button>
      ))}
    </div>
  );
}

// ── Main chart: edge against the swept variable ───────────────────────

export function EdgeSweepCard({ run, grid }: { run: SweepRun; grid: Grid }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const varInfo = run.lab ? SWEEP_VARS[run.lab.sweep.variable] : null;
  const series: ChartSeries[] = grid.strategies.map((s, si) => ({
    id: s,
    name: STRATEGY_INFO[s].name,
    color: STRATEGY_COLOR[s],
    values: grid.cells.map((row) => toPoint(row[si]!.stats, row[si]!.final)),
  }));
  const labels = run.points.map((p) => p.label);
  return (
    <section className={`${css.card} ${css.chartCard}`} aria-label="Edge across the sweep">
      <header className={css.cardHead}>
        <div>
          <h2>Edge across the sweep</h2>
          <p className={css.faint}>
            Player edge % (± 1 SE) at each {varInfo?.name.toLowerCase() ?? 'sweep value'}. Negative is a house edge. Hollow points are still running.
          </p>
        </div>
        <Toggle value={view} onChange={setView} />
      </header>
      {view === 'chart' ? (
        <SweepLineChart
          labels={labels}
          series={series}
          xTitle={varInfo?.axis ?? 'Sweep value'}
          yTitle="Player edge (%)"
          zeroLabel="Break-even 0%"
          height={340}
          ariaLabel="Player edge by sweep value for each strategy"
          emptyText={run.status === 'idle' ? 'Run a sweep to plot edge against the swept variable' : undefined}
        />
      ) : (
        <div className={css.tableScroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th scope="col">{varInfo?.name}</th>
                {grid.strategies.map((s) => (
                  <th key={s} scope="col" className={css.num}>
                    <span className={css.swatchLine} style={{ background: STRATEGY_COLOR[s] }} />
                    {STRATEGY_INFO[s].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.cells.map((row, vi) => (
                <tr key={vi}>
                  <th scope="row">{labels[vi]}</th>
                  {row.map((c) => (
                    <td key={c.strategy} className={css.num}>
                      {c.stats ? `${formatSigned(c.stats.edgePct, 3)} ± ${c.stats.edgeSePct.toFixed(3)}${c.final ? '' : ' (live)'}` : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ── Gap chart: strategy A − strategy B across the sweep ───────────────

export function GapCard({ run, grid }: { run: SweepRun; grid: Grid }) {
  const strategies = grid.strategies;
  const defaults = (): [StrategyName, StrategyName] => {
    if (strategies.includes('perfect') && strategies.includes('counter')) return ['perfect', 'counter'];
    return [strategies.at(-1)!, strategies[0]!];
  };
  const [pick, setPick] = useState<[StrategyName, StrategyName] | null>(null);
  const [view, setView] = useState<'chart' | 'table'>('chart');
  if (strategies.length < 2) {
    return (
      <section className={`${css.card} ${css.chartCard}`} aria-label="Gap between strategies">
        <h2>Gap between two strategies</h2>
        <p className={css.faint}>Include at least two strategies in the sweep to compare them value by value.</p>
      </section>
    );
  }
  const [a, b] = pick && strategies.includes(pick[0]) && strategies.includes(pick[1]) ? pick : defaults();
  const ia = strategies.indexOf(a);
  const ib = strategies.indexOf(b);
  const labels = run.points.map((p) => p.label);
  const values = grid.cells.map((row): ChartPoint | null => {
    const ca = row[ia]!;
    const cb = row[ib]!;
    if (!ca.stats || !cb.stats) return null;
    return {
      y: ca.stats.edgePct - cb.stats.edgePct,
      se: Math.hypot(ca.stats.edgeSePct, cb.stats.edgeSePct),
      live: !(ca.final && cb.final),
      rounds: Math.min(ca.stats.rounds, cb.stats.rounds),
    };
  });
  const finals = values.map((v, i) => ({ v, i })).filter((x) => x.v && !x.v.live);
  let trend = '';
  if (finals.length >= 2) {
    const first = finals[0]!;
    const last = finals.at(-1)!;
    const d = last.v!.y - first.v!.y;
    const se = Math.hypot(first.v!.se, last.v!.se);
    const sig = Math.abs(d) > 2 * se;
    trend = `From ${labels[first.i]} to ${labels[last.i]} the gap ${d >= 0 ? 'grows' : 'shrinks'} by ${Math.abs(d).toFixed(3)} points (${formatSigned(first.v!.y, 3)} → ${formatSigned(last.v!.y, 3)}), ${sig ? 'more than 2 SE, so likely real' : 'within 2 SE, so not yet clear; run more rounds'}.`;
  }
  const name = `${STRATEGY_INFO[a].name} − ${STRATEGY_INFO[b].name}`;
  const varInfo = run.lab ? SWEEP_VARS[run.lab.sweep.variable] : null;
  return (
    <section className={`${css.card} ${css.chartCard}`} aria-label="Gap between strategies">
      <header className={css.cardHead}>
        <div>
          <h2>Gap between two strategies</h2>
          <div className={css.gapPick}>
            <select className={css.input} value={a} aria-label="Strategy A" onChange={(e) => setPick([e.target.value as StrategyName, b])}>
              {strategies.map((s) => (
                <option key={s} value={s}>
                  {STRATEGY_INFO[s].name}
                </option>
              ))}
            </select>
            <span>minus</span>
            <select className={css.input} value={b} aria-label="Strategy B" onChange={(e) => setPick([a, e.target.value as StrategyName])}>
              {strategies.map((s) => (
                <option key={s} value={s}>
                  {STRATEGY_INFO[s].name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Toggle value={view} onChange={setView} />
      </header>
      {view === 'chart' ? (
        <SweepLineChart
          labels={labels}
          series={[{ id: 'gap', name, color: '#e6bd57', values }]}
          xTitle={varInfo?.axis ?? 'Sweep value'}
          yTitle="Edge gap (points)"
          zeroLabel="No difference 0"
          height={240}
          legend={false}
          ariaLabel={`Edge of ${name} by sweep value`}
          emptyText="Needs both strategies at a sweep value"
        />
      ) : (
        <div className={css.tableScroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th scope="col">{varInfo?.name}</th>
                <th scope="col" className={css.num}>
                  Gap, points (± 1 SE)
                </th>
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr key={i}>
                  <th scope="row">{labels[i]}</th>
                  <td className={css.num}>{v ? `${formatSigned(v.y, 3)} ± ${v.se.toFixed(3)}${v.live ? ' (live)' : ''}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={css.help}>
        {trend || 'Positive means the first strategy earns more.'} The SE combines both cells as if independent; they share a seed, so the true SE of the gap is
        probably a little smaller.
      </p>
    </section>
  );
}

// ── Results table and Markdown report ─────────────────────────────────

export function ResultsCard({ run, grid }: { run: SweepRun; grid: Grid }) {
  const [copied, setCopied] = useState<string | null>(null);
  const markdown = useMemo(() => buildMarkdown(run, grid), [run, grid]);
  const rows = grid.cells.flat().filter((c) => c.final && c.step?.result);
  const varName = run.lab ? SWEEP_VARS[run.lab.sweep.variable].name : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied('Copied');
    } catch {
      setCopied('Copy failed: use Download');
    }
    setTimeout(() => setCopied(null), 2200);
  };
  const download = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sweep-${run.lab?.sweep.variable ?? 'results'}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className={css.card} aria-label="Results">
      <header className={css.cardHead}>
        <div>
          <h2>All cells</h2>
          <p className={css.faint}>
            {rows.length} finished cell{rows.length === 1 ? '' : 's'}.{' '}
            {run.lab && `Fixed rules: ${describeRules(run.lab.rules)}; ${varName.toLowerCase()} swept.`}
          </p>
        </div>
        <div className={css.btnRow}>
          {copied && (
            <span className={css.faint} role="status">
              {copied}
            </span>
          )}
          <button type="button" className={css.btnGhost} onClick={copy} disabled={!markdown}>
            Copy Markdown report
          </button>
          <button type="button" className={css.btnGhost} onClick={download} disabled={!markdown}>
            Download .md
          </button>
        </div>
      </header>
      {rows.length === 0 ? (
        <p className={css.faint}>Finished cells are listed here with every statistic.</p>
      ) : (
        <div className={css.tableScroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th scope="col">{varName}</th>
                <th scope="col">Strategy</th>
                <th scope="col" className={css.num}>Rounds</th>
                <th scope="col" className={css.num}>Edge % ± 1 SE</th>
                <th scope="col" className={css.num}>EV/100</th>
                <th scope="col" className={css.num}>SD/100</th>
                <th scope="col" className={css.num}>N0</th>
                <th scope="col" className={css.num}>RoR</th>
                <th scope="col" className={css.num}>Session ruin</th>
                <th scope="col" className={css.num}>DD median</th>
                <th scope="col" className={css.num}>DD 95th</th>
                <th scope="col" className={css.num}>Avg bet</th>
                <th scope="col" className={css.num}>Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const s = c.stats!;
                return (
                  <tr key={`${c.valueIndex}-${c.strategy}`}>
                    <th scope="row">{run.points[c.valueIndex]?.label}</th>
                    <td>
                      <span className={css.swatchLine} style={{ background: STRATEGY_COLOR[c.strategy] }} />
                      {STRATEGY_INFO[c.strategy].name}
                    </td>
                    <td className={css.num}>{formatCompact(s.rounds)}</td>
                    <td className={css.num}>
                      <strong>{formatSigned(s.edgePct, 3)}</strong> ± {s.edgeSePct.toFixed(3)}
                    </td>
                    <td className={css.num}>{formatSigned(s.evPer100, 2)}</td>
                    <td className={css.num}>{s.sdPer100.toFixed(1)}</td>
                    <td className={css.num}>{s.n0 === null ? 'no edge' : formatInt(s.n0)}</td>
                    <td className={css.num}>{s.riskOfRuinPct.toFixed(2)}%</td>
                    <td className={css.num}>{s.sessionRuinPct.toFixed(2)}%</td>
                    <td className={css.num}>{formatCompact(s.drawdownMedian)}</td>
                    <td className={css.num}>{formatCompact(s.drawdownP95)}</td>
                    <td className={css.num}>{s.avgBet.toFixed(2)}</td>
                    <td className={css.num}>{formatDuration(c.step!.result!.seconds)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {markdown && (
        <details className={css.mdPreview}>
          <summary>Preview Markdown report</summary>
          <pre>{markdown}</pre>
        </details>
      )}
    </section>
  );
}

function buildMarkdown(run: SweepRun, grid: Grid): string {
  const lab = run.lab;
  if (!lab) return '';
  const anyFinal = grid.cells.some((row) => row.some((c) => c.final));
  if (!anyFinal) return '';
  const v = SWEEP_VARS[lab.sweep.variable];
  const names = grid.strategies.map((s) => STRATEGY_INFO[s].name);
  const lines = [
    `# Parameter sweep: ${v.name.toLowerCase()}`,
    '',
    `Swept ${v.name.toLowerCase()} over ${run.points.map((p) => p.label).join(', ')}. Fixed rules: ${describeRules(lab.rules)} (the swept rule overrides). ` +
      `${formatInt(lab.rounds)} rounds per counting strategy, ${formatInt(lab.exactRounds)} per exact strategy, seed ${lab.seed}, bankroll ${formatInt(lab.bankroll)} units, sessions of ${formatInt(lab.sessionLength)} rounds.` +
      (run.status !== 'done' ? ` Sweep ${run.status}: unfinished cells are blank.` : ''),
    '',
    `## Edge % by ${v.name.toLowerCase()} (± 1 SE)`,
    '',
    `| ${v.name} | ${names.join(' | ')} |`,
    `| --- | ${names.map(() => '---').join(' | ')} |`,
    ...grid.cells.map((row, vi) => `| ${run.points[vi]!.label} | ${row.map((c) => (c.final && c.stats ? `${formatSigned(c.stats.edgePct, 3)} ± ${c.stats.edgeSePct.toFixed(3)}` : '')).join(' | ')} |`),
  ];
  run.points.forEach((p, vi) => {
    run.jobs.forEach((job, j) => {
      if (job.valueIndex !== vi) return;
      const st = run.states[j];
      if (!st) return;
      const md = sessionMarkdown(st, `${v.name} ${p.label}${job.group === 'slow' ? ' (exact strategies)' : ''}`);
      if (md) lines.push('', md.replace(/^# /, '## '));
    });
  });
  return lines.join('\n');
}
