'use client';

import { useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatSigned } from '../../../lib/sim';
import { niceTicks, scale, tickLabel, useWidth } from './chartKit';
import { gbp, pct, type Lens, type Plan } from './derive';
import s from './lens.module.css';

type XMode = 'ror' | 'sd';
const H = 300;
const M = { l: 52, r: 16, t: 18, b: 46 };

export function RiskScatter({ lenses, plan }: { lenses: Lens[]; plan: Plan }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [mode, setMode] = useState<XMode>('ror');
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const xv = (l: Lens) => (mode === 'ror' ? l.stats.riskOfRuinPct : l.stats.sdPer100);
  const xTicks = mode === 'ror' ? [0, 25, 50, 75, 100] : niceTicks(0, Math.max(10, ...lenses.map(xv)) * 1.05, 5);
  const lo = Math.min(0, ...lenses.map((l) => l.stats.evPer100 - l.evSePer100));
  const hi = Math.max(0, ...lenses.map((l) => l.stats.evPer100 + l.evSePer100));
  const pad = (hi - lo || 1) * 0.12;
  const yTicks = niceTicks(lo - pad, hi + pad, 5);
  const x = scale(xTicks[0]!, xTicks[xTicks.length - 1]!, M.l, width - M.r);
  const y = scale(yTicks[0]!, yTicks[yTicks.length - 1]!, H - M.b, M.t);

  // Direct labels: right of the point, else left, below, above — whichever doesn't hit a placed label.
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const labels = lenses.map((l) => {
    const px = x(xv(l));
    const py = y(l.stats.evPer100);
    const text = STRATEGY_INFO[l.strategy].name;
    const w = text.length * 6.6 + 4;
    const h = 14;
    const cands = [
      { x: px + 10, y: py - h / 2, anchor: 'start' as const },
      { x: px - 10 - w, y: py - h / 2, anchor: 'end' as const },
      { x: px - w / 2, y: py + 10, anchor: 'middle' as const },
      { x: px - w / 2, y: py - 10 - h, anchor: 'middle' as const },
    ];
    const fits = (c: (typeof cands)[0]) =>
      c.x >= 0 && c.x + w <= width && !boxes.some((b) => c.x < b.x + b.w && c.x + w > b.x && c.y < b.y + b.h && c.y + h > b.y);
    const c = cands.find(fits) ?? cands[0]!;
    boxes.push({ x: c.x, y: c.y, w, h });
    const tx = c.anchor === 'start' ? c.x : c.anchor === 'end' ? c.x + w : c.x + w / 2;
    return { text, tx, ty: c.y + h - 3, anchor: c.anchor, px, py };
  });

  const hv = hover != null ? lenses[hover] : undefined;
  const xName = mode === 'ror' ? 'Risk of ruin (%)' : 'SD per 100 hands (units)';

  return (
    <section className={`${s.card} ${s.chartCard}`}>
      <div className={s.chartHead}>
        <div>
          <h2>Risk vs reward</h2>
          <p className={s.chartSub}>EV per 100 hands (units) against {mode === 'ror' ? 'risk of ruin for the run’s bankroll' : 'volatility'}. Whiskers: ±1 SE. Up and left is better.</p>
        </div>
        <div className={s.chartTools}>
          <div className={s.seg} role="radiogroup" aria-label="Risk axis">
            <button type="button" role="radio" aria-checked={mode === 'ror'} className={mode === 'ror' ? s.segOn : ''} onClick={() => setMode('ror')}>
              Risk of ruin
            </button>
            <button type="button" role="radio" aria-checked={mode === 'sd'} className={mode === 'sd' ? s.segOn : ''} onClick={() => setMode('sd')}>
              SD / 100
            </button>
          </div>
          <button type="button" className={s.linkBtn} onClick={() => setTable(!table)} aria-pressed={table}>
            {table ? 'Chart' : 'Table'}
          </button>
        </div>
      </div>
      {lenses.length > 1 && !table && (
        <ul className={s.legend}>
          {lenses.map((l) => (
            <li key={l.strategy}>
              <span className={s.legendDot} style={{ background: STRATEGY_COLOR[l.strategy] }} aria-hidden />
              {STRATEGY_INFO[l.strategy].name}
              {l.phase === 'live' && <span className={s.mutedText}> (live)</span>}
            </li>
          ))}
        </ul>
      )}
      {table ? (
        <table className={s.miniTable}>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>EV / 100 (u)</th>
              <th>± SE</th>
              <th>Risk of ruin</th>
              <th>SD / 100 (u)</th>
              <th>£ / hour</th>
            </tr>
          </thead>
          <tbody>
            {lenses.map((l) => (
              <tr key={l.strategy}>
                <td>{STRATEGY_INFO[l.strategy].name}</td>
                <td>{formatSigned(l.stats.evPer100, 2)}</td>
                <td>{l.evSePer100.toFixed(2)}</td>
                <td>{pct(l.stats.riskOfRuinPct)}</td>
                <td>{l.stats.sdPer100.toFixed(1)}</td>
                <td>{gbp(l.hourlyWin, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div ref={ref} className={s.chartBox}>
          {lenses.length === 0 ? (
            <div className={s.chartEmpty} style={{ height: H }}>
              Points appear as soon as the first strategy reports.
            </div>
          ) : (
            <svg width={width} height={H} role="img" aria-label={`Scatter of EV per 100 hands against ${xName}`}>
              {yTicks.map((t) => (
                <g key={`y${t}`}>
                  <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} className={s.grid} />
                  <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className={s.tick}>
                    {tickLabel(t)}
                  </text>
                </g>
              ))}
              {xTicks.map((t) => (
                <g key={`x${t}`}>
                  <line x1={x(t)} x2={x(t)} y1={M.t} y2={H - M.b} className={s.grid} />
                  <text x={x(t)} y={H - M.b + 16} textAnchor="middle" className={s.tick}>
                    {tickLabel(t)}
                    {mode === 'ror' ? '%' : ''}
                  </text>
                </g>
              ))}
              <line x1={M.l} x2={width - M.r} y1={y(0)} y2={y(0)} className={s.refLine} />
              <text x={width - M.r} y={y(0) - 5} textAnchor="end" className={s.refText}>
                Break-even 0
              </text>
              <text x={(M.l + width - M.r) / 2} y={H - 6} textAnchor="middle" className={s.axisTitle}>
                {xName}
              </text>
              <text x={14} y={(M.t + H - M.b) / 2} textAnchor="middle" className={s.axisTitle} transform={`rotate(-90 14 ${(M.t + H - M.b) / 2})`}>
                EV / 100 hands (units)
              </text>
              {lenses.map((l, i) => {
                const px = x(xv(l));
                const color = STRATEGY_COLOR[l.strategy];
                return (
                  <g
                    key={l.strategy}
                    tabIndex={0}
                    role="button"
                    aria-label={`${STRATEGY_INFO[l.strategy].name}: EV ${formatSigned(l.stats.evPer100, 2)} units per 100, risk of ruin ${pct(l.stats.riskOfRuinPct)}`}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className={s.point}
                  >
                    <line x1={px} x2={px} y1={y(l.stats.evPer100 - l.evSePer100)} y2={y(l.stats.evPer100 + l.evSePer100)} stroke={color} strokeWidth={1.5} opacity={0.7} />
                    <circle cx={px} cy={y(l.stats.evPer100)} r={14} fill="transparent" />
                    <circle cx={px} cy={y(l.stats.evPer100)} r={hover === i ? 7 : 5.5} fill={l.phase === 'live' ? 'var(--panel)' : color} stroke={l.phase === 'live' ? color : 'var(--panel)'} strokeWidth={2} />
                  </g>
                );
              })}
              {labels.map((lb) => (
                <text key={lb.text} x={lb.tx} y={lb.ty} textAnchor={lb.anchor} className={s.directLabel}>
                  {lb.text}
                </text>
              ))}
            </svg>
          )}
          {hv && (
            <div
              className={s.tooltip}
              style={{ left: Math.min(width - 210, Math.max(0, x(xv(hv)) + 14)), top: Math.max(0, y(hv.stats.evPer100) - 40) }}
              role="status"
            >
              <div className={s.ttTitle}>
                <span className={s.ttKey} style={{ background: STRATEGY_COLOR[hv.strategy] }} />
                {STRATEGY_INFO[hv.strategy].name}
                {hv.phase === 'live' && ' · live'}
              </div>
              <div>
                <strong>{formatSigned(hv.stats.evPer100, 2)} u</strong> EV / 100 (± {hv.evSePer100.toFixed(2)})
              </div>
              <div>
                <strong>{gbp(hv.hourlyWin, true)}</strong> per hour
              </div>
              <div>
                <strong>{pct(hv.stats.riskOfRuinPct)}</strong> risk of ruin
              </div>
              <div>
                <strong>{hv.stats.sdPer100.toFixed(1)} u</strong> SD / 100
              </div>
            </div>
          )}
        </div>
      )}
      <p className={s.chartNote}>Hollow point = still running; it moves as rounds accumulate. Plan: {gbp(plan.unit)} units.</p>
    </section>
  );
}
