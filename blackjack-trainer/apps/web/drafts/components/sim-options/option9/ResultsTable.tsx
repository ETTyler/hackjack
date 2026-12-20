'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatSigned } from '../../../lib/sim';
import { gbp, hours, pct, type Lens } from './derive';
import s from './lens.module.css';

export function ResultsTable({ lenses }: { lenses: Lens[] }) {
  if (lenses.length === 0) return null;
  return (
    <div className={s.tableScroll}>
      <table className={s.bigTable}>
        <thead>
          <tr>
            <th scope="col">Strategy</th>
            <th scope="col">Rounds</th>
            <th scope="col">Edge % ± SE</th>
            <th scope="col">EV / 100 (u)</th>
            <th scope="col">SD / 100 (u)</th>
            <th scope="col">£ / hour</th>
            <th scope="col">SD £ / hour</th>
            <th scope="col">N0 (hands)</th>
            <th scope="col">Hours to N0</th>
            <th scope="col">Risk of ruin</th>
            <th scope="col">Session ruin</th>
            <th scope="col">Drawdown median</th>
            <th scope="col">Drawdown P95</th>
            <th scope="col">Avg bet (u)</th>
          </tr>
        </thead>
        <tbody>
          {lenses.map((l) => (
            <tr key={l.strategy}>
              <th scope="row">
                <span className={s.swatchSm} style={{ background: STRATEGY_COLOR[l.strategy] }} aria-hidden /> {STRATEGY_INFO[l.strategy].name}
                {l.phase !== 'final' && <span className={s.mutedText}> ({l.phase === 'live' ? 'live' : 'partial'})</span>}
              </th>
              <td>{formatCompact(l.rounds)}</td>
              <td>
                {formatSigned(l.stats.edgePct)} ± {l.stats.edgeSePct.toFixed(3)}
              </td>
              <td>{formatSigned(l.stats.evPer100, 2)}</td>
              <td>{l.stats.sdPer100.toFixed(1)}</td>
              <td>{gbp(l.hourlyWin, true)}</td>
              <td>{gbp(l.hourlySd)}</td>
              <td>{l.stats.n0 != null ? formatCompact(l.stats.n0) : '—'}</td>
              <td>{hours(l.hoursToN0)}</td>
              <td>{pct(l.stats.riskOfRuinPct)}</td>
              <td>{pct(l.stats.sessionRuinPct)}</td>
              <td>
                {gbp(l.drawdownMedian)} <span className={s.mutedText}>({l.stats.drawdownMedian.toFixed(0)} u)</span>
              </td>
              <td>
                {gbp(l.drawdownP95)} <span className={s.mutedText}>({l.stats.drawdownP95.toFixed(0)} u)</span>
              </td>
              <td>{l.stats.avgBet.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
