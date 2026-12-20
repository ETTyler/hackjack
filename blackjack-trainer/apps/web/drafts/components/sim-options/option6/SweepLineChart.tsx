'use client';

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatInt, formatSigned } from '../../../lib/sim';
import { niceTicks, stepDigits, useWidth } from './chartKit';
import css from './charts.module.css';

export interface ChartPoint {
  y: number;
  se: number;
  /** A running cell: drawn hollow and kept off the line until it finishes. */
  live: boolean;
  rounds: number;
}

export interface ChartSeries {
  id: string;
  name: string;
  color: string;
  values: (ChartPoint | null)[];
}

interface Props {
  labels: string[];
  series: ChartSeries[];
  xTitle: string;
  yTitle: string;
  /** Name of the dashed zero line. */
  zeroLabel: string;
  height?: number;
  /** Show a legend above the plot (for two or more series). */
  legend?: boolean;
  emptyText?: string | undefined;
  ariaLabel: string;
}

const M = { top: 14, bottom: 46, left: 58 };

/**
 * Edge (or edge gap) against the swept variable: one 2px line per series through finished points, ±1 SE error
 * bars, a hollow marker for the cell still running, a dashed reference line at zero, and a crosshair tooltip.
 */
export function SweepLineChart({ labels, series, xTitle, yTitle, zeroLabel, height = 320, legend = true, emptyText, ariaLabel }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;

  const geo = useMemo(() => {
    let lo = 0;
    let hi = 0;
    let any = false;
    for (const s of series)
      for (const p of s.values)
        if (p) {
          any = true;
          lo = Math.min(lo, p.y - p.se);
          hi = Math.max(hi, p.y + p.se);
        }
    if (!any) {
      lo = -1;
      hi = 1;
    }
    const pad = (hi - lo) * 0.06 || 0.1;
    const t = niceTicks(lo - pad, hi + pad, height < 240 ? 4 : 5);
    // Direct end labels: last finished point of each series, shown only when they sit well apart.
    const ends = series
      .map((s) => {
        for (let i = s.values.length - 1; i >= 0; i--) {
          const p = s.values[i];
          if (p && !p.live) return { id: s.id, name: s.name, color: s.color, y: p.y };
        }
        return null;
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);
    return { ...t, ends };
  }, [series, height]);

  const plotH = height - M.top - M.bottom;
  const yOf = (v: number) => M.top + ((geo.hi - v) / (geo.hi - geo.lo)) * plotH;
  const endYs = geo.ends.map((e) => yOf(e.y)).sort((a, b) => a - b);
  const labelsFit = series.length > 1 && width > 560 && endYs.every((y, i) => i === 0 || y - endYs[i - 1]! >= 15);
  const right = labelsFit ? Math.min(170, Math.max(...geo.ends.map((e) => e.name.length * 6.6 + 30), 60)) : 18;
  const plotW = Math.max(40, width - M.left - right);
  const band = plotW / Math.max(1, n);
  const xOf = (i: number) => M.left + band * (i + 0.5);
  const dodge = Math.min(7, band / (series.length + 2));
  const dx = (k: number) => (k - (series.length - 1) / 2) * dodge;
  const digits = stepDigits(geo.step);
  const tickText = (v: number) => (v === 0 ? '0%' : `${formatSigned(v, digits)}%`);
  const hasData = series.some((s) => s.values.some(Boolean));
  const maxXLabels = Math.max(2, Math.floor(plotW / 54));
  const xEvery = Math.ceil(n / maxXLabels);

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    const x = e.clientX - box.left;
    setHover(Math.max(0, Math.min(n - 1, Math.floor((x - M.left) / band))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!n) return;
    if (e.key === 'ArrowRight') setHover((h) => (h === null ? 0 : Math.min(n - 1, h + 1)));
    else if (e.key === 'ArrowLeft') setHover((h) => (h === null ? n - 1 : Math.max(0, h - 1)));
    else if (e.key === 'Escape') setHover(null);
    else return;
    e.preventDefault();
  };

  const tipLeft = hover !== null ? xOf(hover) : 0;
  const tipFlip = tipLeft > width * 0.6;

  return (
    <div className={css.chart}>
      {legend && series.length > 1 && (
        <ul className={css.legend} aria-label="Legend">
          {series.map((s) => (
            <li key={s.id}>
              <span className={css.lineKey} style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div
        ref={wrapRef}
        className={css.plotWrap}
        tabIndex={0}
        role="img"
        aria-label={`${ariaLabel}. Use the left and right arrow keys to read values.`}
        onKeyDown={onKey}
        onFocus={() => setHover((h) => h ?? (n ? 0 : null))}
        onBlur={() => setHover(null)}
      >
        <svg width={width} height={height} className={css.svg}>
          {geo.ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + plotW} y1={yOf(t)} y2={yOf(t)} className={css.grid} />
              <text x={M.left - 8} y={yOf(t)} className={css.yTick} dominantBaseline="middle" textAnchor="end">
                {tickText(t)}
              </text>
            </g>
          ))}
          <text className={css.axisTitle} transform={`translate(13 ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle">
            {yTitle}
          </text>
          {labels.map((l, i) =>
            i % xEvery === 0 || i === n - 1 ? (
              <text key={i} x={xOf(i)} y={M.top + plotH + 18} className={css.xTick} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          <text x={M.left + plotW / 2} y={height - 6} className={css.axisTitle} textAnchor="middle">
            {xTitle}
          </text>
          {hover !== null && <line x1={xOf(hover)} x2={xOf(hover)} y1={M.top} y2={M.top + plotH} className={css.crosshair} />}
          <line x1={M.left} x2={M.left + plotW} y1={yOf(0)} y2={yOf(0)} className={css.zero} />
          <text x={M.left + 6} y={yOf(0) - 6} className={css.zeroLabel}>
            {zeroLabel}
          </text>
          {series.map((s, k) => {
            const segs: string[] = [];
            let cur = '';
            s.values.forEach((p, i) => {
              if (p && !p.live) cur += `${cur ? 'L' : 'M'}${xOf(i) + dx(k)},${yOf(p.y)}`;
              else if (cur) {
                segs.push(cur);
                cur = '';
              }
            });
            if (cur) segs.push(cur);
            return (
              <g key={s.id}>
                {segs.map((d, i) => (
                  <path key={i} d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {s.values.map((p, i) => {
                  if (!p) return null;
                  const x = xOf(i) + dx(k);
                  const y1 = yOf(p.y + p.se);
                  const y2 = yOf(p.y - p.se);
                  return (
                    <g key={i} opacity={hover === null || hover === i ? 1 : 0.55}>
                      <line x1={x} x2={x} y1={y1} y2={y2} stroke={s.color} strokeWidth={1.5} />
                      <line x1={x - 3.5} x2={x + 3.5} y1={y1} y2={y1} stroke={s.color} strokeWidth={1.5} />
                      <line x1={x - 3.5} x2={x + 3.5} y1={y2} y2={y2} stroke={s.color} strokeWidth={1.5} />
                      {p.live ? (
                        <circle cx={x} cy={yOf(p.y)} r={4.5} className={css.livePoint} style={{ stroke: s.color }} />
                      ) : (
                        <circle cx={x} cy={yOf(p.y)} r={4.5} fill={s.color} className={css.point} />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {labelsFit &&
            geo.ends.map((e) => (
              <g key={e.id} transform={`translate(${M.left + plotW + 10} ${yOf(e.y)})`}>
                <line x1={0} x2={12} y1={0} y2={0} stroke={e.color} strokeWidth={2} />
                <text x={17} y={0} dominantBaseline="middle" className={css.endLabel}>
                  {e.name}
                </text>
              </g>
            ))}
          {!hasData && (
            <text x={M.left + plotW / 2} y={M.top + plotH / 2 - 14} textAnchor="middle" className={css.empty}>
              {emptyText ?? 'Points appear as cells finish'}
            </text>
          )}
          <rect
            x={M.left}
            y={M.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null && (
          <div
            className={css.tooltip}
            style={{ left: tipLeft, top: M.top, transform: tipFlip ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
            role="status"
          >
            <div className={css.tipHead}>
              {xTitle.split(' (')[0]}: {labels[hover]}
            </div>
            {series.map((s) => {
              const p = s.values[hover];
              return (
                <div key={s.id} className={css.tipRow}>
                  <span className={css.lineKey} style={{ background: s.color }} />
                  <span className={css.tipValue}>{p ? `${formatSigned(p.y, 3)}% ± ${p.se.toFixed(3)}` : '—'}</span>
                  <span className={css.tipName}>
                    {s.name}
                    {p?.live ? ` · live, ${formatInt(p.rounds)} rounds` : p ? '' : ' · not run yet'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
