'use client';

import { useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, type StrategyName } from '../../../lib/sim';
import { niceTicks, scale, tickLabel, useWidth } from './chartKit';
import { gbp, pathAt, type Lens, type Plan } from './derive';
import s from './lens.module.css';

const H = 300;
const M = { l: 60, r: 18, t: 16, b: 40 };
const STEPS = 80;

/** Standard normal CDF (Abramowitz–Stegun 7.1.26). */
function phi(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

const HORIZONS = [10, 50, 200, 1000];

export function FanChart({ lenses, plan, setHorizon }: { lenses: Lens[]; plan: Plan; setHorizon: (h: number) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<StrategyName | null>(null);
  const [hoverH, setHoverH] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const best = [...lenses].sort((a, b) => b.hourlyWin - a.hourlyWin)[0];
  const lens = lenses.find((l) => l.strategy === picked) ?? best;
  const horizon = plan.horizonHours;

  const pts = lens
    ? Array.from({ length: STEPS + 1 }, (_, i) => {
        const h = (i / STEPS) * horizon;
        const { mean, sd } = pathAt(lens.stats, plan, h);
        return { h, mean, sd };
      })
    : [];
  const end = pts[pts.length - 1];
  let lo = Math.min(0, ...pts.map((p) => p.mean - 2 * p.sd));
  const hi = Math.max(0, ...pts.map((p) => p.mean + 2 * p.sd));
  const bankInRange = -plan.bankroll >= lo * 1.5;
  if (bankInRange) lo = Math.min(lo, -plan.bankroll);
  const yTicks = niceTicks(lo, hi, 5);
  const xTicks = niceTicks(0, horizon, width < 480 ? 3 : 5).filter((t) => t <= horizon);
  const x = scale(0, horizon, M.l, width - M.r);
  const y = scale(yTicks[0]!, yTicks[yTicks.length - 1]!, H - M.b, M.t);

  const area = (k: number) =>
    [...pts.map((p) => `${x(p.h)},${y(p.mean + k * p.sd)}`), ...[...pts].reverse().map((p) => `${x(p.h)},${y(p.mean - k * p.sd)}`)].join(' ');
  const color = lens ? STRATEGY_COLOR[lens.strategy] : 'var(--muted)';

  const hov = hoverH != null && lens ? { h: hoverH, ...pathAt(lens.stats, plan, hoverH) } : null;
  const ahead = (m: number, sd: number) => (sd > 0 ? phi(m / sd) * 100 : m > 0 ? 100 : 0);
  const tableRows = lens ? [0.1, 0.25, 0.5, 1].map((f) => ({ h: horizon * f, ...pathAt(lens.stats, plan, horizon * f) })) : [];

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - r.left + M.l;
    const h = Math.max(0, Math.min(horizon, ((px - M.l) / (width - M.l - M.r)) * horizon));
    setHoverH(Math.round(h / (horizon / STEPS)) * (horizon / STEPS));
  };

  return (
    <section className={`${s.card} ${s.chartCard}`}>
      <div className={s.chartHead}>
        <div>
          <h2>Expected path over {horizon.toLocaleString('en-GB')} hours</h2>
          <p className={s.chartSub}>
            Derived from the simulated EV and SD (normal approximation), not simulated paths. Line: expected cumulative win. Bands: ±1 SD (about 68% of players) and ±2 SD (about 95%).
          </p>
        </div>
        <div className={s.chartTools}>
          <button type="button" className={s.linkBtn} onClick={() => setTable(!table)} aria-pressed={table}>
            {table ? 'Chart' : 'Table'}
          </button>
        </div>
      </div>
      <div className={s.fanControls}>
        <div className={s.pills} role="radiogroup" aria-label="Strategy for the expected path">
          {lenses.map((l) => (
            <button key={l.strategy} type="button" role="radio" aria-checked={lens?.strategy === l.strategy} className={`${s.pill} ${lens?.strategy === l.strategy ? s.pillOn : ''}`} onClick={() => setPicked(l.strategy)}>
              <span className={s.lineKey} style={{ background: STRATEGY_COLOR[l.strategy] }} aria-hidden />
              {STRATEGY_INFO[l.strategy].name}
            </button>
          ))}
        </div>
        <div className={s.horizon}>
          <label htmlFor="o9-horizon">Hours</label>
          <input
            id="o9-horizon"
            className={`${s.input} ${s.inputSm}`}
            type="number"
            min={1}
            max={100000}
            value={horizon}
            onChange={(e) => setHorizon(Math.max(1, Math.min(100_000, Math.round(Number(e.target.value) || 1))))}
          />
          <div className={s.quick}>
            {HORIZONS.map((h) => (
              <button key={h} type="button" className={horizon === h ? s.quickOn : ''} onClick={() => setHorizon(h)}>
                {h}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!lens ? (
        <div className={s.chartEmpty} style={{ height: 200 }}>
          The expected path appears once a strategy reports its EV and SD.
        </div>
      ) : table ? (
        <table className={s.miniTable}>
          <thead>
            <tr>
              <th>Hours</th>
              <th>Hands</th>
              <th>Expected</th>
              <th>68% range</th>
              <th>95% range</th>
              <th>Chance ahead</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((r) => (
              <tr key={r.h}>
                <td>{+r.h.toFixed(1)}</td>
                <td>{Math.round(r.h * plan.handsPerHour).toLocaleString('en-GB')}</td>
                <td>{gbp(r.mean, true)}</td>
                <td>
                  {gbp(r.mean - r.sd, true)} to {gbp(r.mean + r.sd, true)}
                </td>
                <td>
                  {gbp(r.mean - 2 * r.sd, true)} to {gbp(r.mean + 2 * r.sd, true)}
                </td>
                <td>{ahead(r.mean, r.sd).toFixed(0)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div ref={ref} className={s.chartBox}>
          <svg width={width} height={H} role="img" aria-label={`Expected cumulative win for ${STRATEGY_INFO[lens.strategy].name} with one and two standard deviation bands`}>
            {yTicks.map((t) => (
              <g key={`y${t}`}>
                <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} className={s.grid} />
                <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className={s.tick}>
                  {tickLabel(t, '£')}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={`x${t}`} x={x(t)} y={H - M.b + 16} textAnchor="middle" className={s.tick}>
                {tickLabel(t)}h
              </text>
            ))}
            <line x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} className={s.grid} />
            <polygon points={area(2)} fill={color} opacity={0.09} />
            <polygon points={area(1)} fill={color} opacity={0.16} />
            <line x1={M.l} x2={width - M.r} y1={y(0)} y2={y(0)} className={s.refLine} />
            <text x={M.l + 6} y={y(0) - 5} className={s.refText}>
              Break-even £0
            </text>
            {bankInRange && (
              <>
                <line x1={M.l} x2={width - M.r} y1={y(-plan.bankroll)} y2={y(-plan.bankroll)} className={s.refLine} />
                <text x={M.l + 6} y={y(-plan.bankroll) - 5} className={s.refText}>
                  Bankroll lost −{gbp(plan.bankroll)}
                </text>
              </>
            )}
            <polyline points={pts.map((p) => `${x(p.h)},${y(p.mean)}`).join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {end && <circle cx={x(end.h)} cy={y(end.mean)} r={4.5} fill={color} stroke="var(--panel)" strokeWidth={2} />}
            {hov && (
              <>
                <line x1={x(hov.h)} x2={x(hov.h)} y1={M.t} y2={H - M.b} className={s.crosshair} />
                <circle cx={x(hov.h)} cy={y(hov.mean)} r={4} fill={color} stroke="var(--panel)" strokeWidth={2} />
              </>
            )}
            <text x={(M.l + width - M.r) / 2} y={H - 4} textAnchor="middle" className={s.axisTitle}>
              Hours played at {plan.handsPerHour} hands/hour
            </text>
            <rect x={M.l} y={M.t} width={Math.max(0, width - M.l - M.r)} height={H - M.t - M.b} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHoverH(null)} />
          </svg>
          {hov && (
            <div className={s.tooltip} style={{ left: Math.min(width - 220, Math.max(0, x(hov.h) + 12)), top: M.t }} role="status">
              <div className={s.ttTitle}>
                <span className={s.ttKey} style={{ background: color }} />
                After {+hov.h.toFixed(1)} h · {Math.round(hov.h * plan.handsPerHour).toLocaleString('en-GB')} hands
              </div>
              <div>
                <strong>{gbp(hov.mean, true)}</strong> expected
              </div>
              <div>
                <strong>
                  {gbp(hov.mean - hov.sd, true)} to {gbp(hov.mean + hov.sd, true)}
                </strong>{' '}
                ±1 SD
              </div>
              <div>
                <strong>
                  {gbp(hov.mean - 2 * hov.sd, true)} to {gbp(hov.mean + 2 * hov.sd, true)}
                </strong>{' '}
                ±2 SD
              </div>
              <div>
                <strong>{ahead(hov.mean, hov.sd).toFixed(0)}%</strong> chance of being ahead
              </div>
            </div>
          )}
        </div>
      )}
      {lens && end && (
        <div className={s.fanSummary}>
          <div>
            <span>Expected after {horizon.toLocaleString('en-GB')} h</span>
            <strong className={end.mean >= 0 ? s.good : s.bad}>{gbp(end.mean, true)}</strong>
          </div>
          <div>
            <span>68% range</span>
            <strong>
              {gbp(end.mean - end.sd, true)} to {gbp(end.mean + end.sd, true)}
            </strong>
          </div>
          <div>
            <span>95% range</span>
            <strong>
              {gbp(end.mean - 2 * end.sd, true)} to {gbp(end.mean + 2 * end.sd, true)}
            </strong>
          </div>
          <div>
            <span>Chance of being ahead</span>
            <strong>{ahead(end.mean, end.sd).toFixed(0)}%</strong>
          </div>
          {lens.phase === 'live' && <p className={s.mutedText}>Using live figures; the fan will settle as the run converges.</p>}
        </div>
      )}
    </section>
  );
}
