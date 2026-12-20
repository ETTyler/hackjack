'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatSigned, type StrategyName } from '../../../lib/sim';
import { gbp, hours, pct, type Lens, type Plan } from './derive';
import s from './lens.module.css';

const PHASE: Record<Lens['phase'], string> = { live: 'Live', final: 'Final', partial: 'Partial (stopped)' };

function Cell({ label, value, sub, title }: { label: string; value: string; sub?: string | undefined; title?: string }) {
  return (
    <div className={s.cell} title={title}>
      <span className={s.cellLabel}>{label}</span>
      <span className={s.cellValue}>{value}</span>
      {sub && <span className={s.cellSub}>{sub}</span>}
    </div>
  );
}

export function StrategyCards({ order, lenses, plan, runBankrollUnits }: { order: StrategyName[]; lenses: Lens[]; plan: Plan; runBankrollUnits: number | null }) {
  if (order.length === 0) return <p className={s.mutedText}>No strategies selected.</p>;
  const units = runBankrollUnits;
  return (
    <div className={s.cards}>
      {order.map((st) => {
        const l = lenses.find((x) => x.strategy === st);
        const info = STRATEGY_INFO[st];
        return (
          <article key={st} className={`${s.card} ${s.planCard} ${l?.phase === 'live' ? s.planLive : ''}`}>
            <header className={s.planHead}>
              <span className={s.swatch} style={{ background: STRATEGY_COLOR[st] }} aria-hidden />
              <span className={s.planName}>{info.name}</span>
              <span className={`${s.badge} ${l?.phase === 'live' ? s.badgeLive : ''}`}>{l ? PHASE[l.phase] : 'Waiting'}</span>
            </header>
            {l ? (
              <>
                <div className={s.hero}>
                  <span className={s.heroLabel}>Expected win per hour</span>
                  <span className={`${s.heroValue} ${l.hourlyWin >= 0 ? s.good : s.bad}`}>{gbp(l.hourlyWin, true)}</span>
                  <span className={s.heroSub}>
                    ± {gbp(l.hourlySd)} SD per hour · edge {formatSigned(l.stats.edgePct)}% ± {l.stats.edgeSePct.toFixed(3)}
                  </span>
                </div>
                <div className={s.cellGrid}>
                  <Cell label="Hours to N0" value={hours(l.hoursToN0)} sub={l.stats.n0 != null ? `${formatCompact(l.stats.n0)} hands` : 'EV ≤ 0: never'} title="Hours of play until expected win equals one standard deviation" />
                  <Cell label="Risk of ruin" value={pct(l.stats.riskOfRuinPct)} sub={units != null ? `bankroll ${formatCompact(units)} units` : undefined} title="Long-run chance of losing the whole bankroll (diffusion approximation)" />
                  <Cell label="Session ruin" value={pct(l.stats.sessionRuinPct)} sub={`${formatCompact(l.stats.sessions)} sessions`} title="Share of simulated sessions that hit −bankroll at some point" />
                  <Cell label="Drawdown median" value={gbp(l.drawdownMedian)} sub={`${l.stats.drawdownMedian.toFixed(0)} units / session`} />
                  <Cell label="Drawdown P95" value={gbp(l.drawdownP95)} sub={`${l.stats.drawdownP95.toFixed(0)} units / session`} />
                  <Cell label="EV / 100 hands" value={`${formatSigned(l.stats.evPer100, 2)} u`} sub={`${gbp((l.stats.evPer100 * plan.unit))}`} />
                  <Cell label="SD / 100 hands" value={`${l.stats.sdPer100.toFixed(1)} u`} sub={gbp(l.stats.sdPer100 * plan.unit)} />
                  <Cell label="Average bet" value={`${l.stats.avgBet.toFixed(2)} u`} sub={gbp(l.stats.avgBet * plan.unit)} />
                </div>
                <footer className={s.planFoot}>{formatCompact(l.rounds)} rounds{l.phase === 'live' ? ' so far, updating' : ''}</footer>
              </>
            ) : (
              <p className={s.planWaiting}>{info.description}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
