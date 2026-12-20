'use client';

import { useState } from 'react';
import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  type Stats,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';
import { fmtPctPlain, fmtUnits } from './util';
import css from './option1.module.css';

interface Row {
  id: StrategyName;
  stats: Stats;
  seconds: number;
  live: boolean;
  status: StepState['status'];
}

type Key = 'order' | 'rounds' | 'edge' | 'delta' | 'ev' | 'sd' | 'n0' | 'ror' | 'sruin' | 'dd95' | 'bet' | 'time';

const ORDER: StrategyName[] = ['flat', 'ramp', 'counter', 'exact-flat', 'exact-play', 'perfect'];

export function ResultsTable({
  steps,
  onCopy,
  copied,
  canCopy,
  rulesText,
}: {
  steps: StepState[];
  onCopy: () => void;
  copied: boolean;
  canCopy: boolean;
  rulesText: string;
}) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'order', dir: 1 });

  const rows: Row[] = steps.flatMap((s) => {
    const stats = s.result?.stats ?? s.progress?.stats;
    if (!stats || stats.rounds === 0) return [];
    return [{ id: s.strategy, stats, seconds: s.result?.seconds ?? s.progress?.seconds ?? 0, live: !s.result, status: s.status }];
  });
  const flat = rows.find((r) => r.id === 'flat');

  const val = (r: Row, k: Key): number => {
    const s = r.stats;
    switch (k) {
      case 'order':
        return ORDER.indexOf(r.id);
      case 'rounds':
        return s.rounds;
      case 'edge':
        return s.edgePct;
      case 'delta':
        return flat ? s.edgePct - flat.stats.edgePct : 0;
      case 'ev':
        return s.evPer100;
      case 'sd':
        return s.sdPer100;
      case 'n0':
        return s.n0 ?? Infinity;
      case 'ror':
        return s.riskOfRuinPct;
      case 'sruin':
        return s.sessionRuinPct;
      case 'dd95':
        return s.drawdownP95;
      case 'bet':
        return s.avgBet;
      case 'time':
        return r.seconds;
    }
  };
  const sorted = [...rows].sort((a, b) => (val(a, sort.key) - val(b, sort.key)) * sort.dir || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const best = rows.length > 1 ? rows.reduce((a, b) => (b.stats.edgePct > a.stats.edgePct ? b : a)) : null;

  const cols: { key: Key; label: string; title: string; hide?: boolean }[] = [
    { key: 'rounds', label: 'Rounds', title: 'Rounds played' },
    { key: 'edge', label: 'Edge % ± SE', title: 'Player edge, % of initial bets (− = house edge), ± 1 standard error' },
    { key: 'delta', label: 'Δ vs flat', title: 'Edge minus the flat-bet edge, percentage points', hide: !flat },
    { key: 'ev', label: 'EV/100', title: 'Expected units won per 100 rounds' },
    { key: 'sd', label: 'SD/100', title: 'Standard deviation per 100 rounds, units' },
    { key: 'n0', label: 'N0', title: 'Rounds for EV to equal one SD (— when EV ≤ 0)' },
    { key: 'ror', label: 'RoR', title: 'Long-run risk of ruin for the bankroll' },
    { key: 'sruin', label: 'Sess. ruin', title: 'Share of sessions that lost the bankroll' },
    { key: 'dd95', label: 'Drawdown med / p95', title: 'Worst drawdown per session in units: median / 95th percentile (sorts by p95)' },
    { key: 'bet', label: 'Avg bet', title: 'Average initial bet, units' },
    { key: 'time', label: 'Time', title: 'Wall-clock time' },
  ];
  const shown = cols.filter((c) => !c.hide);

  const clickSort = (key: Key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'order' ? 1 : -1 }));
  const ariaSort = (key: Key) => (sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none');
  const arrow = (key: Key) => (sort.key === key ? (sort.dir === 1 ? '▲' : '▼') : '');

  return (
    <section className={css.resultsCard} aria-label="Results">
      <div className={css.cardHead}>
        <div>
          <h2>Results</h2>
          <p className={css.cardSub}>{rulesText}</p>
        </div>
        <button type="button" className={css.button} onClick={onCopy} disabled={!canCopy}>
          {copied ? 'Copied' : 'Copy Markdown report'}
        </button>
      </div>
      <div className={css.tableScroll}>
        <table className={css.table}>
          <thead>
            <tr>
              <th scope="col" aria-sort={ariaSort('order')}>
                <button type="button" className={css.sortButton} onClick={() => clickSort('order')}>
                  Strategy <span className={css.sortArrow}>{arrow('order')}</span>
                </button>
              </th>
              {shown.map((c) => (
                <th key={c.key} scope="col" className={css.num} aria-sort={ariaSort(c.key)} title={c.title}>
                  <button type="button" className={css.sortButton} onClick={() => clickSort(c.key)}>
                    <span className={css.sortArrow}>{arrow(c.key)}</span> {c.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const s = r.stats;
              const d = flat ? s.edgePct - flat.stats.edgePct : 0;
              return (
                <tr key={r.id} className={r.live ? css.rowLive : ''}>
                  <th scope="row" title={STRATEGY_INFO[r.id].description}>
                    <span className={css.colorKey} style={{ background: STRATEGY_COLOR[r.id] }} aria-hidden="true" />
                    {STRATEGY_INFO[r.id].name}
                    {r.live && <span className={css.liveTag}>{r.status === 'running' ? 'live' : r.status}</span>}
                    {best === r && !r.live && <span className={css.bestTag}>best edge</span>}
                  </th>
                  <td className={css.num}>{formatCompact(s.rounds)}</td>
                  <td className={css.num}>
                    <span className={s.edgePct > 0 ? css.good : s.edgePct < 0 ? css.bad : ''}>{formatSigned(s.edgePct, 3)}</span>
                    <span className={css.se}> ± {s.edgeSePct.toFixed(3)}</span>
                  </td>
                  {flat && <td className={css.num}>{r.id === 'flat' ? '—' : formatSigned(d, 3)}</td>}
                  <td className={css.num}>{formatSigned(s.evPer100, 2)}</td>
                  <td className={css.num}>{fmtUnits(s.sdPer100, 1)}</td>
                  <td className={css.num} title={s.n0 == null ? undefined : formatInt(s.n0)}>
                    {s.n0 == null ? '—' : formatCompact(s.n0)}
                  </td>
                  <td className={css.num}>{fmtPctPlain(s.riskOfRuinPct)}</td>
                  <td className={css.num} title={`${formatInt(s.sessions)} sessions of ${formatInt(s.sessionLength)} rounds`}>
                    {s.sessions > 0 ? fmtPctPlain(s.sessionRuinPct) : '—'}
                  </td>
                  <td className={css.num}>
                    {s.sessions > 0 ? (
                      <>
                        {fmtUnits(s.drawdownMedian, 0)}
                        <span className={css.se}> / </span>
                        {fmtUnits(s.drawdownP95, 0)}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={css.num}>{s.avgBet.toFixed(2)}</td>
                  <td className={css.num}>{formatDuration(r.seconds)}</td>
                </tr>
              );
            })}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={shown.length + 1} className={css.emptyCell}>
                  Run a simulation to compare strategies here. Click a column heading to sort.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className={css.footnote}>
        Edge is net result as a share of initial bets; negative means the house wins. Amounts are betting units. EV/100 and SD/100 are per 100
        rounds; N0 is how many rounds until the expected win equals one standard deviation.
      </p>
    </section>
  );
}
