'use client';

import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  formatCompact,
  formatInt,
  sessionResults,
  type SessionState,
  type StrategyName,
} from '../../../lib/sim';
import { n0Text, pct, prob, se, units } from './util';
import s from './casino.module.css';

export interface LedgerEntry {
  id: number;
  finishedAt: number;
  rules: string;
  penetration: number;
  decks: number;
  rounds: number;
  seed: number;
  complete: boolean;
  results: { strategy: StrategyName; edgePct: number; edgeSePct: number; evPer100: number; avgBet: number; rounds: number }[];
}

interface Props {
  state: SessionState;
  ledger: LedgerEntry[];
  onClearLedger: () => void;
  markdown: () => string;
}

/** Results scoreboard for the current run, plus a ledger of earlier runs. */
export function Scoreboard({ state, ledger, onClearLedger, markdown }: Props) {
  const results = state.status === 'idle' ? [] : sessionResults(state);
  const copy = () => void navigator.clipboard?.writeText(markdown());

  return (
    <section className={s.board} aria-label="Results scoreboard">
      <div className={s.boardHead}>
        <h2 className={s.sectionTitle}>Scoreboard</h2>
        {results.length > 0 && (
          <button type="button" className={s.ghostBtn} onClick={copy}>
            Copy as Markdown
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <div className={s.emptyGauges}>Results appear here as each seat finishes.</div>
      ) : (
        <div className={s.tableScroll}>
          <table className={s.scoreTable} data-testid="scoreboard">
            <thead>
              <tr>
                <th>Strategy</th>
                <th>Edge</th>
                <th>EV / 100</th>
                <th>SD / 100</th>
                <th>N0</th>
                <th>Risk of ruin</th>
                <th>Avg bet</th>
                <th>Rounds</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => {
                const st = r.stats;
                const id = r.config.strategy;
                return (
                  <tr key={id}>
                    <td>
                      <span className={s.keyDot} style={{ background: STRATEGY_COLOR[id] }} aria-hidden /> {STRATEGY_INFO[id].name}
                    </td>
                    <td className={st.edgePct > 0 ? s.goodText : st.edgePct < 0 ? s.badText : ''}>
                      {pct(st.edgePct)} <span className={s.figSe}>{se(st.edgeSePct)}</span>
                    </td>
                    <td>{units(st.evPer100)}</td>
                    <td>{st.sdPer100.toFixed(1)} u</td>
                    <td>{n0Text(st)}</td>
                    <td>{prob(st.riskOfRuinPct)}</td>
                    <td>{st.avgBet.toFixed(2)} u</td>
                    <td>{formatCompact(st.rounds)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {ledger.length > 0 && (
        <div className={s.ledger}>
          <div className={s.boardHead}>
            <h3 className={s.sectionTitle}>Earlier runs</h3>
            <button type="button" className={s.linkBtn} onClick={onClearLedger}>
              Clear
            </button>
          </div>
          <div className={s.tableScroll}>
            <table className={s.scoreTable}>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Rules</th>
                  <th>Pen.</th>
                  <th>Rounds</th>
                  <th>Edge by strategy</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((e) => (
                  <tr key={e.id}>
                    <td>{new Date(e.finishedAt).toLocaleTimeString()}</td>
                    <td>{e.rules}</td>
                    <td>{Math.round(e.penetration * 100)}%</td>
                    <td>
                      {formatInt(e.rounds)}
                      {e.complete ? '' : ' (stopped)'}
                    </td>
                    <td>
                      {e.results.map((r) => (
                        <span key={r.strategy} className={s.ledgerChip}>
                          <span className={s.keyDot} style={{ background: STRATEGY_COLOR[r.strategy] }} aria-hidden />
                          {pct(r.edgePct, 2)}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
