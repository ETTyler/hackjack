'use client';

import type { ReactNode } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, formatSigned, type Stats } from '../../../lib/sim';
import type { Lane } from './model';
import styles from './race.module.css';

interface Row {
  label: string;
  help: string;
  cell: (s: Stats, l: Lane) => ReactNode;
}

const pct = (v: number) => `${v >= 99.95 ? '100' : v.toFixed(v < 1 ? 2 : 1)}%`;
const noSessions = (s: Stats) => s.sessions === 0;

const ROWS: Row[] = [
  { label: 'Status', help: 'final = locked in; live = updating now; partial = stopped early', cell: (_, l) => (l.status === 'done' ? 'final' : l.status === 'running' ? 'live' : l.status === 'stopped' ? 'partial' : l.status) },
  { label: 'Rounds', help: 'Rounds played so far', cell: (s) => formatInt(s.rounds) },
  {
    label: 'Player edge',
    help: 'Net result as % of initial bets, ± 1 standard error. Negative = house edge.',
    cell: (s) => (
      <>
        <strong>{formatSigned(s.edgePct, 3)}%</strong> <span className={styles.pm}>± {s.edgeSePct.toFixed(3)}</span>
      </>
    ),
  },
  { label: '95% range', help: 'Edge ± 1.96 SE', cell: (s) => `${formatSigned(s.edgePct - 1.96 * s.edgeSePct, 2)} to ${formatSigned(s.edgePct + 1.96 * s.edgeSePct, 2)}%` },
  { label: 'EV / 100 hands', help: 'Units won per 100 rounds', cell: (s) => `${formatSigned(s.evPer100, 2)} u` },
  { label: 'SD / 100 hands', help: 'Standard deviation of the result over 100 rounds, units', cell: (s) => `${s.sdPer100.toFixed(1)} u` },
  { label: 'Average bet', help: 'Average initial bet, units', cell: (s) => `${s.avgBet.toFixed(2)} u` },
  { label: 'N0', help: 'Rounds until expected win equals one standard deviation (lower is better); never when EV ≤ 0', cell: (s) => (s.n0 != null ? formatInt(s.n0) : 'never') },
  { label: 'Risk of ruin', help: 'Long-run chance of losing the whole bankroll (diffusion approximation)', cell: (s) => `${pct(s.riskOfRuinPct)} of ${formatCompact(s.bankroll)}u` },
  { label: 'Session ruin', help: 'Share of sessions that lost the whole bankroll at some point', cell: (s) => (noSessions(s) ? '— (no full session)' : `${pct(s.sessionRuinPct)} of ${formatInt(s.sessions)}`) },
  { label: 'Median drawdown', help: 'Median worst peak-to-trough fall within a session, units', cell: (s) => (noSessions(s) ? '—' : `${formatInt(s.drawdownMedian)} u`) },
  { label: '95th pct drawdown', help: '95th percentile of the worst fall within a session, units', cell: (s) => (noSessions(s) ? '—' : `${formatInt(s.drawdownP95)} u`) },
  { label: 'Time', help: 'Wall-clock time for this strategy', cell: (_, l) => formatDuration(l.seconds) },
  { label: 'Speed', help: 'Rounds per second, all workers', cell: (s, l) => (l.seconds > 0 ? `${formatCompact(s.rounds / l.seconds)}/s` : '—') },
];

export function DetailTable({ lanes }: { lanes: Lane[] }) {
  return (
    <section className={styles.panel} aria-labelledby="o4-detail-h">
      <div className={styles.panelHead}>
        <h2 id="o4-detail-h">Every stat</h2>
        <span className={styles.panelNote}>Amounts in betting units. Hover a row name for what it means.</span>
      </div>
      <div className={styles.tableScroll}>
        <table className={`${styles.table} ${styles.detail}`}>
          <thead>
            <tr>
              <th scope="col">Stat</th>
              {lanes.map((l) => (
                <th key={l.strategy} scope="col" title={STRATEGY_INFO[l.strategy].description}>
                  <span className={styles.swatch} style={{ background: STRATEGY_COLOR[l.strategy] }} aria-hidden />
                  {STRATEGY_INFO[l.strategy].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" title={r.help}>
                  {r.label}
                </th>
                {lanes.map((l) => (
                  <td key={l.strategy} className={l.status === 'running' ? styles.liveCell : ''}>
                    {l.stats ? r.cell(l.stats, l) : r.label === 'Status' ? l.status : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
