'use client';

import { useState, type PointerEvent } from 'react';
import { formatCompact, formatInt, formatSigned, type HistoryPoint } from '../../../lib/sim';
import { niceTicks, stepDigits, useWidth } from './chartKit';
import css from './charts.module.css';

const M = { top: 10, right: 12, bottom: 24, left: 52 };

/** The running cell's edge as rounds accumulate, with its ±1 SE band, so the user sees it settle. */
export function ConvergenceChart({ history, color, name, height = 150 }: { history: HistoryPoint[]; color: string; name: string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);
  const pts = history.filter((h) => h.rounds > 0);
  if (pts.length < 2) {
    return (
      <div ref={ref} className={css.convEmpty} style={{ height }}>
        Convergence trace appears after a few progress reports
      </div>
    );
  }
  // Skip the first noisy reports when scaling, so the band is readable.
  const tail = pts.slice(Math.floor(pts.length * 0.15));
  let lo = 0;
  let hi = 0;
  for (const p of tail) {
    lo = Math.min(lo, p.edgePct - p.edgeSePct);
    hi = Math.max(hi, p.edgePct + p.edgeSePct);
  }
  const t = niceTicks(lo, hi, 3);
  const plotW = Math.max(40, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const maxR = pts.at(-1)!.rounds;
  const xOf = (r: number) => M.left + (r / maxR) * plotW;
  const yOf = (v: number) => M.top + ((t.hi - Math.max(t.lo, Math.min(t.hi, v))) / (t.hi - t.lo)) * plotH;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p.rounds)},${yOf(p.edgePct)}`).join('');
  const band =
    pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p.rounds)},${yOf(p.edgePct + p.edgeSePct)}`).join('') +
    pts
      .slice()
      .reverse()
      .map((p) => `L${xOf(p.rounds)},${yOf(p.edgePct - p.edgeSePct)}`)
      .join('') +
    'Z';
  const digits = stepDigits(t.step);
  const h = hover !== null ? pts[hover] : null;

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    const r = ((e.clientX - box.left - M.left) / plotW) * maxR;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p.rounds - r) < Math.abs(pts[best]!.rounds - r)) best = i;
    });
    setHover(best);
  };

  return (
    <div ref={ref} className={css.plotWrap}>
      <svg width={width} height={height} className={css.svg} aria-label={`${name}: edge as rounds accumulate`} role="img">
        {t.ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={M.left + plotW} y1={yOf(v)} y2={yOf(v)} className={css.grid} />
            <text x={M.left - 6} y={yOf(v)} className={css.yTick} dominantBaseline="middle" textAnchor="end">
              {v === 0 ? '0%' : `${formatSigned(v, digits)}%`}
            </text>
          </g>
        ))}
        <path d={band} fill={color} opacity={0.12} />
        <line x1={M.left} x2={M.left + plotW} y1={yOf(0)} y2={yOf(0)} className={css.zero} />
        <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={xOf(pts.at(-1)!.rounds)} cy={yOf(pts.at(-1)!.edgePct)} r={4} fill={color} className={css.point} />
        <text x={M.left} y={height - 6} className={css.xTick}>
          0
        </text>
        <text x={M.left + plotW} y={height - 6} className={css.xTick} textAnchor="end">
          {formatCompact(maxR)} rounds
        </text>
        {h && (
          <>
            <line x1={xOf(h.rounds)} x2={xOf(h.rounds)} y1={M.top} y2={M.top + plotH} className={css.crosshair} />
            <circle cx={xOf(h.rounds)} cy={yOf(h.edgePct)} r={4} fill={color} className={css.point} />
          </>
        )}
        <rect x={M.left} y={M.top} width={plotW} height={plotH} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {h && (
        <div
          className={css.tooltip}
          style={{ left: xOf(h.rounds), top: 0, transform: xOf(h.rounds) > width * 0.6 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
        >
          <div className={css.tipRow}>
            <span className={css.lineKey} style={{ background: color }} />
            <span className={css.tipValue}>
              {formatSigned(h.edgePct, 3)}% ± {h.edgeSePct.toFixed(3)}
            </span>
          </div>
          <div className={css.tipName}>
            after {formatInt(h.rounds)} rounds · {h.seconds.toFixed(1)}s
          </div>
        </div>
      )}
    </div>
  );
}
