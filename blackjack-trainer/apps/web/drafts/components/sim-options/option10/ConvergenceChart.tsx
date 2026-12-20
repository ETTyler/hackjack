'use client';

import { useEffect, useRef, useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, formatSigned, type HistoryPoint, type StrategyName } from '../../../lib/sim';
import s from './ab.module.css';

export interface Series {
  strategy: StrategyName;
  points: HistoryPoint[];
  live: boolean;
}

interface Props {
  title: string;
  series: Series[];
  xMax: number;
  /** Shared with the other side so A and B read on the same scale. */
  yDomain: [number, number];
}

const H = 210;
const M = { top: 12, right: 64, bottom: 26, left: 48 };

export function niceTicks(lo: number, hi: number, count = 5): number[] {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => st >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-12 ? 0 : v);
  return out;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(480);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const nearest = (pts: HistoryPoint[], rounds: number) => {
  let best: HistoryPoint | undefined;
  for (const p of pts) if (!best || Math.abs(p.rounds - rounds) < Math.abs(best.rounds - rounds)) best = p;
  return best;
};

/** Live edge % against rounds played, one 2px line per strategy, with a dashed break-even line at 0%. */
export function ConvergenceChart({ title, series, xMax, yDomain }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const [lo, hi] = yDomain;
  const x = (r: number) => M.left + (xMax > 0 ? (r / xMax) * iw : 0);
  const y = (v: number) => M.top + ih - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo || 1)) * ih;
  const yTicks = niceTicks(lo, hi, 4);
  const xTicks = niceTicks(0, xMax, Math.max(2, Math.floor(iw / 90))).filter((t) => t <= xMax);
  const shown = series.filter((ser) => ser.points.length > 0);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const r = ((e.clientX - rect.left) / rect.width) * xMax;
    setHover(Math.max(0, Math.min(xMax, r)));
  };

  const hoverRows =
    hover === null
      ? []
      : shown
          .map((ser) => ({ ser, p: nearest(ser.points, hover) }))
          .filter((r): r is { ser: Series; p: HistoryPoint } => !!r.p && r.p.rounds <= hover * 1.15 + xMax * 0.02);
  const snapRounds = hoverRows.length ? hoverRows[0]!.p.rounds : hover;

  // End labels: one per series, pushed apart only if they would overlap (otherwise legend carries identity).
  const ends = shown.map((ser) => {
    const p = ser.points.at(-1)!;
    return { ser, p, ly: y(p.edgePct) };
  });
  ends.sort((a, b) => a.ly - b.ly);
  const collide = ends.some((e, i) => i > 0 && e.ly - ends[i - 1]!.ly < 13);

  return (
    <figure className={s.chart} aria-label={title}>
      <figcaption className={s.chartHead}>
        <span className={s.chartTitle}>{title}</span>
        <button type="button" className={s.linkish} onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Show chart' : 'Show table'}
        </button>
      </figcaption>
      {shown.length > 1 && (
        <ul className={s.legend} aria-label="Legend">
          {shown.map((ser) => (
            <li key={ser.strategy}>
              <span className={s.lineKey} style={{ background: STRATEGY_COLOR[ser.strategy] }} />
              {STRATEGY_INFO[ser.strategy].name}
            </li>
          ))}
        </ul>
      )}
      {table ? (
        <HistoryTable series={shown} />
      ) : (
        <div ref={wrapRef} className={s.chartWrap}>
          {shown.length === 0 ? (
            <div className={s.chartEmpty} style={{ height: H }}>
              Edge % will draw here as rounds are played.
            </div>
          ) : (
            <svg width={width} height={H} role="img" aria-label={`${title}: edge percent by rounds played`}>
              {yTicks.map((t) => (
                <g key={t}>
                  <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} className={s.grid} />
                  <text x={M.left - 6} y={y(t)} className={s.tickY} dominantBaseline="middle">
                    {formatSigned(t, Math.abs(hi - lo) < 1 ? 2 : 1)}
                  </text>
                </g>
              ))}
              {xTicks.map((t) => (
                <text key={t} x={x(t)} y={H - 8} className={s.tickX} textAnchor="middle">
                  {formatCompact(t)}
                </text>
              ))}
              <line x1={M.left} x2={M.left + iw} y1={M.top + ih} y2={M.top + ih} className={s.axis} />
              {lo < 0 && hi > 0 && (
                <g>
                  <line x1={M.left} x2={M.left + iw} y1={y(0)} y2={y(0)} className={s.refLine} />
                  <text x={M.left + iw + 4} y={y(0)} className={s.refLabel} dominantBaseline="middle">
                    0% even
                  </text>
                </g>
              )}
              {shown.map((ser) => (
                <path
                  key={ser.strategy}
                  d={ser.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(p.edgePct).toFixed(1)}`).join('')}
                  fill="none"
                  stroke={STRATEGY_COLOR[ser.strategy]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {ends.map(({ ser, p, ly }) => (
                <g key={ser.strategy}>
                  <circle cx={x(p.rounds)} cy={ly} r={4} fill={STRATEGY_COLOR[ser.strategy]} stroke="var(--panel)" strokeWidth={2} />
                  {!collide && (
                    <text x={x(p.rounds) + 8} y={ly} className={s.endLabel} dominantBaseline="middle">
                      {formatSigned(p.edgePct, 2)}%
                    </text>
                  )}
                </g>
              ))}
              {hover !== null && snapRounds !== null && (
                <line x1={x(snapRounds)} x2={x(snapRounds)} y1={M.top} y2={M.top + ih} className={s.crosshair} />
              )}
              <rect
                x={M.left}
                y={M.top}
                width={iw}
                height={ih}
                fill="transparent"
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
                tabIndex={0}
                aria-label="Hover or focus for values"
                onFocus={() => setHover(xMax)}
                onBlur={() => setHover(null)}
              />
            </svg>
          )}
          {hover !== null && hoverRows.length > 0 && (
            <div
              className={s.tooltip}
              style={{ left: Math.min(width - 190, Math.max(0, x(snapRounds ?? 0) + 12)), top: M.top }}
              role="status"
            >
              <div className={s.ttHead}>{formatInt(snapRounds ?? 0)} rounds</div>
              {hoverRows.map(({ ser, p }) => (
                <div key={ser.strategy} className={s.ttRow}>
                  <span className={s.ttKey} style={{ background: STRATEGY_COLOR[ser.strategy] }} />
                  <strong>
                    {formatSigned(p.edgePct, 3)}% <span className={s.ttSe}>± {p.edgeSePct.toFixed(3)}</span>
                  </strong>
                  <span className={s.ttName}>{STRATEGY_INFO[ser.strategy].name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

function HistoryTable({ series }: { series: Series[] }) {
  if (!series.length) return <p className={s.muted}>No data yet.</p>;
  return (
    <div className={s.tableScroll}>
      <table className={s.table}>
        <thead>
          <tr>
            <th>Strategy</th>
            <th>Rounds</th>
            <th>Edge %</th>
            <th>± SE</th>
            <th>EV / 100</th>
          </tr>
        </thead>
        <tbody>
          {series.flatMap((ser) => {
            const pts = ser.points;
            const step = Math.max(1, Math.ceil(pts.length / 6));
            const pick = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
            return pick.map((p) => (
              <tr key={`${ser.strategy}-${p.rounds}`}>
                <td>{STRATEGY_INFO[ser.strategy].name}</td>
                <td>{formatInt(p.rounds)}</td>
                <td>{formatSigned(p.edgePct, 3)}</td>
                <td>{p.edgeSePct.toFixed(3)}</td>
                <td>{formatSigned(p.evPer100, 2)}</td>
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}
