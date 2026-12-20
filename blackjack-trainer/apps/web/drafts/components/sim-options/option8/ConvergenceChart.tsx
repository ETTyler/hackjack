'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCompact, formatInt, formatSigned, type HistoryPoint } from '../../../lib/sim';
import css from './option8.module.css';

export interface Series {
  id: string;
  label: string;
  color: string;
  points: HistoryPoint[];
}

const H = 260;
const M = { top: 14, right: 118, bottom: 30, left: 52 };

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

function ticks(lo: number, hi: number, count: number): number[] {
  const step = niceStep(hi - lo || 1, count);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** Nearest history point to a round count. */
function nearest(points: HistoryPoint[], rounds: number): HistoryPoint | undefined {
  let best: HistoryPoint | undefined;
  let d = Infinity;
  for (const p of points) {
    const k = Math.abs(p.rounds - rounds);
    if (k < d) {
      d = k;
      best = p;
    }
  }
  return best;
}

/**
 * Edge % against rounds played for each strategy, with a ±1 SE wash, a dashed break-even line at 0% and a
 * crosshair tooltip. One y-axis. Early points are noisy, so the scale is set from the later part of each run and
 * the first few points may run off the top or bottom.
 */
export function ConvergenceChart({ series, totalRounds }: { series: Series[]; totalRounds: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const hasData = series.some((s) => s.points.length > 0);
  const clipId = useMemo(() => `o8clip${Math.random().toString(36).slice(2)}`, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [table, hasData]);

  const narrow = width < 520;
  const margin = { ...M, right: narrow ? 14 : M.right };
  const pw = width - margin.left - margin.right;
  const ph = H - margin.top - margin.bottom;
  const shown = series.filter((s) => s.points.length > 0);

  const xMax = Math.max(totalRounds, ...shown.map((s) => s.points.at(-1)!.rounds), 1);
  let lo = 0;
  let hi = 0;
  for (const s of shown) {
    const from = Math.floor(s.points.length * 0.15);
    for (const p of s.points.slice(from)) {
      lo = Math.min(lo, p.edgePct - p.edgeSePct);
      hi = Math.max(hi, p.edgePct + p.edgeSePct);
    }
  }
  const pad = (hi - lo || 1) * 0.08;
  const yt = ticks(lo - pad, hi + pad, 5);
  const yLo = Math.min(yt[0]!, lo - pad);
  const yHi = Math.max(yt.at(-1)!, hi + pad);
  const x = (r: number) => margin.left + (r / xMax) * pw;
  const y = (v: number) => margin.top + (1 - (v - yLo) / (yHi - yLo)) * ph;
  const xt = ticks(0, xMax, narrow ? 3 : 6);

  const hoverRounds = hover === null ? null : Math.max(0, Math.min(xMax, ((hover - margin.left) / pw) * xMax));
  const hoverPts = hoverRounds === null ? [] : shown.map((s) => ({ s, p: nearest(s.points, hoverRounds) })).filter((h) => h.p);
  const snapRounds = hoverPts[0]?.p?.rounds ?? null;

  // End labels, nudged apart only when they would overlap; leader lines keep them attached.
  const ends = shown
    .map((s) => ({ s, p: s.points.at(-1)!, ty: y(s.points.at(-1)!.edgePct) }))
    .sort((a, b) => a.ty - b.ty);
  for (let i = 1; i < ends.length; i++) if (ends[i]!.ty - ends[i - 1]!.ty < 15) ends[i]!.ty = ends[i - 1]!.ty + 15;

  if (shown.length === 0) return <p className={css.quiet}>The chart fills in as rounds are played.</p>;

  return (
    <div className={css.chart}>
      <div className={css.chartHead}>
        {shown.length > 1 && (
          <ul className={css.legend} aria-label="Legend">
            {shown.map((s) => (
              <li key={s.id}>
                <span className={css.lineKey} style={{ background: s.color }} aria-hidden />
                {s.label}
              </li>
            ))}
            <li>
              <span className={css.refKey} aria-hidden />
              Break-even (0%)
            </li>
          </ul>
        )}
        <button type="button" className={css.linkButton} onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Show chart' : 'Table view'}
        </button>
      </div>

      {table ? (
        <ChartTable series={shown} />
      ) : (
        <div ref={box} className={css.chartBox}>
          <svg
            width={width}
            height={H}
            role="img"
            aria-label="Edge per cent against rounds played, by strategy"
            onPointerMove={(e) => setHover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={margin.left} y={margin.top} width={pw} height={ph} />
              </clipPath>
            </defs>
            {yt.map((v) => (
              <g key={v}>
                <line className={css.grid} x1={margin.left} x2={margin.left + pw} y1={y(v)} y2={y(v)} />
                <text className={css.tick} x={margin.left - 8} y={y(v)} dy="0.32em" textAnchor="end">
                  {v === 0 ? '0%' : `${formatSigned(v, niceStep(yHi - yLo, 5) < 0.1 ? 2 : 1)}%`}
                </text>
              </g>
            ))}
            {xt.map((v) => (
              <text key={v} className={css.tick} x={x(v)} y={H - 10} textAnchor="middle">
                {v === 0 ? '0' : formatCompact(v)}
              </text>
            ))}
            <g clipPath={`url(#${clipId})`}>
              {shown.map((s) => (
                <path
                  key={`${s.id}-band`}
                  fill={s.color}
                  fillOpacity={0.1}
                  d={
                    s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds)},${y(p.edgePct + p.edgeSePct)}`).join('') +
                    [...s.points].reverse().map((p) => `L${x(p.rounds)},${y(p.edgePct - p.edgeSePct)}`).join('') +
                    'Z'
                  }
                />
              ))}
              {yLo < 0 && yHi > 0 && (
                <line className={css.refLine} x1={margin.left} x2={margin.left + pw} y1={y(0)} y2={y(0)} />
              )}
              {shown.map((s) => (
                <polyline
                  key={s.id}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={s.points.map((p) => `${x(p.rounds)},${y(p.edgePct)}`).join(' ')}
                />
              ))}
            </g>
            {!narrow &&
              ends.map(({ s, p, ty }) => (
                <g key={`${s.id}-end`}>
                  <circle cx={x(p.rounds)} cy={y(p.edgePct)} r={4} fill={s.color} stroke="var(--bg)" strokeWidth={2} />
                  <line className={css.leader} x1={x(p.rounds) + 6} x2={margin.left + pw + 10} y1={y(p.edgePct)} y2={ty} />
                  <text className={css.endLabel} x={margin.left + pw + 14} y={ty} dy="0.32em">
                    {formatSigned(p.edgePct, 2)}% <tspan className={css.endName}>{s.label}</tspan>
                  </text>
                </g>
              ))}
            {snapRounds !== null && (
              <g pointerEvents="none">
                <line className={css.crosshair} x1={x(snapRounds)} x2={x(snapRounds)} y1={margin.top} y2={margin.top + ph} />
                {hoverPts.map(({ s, p }) =>
                  p!.edgePct >= yLo && p!.edgePct <= yHi ? (
                    <circle key={s.id} cx={x(p!.rounds)} cy={y(p!.edgePct)} r={4} fill={s.color} stroke="var(--bg)" strokeWidth={2} />
                  ) : null,
                )}
              </g>
            )}
          </svg>
          {snapRounds !== null && (
            <div
              className={css.tooltip}
              style={x(snapRounds) > width / 2 ? { right: width - x(snapRounds) + 12, top: margin.top } : { left: x(snapRounds) + 12, top: margin.top }}
              aria-hidden
            >
              <div className={css.tipHead}>{formatInt(snapRounds)} rounds</div>
              {hoverPts.map(({ s, p }) => (
                <div key={s.id} className={css.tipRow}>
                  <span className={css.lineKey} style={{ background: s.color }} />
                  <strong>
                    {formatSigned(p!.edgePct, 3)}% <span className={css.tipSe}>± {p!.edgeSePct.toFixed(3)}</span>
                  </strong>
                  <span className={css.tipName}>{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <p className={css.caption}>
        Edge against rounds played; the wash is ±1 standard error. Below the dashed line the house is winning. The first few
        points are noisy and may run off the scale.
      </p>
    </div>
  );
}

function ChartTable({ series }: { series: Series[] }) {
  // Up to ~12 evenly spaced checkpoints per strategy, always including the last.
  return (
    <div className={css.tableScroll}>
      <table className={css.table}>
        <thead>
          <tr>
            <th>Strategy</th>
            <th className={css.num}>Rounds</th>
            <th className={css.num}>Edge %</th>
            <th className={css.num}>± 1 SE</th>
            <th className={css.num}>EV / 100</th>
          </tr>
        </thead>
        <tbody>
          {series.flatMap((s) => {
            const step = Math.max(1, Math.ceil(s.points.length / 12));
            const pts = s.points.filter((_, i) => i % step === 0 || i === s.points.length - 1);
            return pts.map((p, i) => (
              <tr key={`${s.id}-${p.rounds}`}>
                <td>{i === 0 ? s.label : ''}</td>
                <td className={css.num}>{formatInt(p.rounds)}</td>
                <td className={css.num}>{formatSigned(p.edgePct, 3)}</td>
                <td className={css.num}>{p.edgeSePct.toFixed(3)}</td>
                <td className={css.num}>{formatSigned(p.evPer100, 2)}</td>
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A tiny edge trace for the strategy mini cards; no axes, a dashed 0% line when it is in range. */
export function Spark({ points, color }: { points: HistoryPoint[]; color: string }) {
  const w = 120;
  const h = 28;
  if (points.length < 2) return <svg className={css.spark} width={w} height={h} aria-hidden />;
  const from = Math.floor(points.length * 0.15);
  const vals = points.slice(from).map((p) => p.edgePct);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals);
  const xMax = points.at(-1)!.rounds || 1;
  const y = (v: number) => 2 + (1 - (v - lo) / (hi - lo || 1)) * (h - 4);
  const pts = points.map((p) => `${(p.rounds / xMax) * w},${Math.max(0, Math.min(h, y(p.edgePct)))}`).join(' ');
  return (
    <svg className={css.spark} width={w} height={h} aria-hidden>
      <line x1={0} x2={w} y1={y(0)} y2={y(0)} className={css.sparkZero} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
