'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { formatCompact, formatInt } from '../../../lib/sim';
import s from './charts.module.css';

/* ── Shared ──────────────────────────────────────────────── */

function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Clean tick values for a linear domain. */
function ticks(min: number, max: number, count: number): number[] {
  const span = max - min || 1;
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function tickLabel(v: number, step: number): string {
  const digits = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)));
  const t = Math.abs(v).toFixed(digits);
  if (Number(t) === 0) return '0';
  return `${v < 0 ? '−' : ''}${t}`;
}

/* ── Progress ring ───────────────────────────────────────── */

export function ProgressRing({
  fraction,
  size,
  stroke,
  color,
  label,
  children,
}: {
  fraction: number;
  size: number;
  stroke: number;
  color: string;
  label: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className={s.ring} style={{ width: size, height: size }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--panel-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * f} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={s.ringArc}
        />
      </svg>
      {children && <div className={s.ringCenter}>{children}</div>}
    </div>
  );
}

/* ── Line chart (convergence) ────────────────────────────── */

export interface LinePoint {
  x: number;
  y: number;
  se?: number;
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  points: LinePoint[];
  /** Draw a ±1 SE band behind the line. */
  band?: boolean;
  /** Still running: end marker pulses. */
  live?: boolean;
}

export function LineChart({
  series,
  xMax,
  yLabel,
  format,
  zeroLabel,
  height = 260,
}: {
  series: LineSeries[];
  xMax: number;
  yLabel: string;
  format: (v: number) => string;
  /** Name of the dashed reference line at y = 0. */
  zeroLabel: string;
  height?: number;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>(720);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const clipId = `o2clip${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const narrow = width < 520;
  const m = { top: 14, right: narrow ? 16 : 132, bottom: 34, left: 52 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const drawn = series.filter((d) => d.points.length > 0);

  const domain = useMemo(() => {
    // Early points swing wildly; size the y-axis from the settled part of each line so the end state is readable.
    let lo = 0;
    let hi = 0;
    for (const d of drawn) {
      const last = d.points.at(-1)!;
      const settled = d.points.filter((p) => p.x >= last.x * 0.15);
      for (const p of settled.length ? settled : [last]) {
        const e = d.band ? (p.se ?? 0) : 0;
        lo = Math.min(lo, p.y - e);
        hi = Math.max(hi, p.y + e);
      }
    }
    const pad = (hi - lo || 1) * 0.12;
    return [lo - pad, hi + pad] as const;
  }, [drawn]);

  const xs = (x: number) => (x / Math.max(1, xMax)) * w;
  const ys = (y: number) => h - ((y - domain[0]) / (domain[1] - domain[0])) * h;
  const yTicks = ticks(domain[0], domain[1], 5);
  const yStep = yTicks.length > 1 ? yTicks[1]! - yTicks[0]! : 1;
  const xTicks = ticks(0, xMax, narrow ? 3 : 5);
  const clamp = (y: number) => Math.min(h + 4, Math.max(-4, ys(y)));

  const path = (pts: LinePoint[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${xs(p.x).toFixed(1)},${clamp(p.y).toFixed(1)}`).join('');
  const band = (pts: LinePoint[]) => {
    const top = pts.map((p) => `${xs(p.x).toFixed(1)},${clamp(p.y + (p.se ?? 0)).toFixed(1)}`);
    const bottom = pts.map((p) => `${xs(p.x).toFixed(1)},${clamp(p.y - (p.se ?? 0)).toFixed(1)}`).reverse();
    return `M${top.join('L')}L${bottom.join('L')}Z`;
  };

  // End labels only when they sit well apart; otherwise the legend and tooltip carry identity.
  const ends = drawn.map((d) => ({ d, last: d.points.at(-1)!, y: clamp(d.points.at(-1)!.y) })).sort((a, b) => a.y - b.y);
  const endLabels = !narrow && ends.every((e, i) => i === 0 || e.y - ends[i - 1]!.y >= 30);

  const nearest = (d: LineSeries, x: number) => {
    let best: LinePoint | undefined;
    for (const p of d.points) {
      if (p.x > x * 1.0001 + 1) break;
      best = p;
    }
    return best;
  };

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * xMax;
    setHover(Math.max(0, Math.min(xMax, x)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = xMax / 20;
    if (e.key === 'ArrowRight') setHover((v) => Math.min(xMax, (v ?? 0) + step));
    else if (e.key === 'ArrowLeft') setHover((v) => Math.max(0, (v ?? xMax) - step));
    else if (e.key === 'Escape') setHover(null);
    else return;
    e.preventDefault();
  };

  const readout = hover === null ? [] : drawn.map((d) => ({ d, p: nearest(d, hover) })).filter((r) => r.p);
  const hx = hover === null ? 0 : xs(hover);

  const checkpoints = [0.1, 0.25, 0.5, 0.75, 1].map((f) => f * xMax);

  return (
    <div className={s.chart}>
      <div className={s.chartHead}>
        {drawn.length >= 2 && (
          <ul className={s.legend} aria-label="Legend">
            {drawn.map((d) => (
              <li key={d.id}>
                <svg width="16" height="8" aria-hidden>
                  <line x1="1" y1="4" x2="15" y2="4" stroke={d.color} strokeWidth="2" strokeLinecap="round" />
                </svg>
                {d.label}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className={s.linkBtn} onClick={() => setTable((t) => !t)}>
          {table ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {table ? (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Rounds</th>
                {drawn.map((d) => (
                  <th key={d.id}>{d.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {checkpoints.map((x) => (
                <tr key={x}>
                  <td>{formatInt(x)}</td>
                  {drawn.map((d) => {
                    const p = nearest(d, x);
                    return <td key={d.id}>{p ? `${format(p.y)}${p.se !== undefined ? ` ± ${Math.abs(p.se).toFixed(3)}` : ''}` : '—'}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={wrap} className={s.plot} tabIndex={0} onKeyDown={onKey} onBlur={() => setHover(null)} aria-label={`${yLabel} by rounds played. Use the arrow keys to read values.`}>
          <svg width={width} height={height} role="img" aria-hidden>
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={-4} width={w + 6} height={h + 8} />
              </clipPath>
            </defs>
            <g transform={`translate(${m.left},${m.top})`}>
              {yTicks.map((t) => (
                <g key={t}>
                  <line x1={0} x2={w} y1={ys(t)} y2={ys(t)} className={s.grid} />
                  <text x={-8} y={ys(t)} dy="0.32em" textAnchor="end" className={s.tick}>
                    {tickLabel(t, yStep)}
                  </text>
                </g>
              ))}
              {xTicks.map((t) => (
                <text key={t} x={xs(t)} y={h + 20} textAnchor={t === 0 ? 'start' : 'middle'} className={s.tick}>
                  {formatCompact(t)}
                </text>
              ))}
              <line x1={0} x2={w} y1={h} y2={h} className={s.axis} />
              <g clipPath={`url(#${clipId})`}>
                {drawn.map((d) => d.band && d.points.length > 1 && <path key={`b-${d.id}`} d={band(d.points)} fill={d.color} opacity={0.1} />)}
                <line x1={0} x2={w} y1={ys(0)} y2={ys(0)} className={s.ref} />
                {drawn.map((d) => (
                  <path key={d.id} d={path(d.points)} fill="none" stroke={d.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
              </g>
              <text x={w - 4} y={ys(0) - 6} textAnchor="end" className={s.refLabel}>
                {zeroLabel}
              </text>
              {ends.map(({ d, last, y }) => (
                <circle key={`e-${d.id}`} cx={xs(last.x)} cy={y} r={4} fill={d.color} stroke="var(--panel)" strokeWidth={2} className={d.live ? s.pulse : undefined} />
              ))}
              {endLabels &&
                ends.map(({ d, last, y }) => (
                  <g key={`l-${d.id}`} transform={`translate(${xs(last.x) + 10},${y})`}>
                    <text className={s.endName} dy="-0.25em">
                      {d.label.length > 18 ? `${d.label.slice(0, 17)}…` : d.label}
                    </text>
                    <text className={s.endValue} dy="1.05em">
                      {format(last.y)}
                    </text>
                  </g>
                ))}
              {hover !== null && <line x1={hx} x2={hx} y1={0} y2={h} className={s.crosshair} />}
              {hover !== null && readout.map(({ d, p }) => <circle key={`h-${d.id}`} cx={xs(p!.x)} cy={clamp(p!.y)} r={4} fill={d.color} stroke="var(--panel)" strokeWidth={2} />)}
              <rect x={0} y={0} width={w} height={h} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
            </g>
          </svg>
          {hover !== null && readout.length > 0 && (
            <div className={s.tooltip} style={{ left: Math.min(m.left + hx + 12, width - 190), top: m.top + 4 }}>
              <div className={s.tipHead}>{formatInt(readout[0]!.p!.x)} rounds</div>
              {readout.map(({ d, p }) => (
                <div key={d.id} className={s.tipRow}>
                  <svg width="12" height="8" aria-hidden>
                    <line x1="1" y1="4" x2="11" y2="4" stroke={d.color} strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <strong>{format(p!.y)}</strong>
                  {p!.se !== undefined && <span className={s.tipSe}>± {Math.abs(p!.se).toFixed(3)}</span>}
                  <span className={s.tipName}>{d.label}</span>
                </div>
              ))}
            </div>
          )}
          <div className={s.xTitle}>Rounds played · y: {yLabel}</div>
        </div>
      )}
    </div>
  );
}

/* ── Horizontal bars with ±1 SE whiskers ─────────────────── */

export interface BarDatum {
  id: string;
  label: string;
  color: string;
  value: number;
  se: number;
  note?: string;
}

export function BarsWithError({ data, format, zeroLabel, seLabel }: { data: BarDatum[]; format: (v: number) => string; zeroLabel: string; seLabel: string }) {
  const [wrap, width] = useWidth<HTMLDivElement>(720);
  const [hover, setHover] = useState<string | null>(null);
  const narrow = width < 520;
  const labelW = narrow ? 0 : 170;
  const valueW = 92;
  const row = narrow ? 54 : 40;
  const top = 22;
  const height = top + data.length * row + 8;
  const w = Math.max(80, width - labelW - valueW - 8);
  let lo = 0;
  let hi = 0;
  for (const d of data) {
    lo = Math.min(lo, d.value - d.se);
    hi = Math.max(hi, d.value + d.se);
  }
  const pad = (hi - lo || 1) * 0.06;
  lo -= lo < 0 ? pad : 0;
  hi += hi > 0 ? pad : 0;
  const xs = (v: number) => labelW + ((v - lo) / (hi - lo || 1)) * w;
  const x0 = xs(0);
  const bar = 20;

  const barPath = (v: number, y: number) => {
    const a = x0;
    const b = xs(v);
    const r = Math.min(4, Math.abs(b - a));
    if (Math.abs(b - a) < 0.5) return '';
    if (b > a) return `M${a},${y}H${b - r}Q${b},${y} ${b},${y + r}V${y + bar - r}Q${b},${y + bar} ${b - r},${y + bar}H${a}Z`;
    return `M${a},${y}H${b + r}Q${b},${y} ${b},${y + r}V${y + bar - r}Q${b},${y + bar} ${b + r},${y + bar}H${a}Z`;
  };

  const hovered = data.find((d) => d.id === hover);

  return (
    <div ref={wrap} className={s.plot}>
      <svg width={width} height={height} role="img" aria-label={`Bar chart: ${data.map((d) => `${d.label} ${format(d.value)}`).join('; ')}`}>
        <line x1={x0} x2={x0} y1={10} y2={height - 4} className={s.ref} />
        <text x={x0} y={12} textAnchor={x0 > width - 120 ? 'end' : 'middle'} className={s.refLabel}>
          {zeroLabel}
        </text>
        {data.map((d, i) => {
          const y = top + i * row + (narrow ? 22 : (row - bar) / 2);
          const vEnd = xs(d.value);
          const right = d.value >= 0;
          return (
            <g
              key={d.id}
              tabIndex={0}
              className={`${s.barRow} ${hover === d.id ? s.barRowOn : ''}`}
              onPointerEnter={() => setHover(d.id)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(d.id)}
              onBlur={() => setHover(null)}
            >
              <rect x={0} y={top + i * row} width={width} height={row} fill="transparent" />
              {narrow ? (
                <g transform={`translate(0,${top + i * row + 12})`}>
                  <rect x={0} y={-8} width={10} height={10} rx={2} fill={d.color} />
                  <text x={16} y={0} className={s.barLabel}>
                    {d.label}
                  </text>
                </g>
              ) : (
                <g transform={`translate(0,${y + bar / 2})`}>
                  <rect x={0} y={-5} width={10} height={10} rx={2} fill={d.color} />
                  <text x={16} dy="0.32em" className={s.barLabel}>
                    {d.label.length > 20 ? `${d.label.slice(0, 19)}…` : d.label}
                  </text>
                </g>
              )}
              <path d={barPath(d.value, y)} fill={d.color} />
              <line x1={xs(d.value - d.se)} x2={xs(d.value + d.se)} y1={y + bar / 2} y2={y + bar / 2} className={s.whisker} />
              <line x1={xs(d.value - d.se)} x2={xs(d.value - d.se)} y1={y + 5} y2={y + bar - 5} className={s.whisker} />
              <line x1={xs(d.value + d.se)} x2={xs(d.value + d.se)} y1={y + 5} y2={y + bar - 5} className={s.whisker} />
              <text
                x={right ? Math.max(vEnd, xs(d.value + d.se)) + 8 : Math.min(vEnd, xs(d.value - d.se)) - 8}
                y={y + bar / 2}
                dy="0.32em"
                textAnchor={right ? 'start' : 'end'}
                className={s.barValue}
              >
                {format(d.value)}
              </text>
            </g>
          );
        })}
      </svg>
      {hovered && (
        <div className={s.tooltip} style={{ left: Math.min(Math.max(8, xs(hovered.value) - 60), width - 200), top: top + data.indexOf(hovered) * row + row }}>
          <div className={s.tipRow}>
            <strong>{format(hovered.value)}</strong>
            <span className={s.tipSe}>
              ± {Math.abs(hovered.se).toFixed(3)} {seLabel}
            </span>
          </div>
          <div className={s.tipName}>{hovered.label}</div>
          {hovered.note && <div className={s.tipName}>{hovered.note}</div>}
        </div>
      )}
    </div>
  );
}
