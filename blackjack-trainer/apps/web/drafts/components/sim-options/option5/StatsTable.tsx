import { formatCompact, formatSigned, STRATEGY_COLOR, STRATEGY_INFO, type Stats, type StrategyName } from '../../../lib/sim';
import { fmtEv, fmtN0, fmtPct, hasSessions } from './store';
import css from './notebook.module.css';

export interface StatsRow {
  strategy: StrategyName;
  stats: Stats | null;
  status?: string;
  note?: string | undefined;
  partial?: boolean;
}

/** All outcome figures, one row per strategy. Signed values carry --good/--bad alongside their sign. */
export function StatsTable({ rows, caption }: { rows: StatsRow[]; caption?: string }) {
  return (
    <div className={css.tableWrap}>
      <table className={css.stats}>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            <th scope="col">Strategy</th>
            <th scope="col" title="Player edge in % of initial bets, ± 1 standard error. Negative = house edge.">Edge % ± SE</th>
            <th scope="col" title="Expected win per 100 hands, in units">EV / 100</th>
            <th scope="col" title="Standard deviation per 100 hands, in units">SD / 100</th>
            <th scope="col">Avg bet</th>
            <th scope="col" title="Rounds until expected win equals one standard deviation">N0</th>
            <th scope="col" title="Long-run risk of ruin for the bankroll">Risk of ruin</th>
            <th scope="col" title="Share of sessions that lost the whole bankroll">Session ruin</th>
            <th scope="col" title="Median peak-to-trough fall within a session, units">DD median</th>
            <th scope="col" title="95th percentile drawdown within a session, units">DD p95</th>
            <th scope="col">Rounds</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ strategy, stats: s, status, note, partial }) => (
            <tr key={strategy} className={status === 'running' ? css.rowLive : status === 'queued' ? css.rowQueued : ''}>
              <th scope="row">
                <span className={css.swatch} style={{ background: STRATEGY_COLOR[strategy] }} aria-hidden />
                {STRATEGY_INFO[strategy].name}
                {status === 'running' && <span className={css.liveTag}>live {note}</span>}
                {status === 'queued' && <span className={css.queuedTag}>queued</span>}
                {(partial || status === 'stopped') && <span className={css.queuedTag}>partial</span>}
              </th>
              {s ? (
                <>
                  <td>
                    <span className={s.edgePct >= 0 ? css.pos : css.neg}>{formatSigned(s.edgePct)}</span>
                    <span className={css.dim}> ± {s.edgeSePct.toFixed(3)}</span>
                  </td>
                  <td>
                    <span className={s.evPer100 >= 0 ? css.pos : css.neg}>{fmtEv(s.evPer100)}</span>
                  </td>
                  <td>{s.sdPer100.toFixed(1)}</td>
                  <td>{s.avgBet.toFixed(2)}</td>
                  <td>{fmtN0(s)}</td>
                  <td>{fmtPct(s.riskOfRuinPct)}</td>
                  <td>{hasSessions(s) ? fmtPct(s.sessionRuinPct) : '—'}</td>
                  <td>{hasSessions(s) ? s.drawdownMedian.toFixed(0) : '—'}</td>
                  <td>{hasSessions(s) ? s.drawdownP95.toFixed(0) : '—'}</td>
                  <td>{formatCompact(s.rounds)}</td>
                </>
              ) : (
                <td colSpan={10} className={css.dim}>
                  {status === 'queued' ? 'Waiting to run' : 'No results'}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
