'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCompact, formatInt, type HistoryPoint, type StrategyName } from '../../../lib/sim';
import { edgeDomain, nearest, niceTicks, pct } from './chartUtils';
import styles from './mission.module.css';

export interface ChartSeries {
  id: StrategyName;
  label: string;
  color: string;
  points: HistoryPoint[];
}

const H = 230;
const M = { top: 14, right: 74, bottom: 28, left: 56 };

/** Edge % (± 1 SE band) against rounds played, one line per strategy, with a table-view twin. */
export function ConvergenceChart({ series, roundsTotal }: { series: ChartSeries[]; roundsTotal: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const [view, setView] = useState<'chart' | 'table'>('chart');

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const live = series.filter((s) => s.points.length > 0);
  const [lo, hi] = useMemo(() => edgeDomain(live.map((s) => s.points), true), [live]);
  const ticks = niceTicks(lo, hi, 5);
  const xTicks = niceTicks(0, roundsTotal, width < 480 ? 3 : 5);
  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (r: number) => M.left + (r / Math.max(1, roundsTotal)) * iw;
  const y = (v: number) => M.top + (1 - (v - lo) / (hi - lo)) * ih;

  // End labels only when they sit well apart; otherwise the legend and tooltip carry identity.
  const ends = live.map((s) => ({ s, p: s.points.at(-1)! })).sort((a, b) => y(a.p.edgePct) - y(b.p.edgePct));
  const endsApart = ends.every((e, i) => i === 0 || y(e.p.edgePct) - y(ends[i - 1]!.p.edgePct) >= 14);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const r = ((e.clientX - box.left) / box.width) * roundsTotal;
    // Snap to the closest real report among all series.
    let best: number | null = null;
    for (const s of live) {
      const p = nearest(s.points, r);
      if (p && (best === null || Math.abs(p.rounds - r) < Math.abs(best - r))) best = p.rounds;
    }
    setHover(best);
  };

  const tipRows =
    hover === null
      ? []
      : live
          .map((s) => ({ s, p: nearest(s.points, hover) }))
          .filter((t): t is { s: ChartSeries; p: HistoryPoint } => !!t.p && inRange(t.p, hover, roundsTotal));
  const tipLeft = hover === null ? 0 : x(hover);

  const deciles = Array.from({ length: 10 }, (_, i) => Math.round(((i + 1) / 10) * roundsTotal));

  return (
    <div className={styles.chartBlock}>
      <div className={styles.chartHead}>
        <ul className={styles.legend} aria-label="Legend">
          {series.map((s) => (
            <li key={s.id}>
              <svg width="16" height="8" aria-hidden="true">
                <line x1="0" x2="16" y1="4" y2="4" stroke={s.color} strokeWidth="2" strokeLinecap="round" />
              </svg>
              {s.label}
            </li>
          ))}
          <li className={styles.legendRef}>
            <svg width="16" height="8" aria-hidden="true">
              <line x1="0" x2="16" y1="4" y2="4" strokeWidth="1.5" strokeDasharray="4 3" />
            </svg>
            break-even
          </li>
        </ul>
        <div className={styles.seg} role="tablist" aria-label="Chart or table">
          <button type="button" role="tab" aria-selected={view === 'chart'} onClick={() => setView('chart')}>
            chart
          </button>
          <button type="button" role="tab" aria-selected={view === 'table'} onClick={() => setView('table')}>
            table
          </button>
        </div>
      </div>

      <div ref={wrap} className={styles.chartWrap} hidden={view !== 'chart'}>
        {live.length === 0 ? (
          <div className={styles.chartEmpty} style={{ height: H }}>
            waiting for the first progress report…
          </div>
        ) : (
          <>
            <svg width={width} height={H} role="img" aria-label="Edge in percent against rounds played, per strategy">
              <defs>
                <clipPath id="o3-plot">
                  <rect x={M.left} y={M.top} width={iw} height={ih} />
                </clipPath>
              </defs>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} className={styles.grid} />
                  <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className={styles.axisText}>
                    {pct(t, t !== 0 && Math.abs(hi - lo) < 1 ? 2 : 1)}
                  </text>
                </g>
              ))}
              {xTicks.map((t) => (
                <text key={t} x={x(t)} y={H - 8} textAnchor={t === 0 ? 'start' : 'middle'} className={styles.axisText}>
                  {formatCompact(t)}
                </text>
              ))}
              <line x1={M.left} x2={M.left + iw} y1={M.top + ih} y2={M.top + ih} className={styles.axis} />
              <g clipPath="url(#o3-plot)">
                {live.map((s) => {
                  const band =
                    s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds)},${y(p.edgePct + p.edgeSePct)}`).join('') +
                    [...s.points].reverse().map((p) => `L${x(p.rounds)},${y(p.edgePct - p.edgeSePct)}`).join('') +
                    'Z';
                  return <path key={`b-${s.id}`} d={band} fill={s.color} opacity={0.1} />;
                })}
                <line x1={M.left} x2={M.left + iw} y1={y(0)} y2={y(0)} className={styles.refLine} />
                {live.map((s) => (
                  <path
                    key={`l-${s.id}`}
                    d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(p.edgePct).toFixed(1)}`).join('')}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ))}
              </g>
              <text x={M.left + iw + 6} y={y(0)} dy="0.32em" className={styles.refText}>
                0% even
              </text>
              {ends.map(({ s, p }) => (
                <g key={`e-${s.id}`}>
                  <circle cx={x(p.rounds)} cy={y(p.edgePct)} r={4} fill={s.color} stroke="var(--panel)" strokeWidth={2} />
                  {endsApart && p.rounds >= roundsTotal * 0.98 && (
                    <text x={x(p.rounds) + 8} y={y(p.edgePct)} dy="0.32em" className={styles.endText}>
                      {pct(p.edgePct, 2)}
                    </text>
                  )}
                </g>
              ))}
              {hover !== null && (
                <>
                  <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ih} className={styles.crosshair} />
                  {tipRows.map(({ s, p }) => (
                    <circle key={`h-${s.id}`} cx={x(p.rounds)} cy={y(Math.min(hi, Math.max(lo, p.edgePct)))} r={4} fill={s.color} stroke="var(--panel)" strokeWidth={2} />
                  ))}
                </>
              )}
              <rect
                x={M.left}
                y={M.top}
                width={iw}
                height={ih}
                fill="transparent"
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
              />
            </svg>
            {hover !== null && tipRows.length > 0 && (
              <div
                className={styles.tooltip}
                style={{ left: Math.min(Math.max(tipLeft + 12, 0), width - 210), top: M.top }}
                role="status"
              >
                <div className={styles.tipHead}>{formatInt(hover)} rounds</div>
                {tipRows.map(({ s, p }) => (
                  <div key={s.id} className={styles.tipRow}>
                    <svg width="12" height="6" aria-hidden="true">
                      <line x1="0" x2="12" y1="3" y2="3" stroke={s.color} strokeWidth="2" />
                    </svg>
                    <strong>{pct(p.edgePct)}</strong>
                    <span>± {p.edgeSePct.toFixed(3)}</span>
                    <span className={styles.tipName}>{s.label}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {view === 'table' && (
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Edge % (± 1 SE) at each tenth of the run</caption>
            <thead>
              <tr>
                <th>rounds</th>
                {series.map((s) => (
                  <th key={s.id}>{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deciles.map((d) => (
                <tr key={d}>
                  <td>{formatCompact(d)}</td>
                  {series.map((s) => {
                    const last = s.points.at(-1);
                    const p = last && last.rounds >= d * 0.999 ? nearest(s.points, d) : undefined;
                    return <td key={s.id}>{p ? `${pct(p.edgePct)} ± ${p.edgeSePct.toFixed(3)}` : '—'}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** A series has a value at `rounds` only once it has got that far. */
function inRange(p: HistoryPoint, rounds: number, total: number): boolean {
  return Math.abs(p.rounds - rounds) <= total * 0.05;
}
