'use client';

import { useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO } from '../../../lib/sim';
import { niceTicks, scale, tickLabel, useWidth } from './chartKit';
import { gbp, type Lens, type Plan } from './derive';
import s from './lens.module.css';

const BAR = 14;
const GAP = 3;
const NAME = 18;
const ROW = NAME + BAR * 2 + GAP + 14;
const M = { t: 10, b: 30, r: 56 };

export function DrawdownBars({ lenses, plan, sessionHands }: { lenses: Lens[]; plan: Plan; sessionHands: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const [table, setTable] = useState(false);

  const labelW = 62;
  const maxP95 = Math.max(1, ...lenses.map((l) => l.drawdownP95));
  const showBank = plan.bankroll <= maxP95 * 1.6;
  const ticks = niceTicks(0, Math.max(maxP95, showBank ? plan.bankroll : 0) * 1.04, width < 480 ? 3 : 5);
  const x = scale(0, ticks[ticks.length - 1]!, labelW, width - M.r);
  const H = M.t + lenses.length * ROW + M.b;
  const coverage = lenses.length ? plan.bankroll / maxP95 : 0;

  const bar = (l: Lens, which: 'median' | 'p95', y0: number) => {
    const v = which === 'median' ? l.drawdownMedian : l.drawdownP95;
    const w = Math.max(0, x(v) - labelW);
    const r = Math.min(4, w / 2);
    const key = `${l.strategy}-${which}`;
    const path = `M${labelW},${y0} h${w - r} a${r},${r} 0 0 1 ${r},${r} v${BAR - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(w - r)} z`;
    return (
      <g
        key={key}
        tabIndex={0}
        role="img"
        aria-label={`${STRATEGY_INFO[l.strategy].name} ${which === 'median' ? 'median' : '95th percentile'} drawdown ${gbp(v)}`}
        onPointerEnter={() => setHover(key)}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(key)}
        onBlur={() => setHover(null)}
        className={s.barG}
      >
        <rect x={labelW} y={y0 - 2} width={width - M.r - labelW} height={BAR + 4} fill="transparent" />
        {w > 0 && <path d={path} fill={STRATEGY_COLOR[l.strategy]} opacity={which === 'median' ? (hover === key ? 0.65 : 0.45) : hover === key ? 1 : 0.9} />}
        <text x={labelW + w + 6} y={y0 + BAR - 3} className={s.barValue}>
          {gbp(v)}
        </text>
        <text x={labelW - 8} y={y0 + BAR - 3} textAnchor="end" className={s.tick}>
          {which === 'median' ? 'median' : 'P95'}
        </text>
      </g>
    );
  };

  return (
    <section className={`${s.card} ${s.chartCard}`}>
      <div className={s.chartHead}>
        <div>
          <h2>Session drawdown</h2>
          <p className={s.chartSub}>
            Deepest fall from a session’s peak, in £ at your unit size{sessionHands ? `, sessions of ${sessionHands.toLocaleString('en-GB')} hands` : ''}. Lighter bar: median session. Solid: worst 5% (P95).
          </p>
        </div>
        <div className={s.chartTools}>
          <button type="button" className={s.linkBtn} onClick={() => setTable(!table)} aria-pressed={table}>
            {table ? 'Chart' : 'Table'}
          </button>
        </div>
      </div>
      {table ? (
        <table className={s.miniTable}>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Median (£)</th>
              <th>P95 (£)</th>
              <th>Median (u)</th>
              <th>P95 (u)</th>
              <th>Session ruin</th>
            </tr>
          </thead>
          <tbody>
            {lenses.map((l) => (
              <tr key={l.strategy}>
                <td>{STRATEGY_INFO[l.strategy].name}</td>
                <td>{gbp(l.drawdownMedian)}</td>
                <td>{gbp(l.drawdownP95)}</td>
                <td>{l.stats.drawdownMedian.toFixed(1)}</td>
                <td>{l.stats.drawdownP95.toFixed(1)}</td>
                <td>{l.stats.sessionRuinPct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div ref={ref} className={s.chartBox}>
          {lenses.length === 0 ? (
            <div className={s.chartEmpty} style={{ height: 180 }}>
              Drawdowns appear once a strategy has played a full session.
            </div>
          ) : (
            <svg width={width} height={H} role="img" aria-label="Median and 95th percentile session drawdown per strategy">
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={x(t)} x2={x(t)} y1={M.t} y2={H - M.b} className={s.grid} />
                  <text x={x(t)} y={H - M.b + 16} textAnchor="middle" className={s.tick}>
                    {tickLabel(t, '£')}
                  </text>
                </g>
              ))}
              {lenses.map((l, i) => {
                const top = M.t + i * ROW;
                const y0 = top + NAME;
                return (
                  <g key={l.strategy}>
                    <rect x={0} y={top + 3} width={9} height={9} rx={2} fill={STRATEGY_COLOR[l.strategy]} />
                    <text x={15} y={top + 12} className={s.rowName}>
                      {STRATEGY_INFO[l.strategy].name}
                      {l.phase === 'live' ? ' (live)' : ''}
                    </text>
                    {bar(l, 'median', y0)}
                    {bar(l, 'p95', y0 + BAR + GAP)}
                  </g>
                );
              })}
              {showBank && (
                <g>
                  <line x1={x(plan.bankroll)} x2={x(plan.bankroll)} y1={M.t - 4} y2={H - M.b} className={s.refLine} />
                  <text x={x(plan.bankroll) - 4} y={H - M.b - 4} textAnchor="end" className={s.refText}>
                    Bankroll {gbp(plan.bankroll)}
                  </text>
                </g>
              )}
            </svg>
          )}
        </div>
      )}
      {lenses.length > 0 && (
        <p className={s.chartNote}>
          {coverage >= 1
            ? `Your ${gbp(plan.bankroll)} bankroll covers the deepest P95 drawdown ${coverage.toFixed(1)}×.`
            : `Warning: the deepest P95 drawdown (${gbp(maxP95)}) is larger than your ${gbp(plan.bankroll)} bankroll.`}
        </p>
      )}
    </section>
  );
}
