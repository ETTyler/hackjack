'use client';

import { useState } from 'react';
import { formatCompact, formatInt, formatSigned, STRATEGY_COLOR, STRATEGY_INFO, type HistoryPoint, type StrategyName } from '../../../lib/sim';
import { niceTicks, tickDigits, useWidth } from './useWidth';
import css from './chart.module.css';

export interface Series {
  strategy: StrategyName;
  points: HistoryPoint[];
  /** Still running: the line end gets a pulsing dot. */
  live?: boolean;
}

type Metric = 'edge' | 'ev';

const M = { top: 14, right: 116, bottom: 30, left: 52 };
const HEIGHT = 260;

/** Running estimate of the edge (± 1 SE band) or EV per 100 against rounds played, one line per strategy. */
export function ConvergenceChart({ series, xMax, title = 'Convergence' }: { series: Series[]; xMax: number; title?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [metric, setMetric] = useState<Metric>('edge');
  const [table, setTable] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const drawn = series.filter((s) => s.points.length > 0);
  const right = width < 480 ? 12 : M.right;
  const plotW = Math.max(60, width - M.left - right);
  const plotH = HEIGHT - M.top - M.bottom;

  const value = (p: HistoryPoint) => (metric === 'edge' ? p.edgePct : p.evPer100);

  const { lo, hi, ticks, digits } = (() => {
    // Scale on points past the first few percent of the run, so the wild early estimates don't flatten the rest.
    let lo = 0;
    let hi = 0;
    let any = false;
    for (const s of drawn) {
      const last = s.points.at(-1)!.rounds;
      const cut = Math.min(last * 0.08, xMax * 0.04);
      for (const p of s.points) {
        if (p.rounds < cut && p !== s.points.at(-1)) continue;
        const v = value(p);
        const se = metric === 'edge' ? p.edgeSePct : 0;
        lo = Math.min(lo, v - se);
        hi = Math.max(hi, v + se);
        any = true;
      }
    }
    if (!any) {
      lo = -1;
      hi = 1;
    }
    const pad = (hi - lo) * 0.08 || 0.1;
    lo -= pad;
    hi += pad;
    const ticks = niceTicks(lo, hi, 5);
    return { lo: Math.min(lo, ticks[0]!), hi: Math.max(hi, ticks.at(-1)!), ticks, digits: tickDigits(ticks) };
  })();

  const x = (r: number) => M.left + (r / Math.max(1, xMax)) * plotW;
  const y = (v: number) => M.top + ((hi - v) / (hi - lo)) * plotH;
  const xTicks = niceTicks(0, xMax, width < 480 ? 3 : 5);

  const path = (pts: HistoryPoint[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(value(p)).toFixed(1)}`).join('');
  const band = (pts: HistoryPoint[]) => {
    const up = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(p.edgePct + p.edgeSePct).toFixed(1)}`).join('');
    const down = [...pts].reverse().map((p) => `L${x(p.rounds).toFixed(1)},${y(p.edgePct - p.edgeSePct).toFixed(1)}`).join('');
    return `${up}${down}Z`;
  };

  // End labels: one per line, pushed apart only if they overlap; skipped on narrow screens (legend carries it).
  const labels = (() => {
    if (right < 60) return [];
    const ls = drawn.map((s) => {
      const p = s.points.at(-1)!;
      return { s: s.strategy, y0: y(value(p)), y: y(value(p)), text: metric === 'edge' ? `${formatSigned(p.edgePct)}%` : formatSigned(p.evPer100, 2), x: x(p.rounds) };
    });
    ls.sort((a, b) => a.y0 - b.y0);
    for (let i = 1; i < ls.length; i++) if (ls[i]!.y - ls[i - 1]!.y < 14) ls[i]!.y = ls[i - 1]!.y + 14;
    return ls;
  })();

  const nearest = (pts: HistoryPoint[], r: number) => {
    let a = 0;
    let b = pts.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (pts[m]!.rounds < r) a = m;
      else b = m;
    }
    return Math.abs(pts[a]!.rounds - r) <= Math.abs(pts[b]!.rounds - r) ? pts[a]! : pts[b]!;
  };

  const hover = hoverX === null ? null : (() => {
    const r = ((hoverX - M.left) / plotW) * xMax;
    const rows = drawn
      .filter((s) => s.points[0]!.rounds <= r * 1.05 + 1)
      .map((s) => ({ s: s.strategy, p: nearest(s.points, Math.min(r, s.points.at(-1)!.rounds)) }));
    if (!rows.length) return null;
    const snap = rows[0]!.p.rounds;
    return { rows, snap };
  })();

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    setHoverX(Math.min(M.left + plotW, Math.max(M.left, e.clientX - box.left)));
  };

  const tableRows = (() => {
    const all = drawn.flatMap((s) => s.points.map((p) => p.rounds));
    if (!all.length) return [];
    const maxR = Math.max(...all);
    const marks = Array.from({ length: 10 }, (_, i) => Math.round(((i + 1) / 10) * maxR));
    return marks.map((r) => ({ r, cells: drawn.map((s) => (s.points[0]!.rounds <= r ? nearest(s.points, r) : null)) }));
  })();

  return (
    <div className={css.chart}>
      <div className={css.head}>
        <div>
          <div className={css.title}>{title}</div>
          <div className={css.sub}>
            {metric === 'edge' ? 'Running player edge, % of initial bets, shaded ± 1 SE' : 'Running EV per 100 hands, units'} · x: rounds played
          </div>
        </div>
        <div className={css.toggles} role="group" aria-label="Chart options">
          <button type="button" className={metric === 'edge' ? css.on : ''} onClick={() => setMetric('edge')}>Edge %</button>
          <button type="button" className={metric === 'ev' ? css.on : ''} onClick={() => setMetric('ev')}>EV / 100</button>
          <button type="button" className={table ? css.on : ''} onClick={() => setTable((t) => !t)} aria-pressed={table}>Table</button>
        </div>
      </div>
      {drawn.length > 1 && (
        <ul className={css.legend}>
          {drawn.map((s) => (
            <li key={s.strategy}>
              <span className={css.key} style={{ background: STRATEGY_COLOR[s.strategy] }} />
              {STRATEGY_INFO[s.strategy].name}
            </li>
          ))}
        </ul>
      )}
      <div ref={ref} className={css.plotWrap}>
        {table ? (
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead>
                <tr>
                  <th>Rounds</th>
                  {drawn.map((s) => (
                    <th key={s.strategy}>{STRATEGY_INFO[s.strategy].name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr key={row.r}>
                    <td>{formatInt(row.r)}</td>
                    {row.cells.map((p, i) => (
                      <td key={i}>
                        {p ? (metric === 'edge' ? `${formatSigned(p.edgePct)}% ± ${p.edgeSePct.toFixed(3)}` : formatSigned(p.evPer100, 2)) : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!tableRows.length && <p className={css.empty}>No data yet.</p>}
          </div>
        ) : (
          <svg width={width} height={HEIGHT} className={css.svg} role="img" aria-label={`${title}: ${metric === 'edge' ? 'edge' : 'EV per 100'} by rounds played`}>
            <defs>
              <clipPath id={`clip5-${title.replace(/\W/g, '')}`}>
                <rect x={M.left} y={M.top} width={plotW + 2} height={plotH} />
              </clipPath>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} className={css.grid} />
                <text x={M.left - 8} y={y(t)} className={css.yTick}>
                  {metric === 'edge' ? `${t.toFixed(digits)}%` : t.toFixed(digits)}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t} x={x(t)} y={HEIGHT - 10} className={css.xTick}>
                {formatCompact(t)}
              </text>
            ))}
            <line x1={M.left} x2={M.left + plotW} y1={M.top + plotH} y2={M.top + plotH} className={css.axis} />
            <g clipPath={`url(#clip5-${title.replace(/\W/g, '')})`}>
              {metric === 'edge' && drawn.map((s) => <path key={`b-${s.strategy}`} d={band(s.points)} fill={STRATEGY_COLOR[s.strategy]} opacity={0.1} />)}
              {lo < 0 && hi > 0 && <line x1={M.left} x2={M.left + plotW} y1={y(0)} y2={y(0)} className={css.ref} />}
              {drawn.map((s) => (
                <path key={s.strategy} d={path(s.points)} stroke={STRATEGY_COLOR[s.strategy]} className={css.line} />
              ))}
            </g>
            {lo < 0 && hi > 0 && (
              <text x={M.left + 6} y={y(0) - 5} className={css.refLabel}>
                break-even 0
              </text>
            )}
            {drawn.map((s) => {
              const p = s.points.at(-1)!;
              const cy = y(value(p));
              if (cy < M.top - 2 || cy > M.top + plotH + 2) return null;
              return (
                <g key={`e-${s.strategy}`}>
                  {s.live && <circle cx={x(p.rounds)} cy={cy} r={8} fill={STRATEGY_COLOR[s.strategy]} className={css.pulse} />}
                  <circle cx={x(p.rounds)} cy={cy} r={4} fill={STRATEGY_COLOR[s.strategy]} className={css.dot} />
                </g>
              );
            })}
            {labels.map((l) => (
              <g key={`l-${l.s}`}>
                {Math.abs(l.y - l.y0) > 2 && <line x1={l.x + 6} x2={M.left + plotW + 8} y1={l.y0} y2={l.y} className={css.leader} />}
                <text x={M.left + plotW + 10} y={l.y} className={css.endLabel}>
                  {l.text}
                  <tspan className={css.endName}> {STRATEGY_INFO[l.s].name.split(',')[0]}</tspan>
                </text>
              </g>
            ))}
            {hover && (
              <line x1={x(hover.snap)} x2={x(hover.snap)} y1={M.top} y2={M.top + plotH} className={css.cross} />
            )}
            <rect
              x={M.left}
              y={M.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHoverX(null)}
            />
            {!drawn.length && (
              <text x={M.left + plotW / 2} y={M.top + plotH / 2} className={css.emptySvg}>
                Waiting for the first results…
              </text>
            )}
          </svg>
        )}
        {hover && !table && (
          <div
            className={css.tip}
            style={{ left: Math.min(Math.max(8, x(hover.snap) + 12), width - 230), top: M.top + 4 }}
          >
            <div className={css.tipHead}>{formatInt(hover.snap)} rounds</div>
            {hover.rows.map(({ s, p }) => (
              <div key={s} className={css.tipRow}>
                <span className={css.tipKey} style={{ background: STRATEGY_COLOR[s] }} />
                <strong>{metric === 'edge' ? `${formatSigned(p.edgePct)}%` : formatSigned(p.evPer100, 2)}</strong>
                {metric === 'edge' && <span className={css.tipSe}>± {p.edgeSePct.toFixed(3)}</span>}
                <span className={css.tipName}>{STRATEGY_INFO[s].name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
