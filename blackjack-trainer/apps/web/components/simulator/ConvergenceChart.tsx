'use client';

import { useMemo, useRef, useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatSigned, type HistoryPoint, type StrategyName } from '../../lib/sim';
import styles from './simulator.module.css';

export interface Series {
  strategy: StrategyName;
  points: HistoryPoint[];
}

const W = 760;
const H = 300;
const M = { top: 14, right: 16, bottom: 30, left: 56 };
const IW = W - M.left - M.right;
const IH = H - M.top - M.bottom;

function niceStep(span: number): number {
  const raw = span / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

/** Edge % against rounds played, one line per strategy with a ±1 SE band, break-even dashed at 0. */
export function ConvergenceChart({ series, roundsTotal }: { series: Series[]; roundsTotal: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  // Skip the first few points: with a few thousand rounds the SE is huge and flattens everything after.
  const trimmed = useMemo(
    () =>
      series.map((s) => ({
        ...s,
        points: s.points.filter((p, i) => i === s.points.length - 1 || p.rounds >= Math.min(roundsTotal * 0.02, 20_000)),
      })),
    [series, roundsTotal],
  );

  const { lo, hi, ticks } = useMemo(() => {
    let lo = -0.5;
    let hi = 0.5;
    for (const s of trimmed)
      for (const p of s.points) {
        lo = Math.min(lo, p.edgePct - p.edgeSePct);
        hi = Math.max(hi, p.edgePct + p.edgeSePct);
      }
    const step = niceStep(hi - lo);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const ticks: number[] = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
    return { lo, hi, ticks };
  }, [trimmed]);

  const x = (rounds: number) => M.left + (rounds / roundsTotal) * IW;
  const y = (v: number) => M.top + ((hi - v) / (hi - lo)) * IH;

  const hoverRounds = hoverX === null ? null : Math.max(0, Math.min(roundsTotal, ((hoverX - M.left) / IW) * roundsTotal));
  const hovered =
    hoverRounds === null
      ? []
      : trimmed
          .map((s) => {
            let best: HistoryPoint | undefined;
            for (const p of s.points) if (!best || Math.abs(p.rounds - hoverRounds) < Math.abs(best.rounds - hoverRounds)) best = p;
            return best ? { strategy: s.strategy, p: best } : null;
          })
          .filter((h): h is { strategy: StrategyName; p: HistoryPoint } => h !== null);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svg.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    setHoverX(px >= M.left && px <= W - M.right ? px : null);
  };

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * roundsTotal);
  const empty = trimmed.every((s) => s.points.length === 0);

  return (
    <div className={styles.chartWrap}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={styles.chart} onMouseMove={onMove} onMouseLeave={() => setHoverX(null)} role="img" aria-label="Player edge in percent against rounds played, per strategy">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} className={styles.grid} />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className={styles.axisText}>
              {t === 0 ? '0%' : `${formatSigned(t, Math.abs(t) < 1 ? 2 : 1)}%`}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className={styles.axisText}>
            {formatCompact(t)}
          </text>
        ))}
        {lo < 0 && hi > 0 && <line x1={M.left} x2={W - M.right} y1={y(0)} y2={y(0)} className={styles.zero} />}
        {trimmed.map((s) => {
          const c = STRATEGY_COLOR[s.strategy];
          if (s.points.length === 0) return null;
          if (s.points.length === 1) {
            const p = s.points[0]!;
            return (
              <g key={s.strategy}>
                <line x1={x(p.rounds)} x2={x(p.rounds)} y1={y(p.edgePct + p.edgeSePct)} y2={y(p.edgePct - p.edgeSePct)} stroke={c} strokeWidth={2} />
                <circle cx={x(p.rounds)} cy={y(p.edgePct)} r={4} fill={c} />
              </g>
            );
          }
          const upper = s.points.map((p) => `${x(p.rounds)},${y(p.edgePct + p.edgeSePct)}`);
          const lower = s.points.map((p) => `${x(p.rounds)},${y(p.edgePct - p.edgeSePct)}`).reverse();
          const line = s.points.map((p) => `${x(p.rounds)},${y(p.edgePct)}`).join(' ');
          const last = s.points[s.points.length - 1]!;
          return (
            <g key={s.strategy}>
              <polygon points={[...upper, ...lower].join(' ')} fill={c} opacity={0.14} />
              <polyline points={line} fill="none" stroke={c} strokeWidth={2} />
              <circle cx={x(last.rounds)} cy={y(last.edgePct)} r={3.5} fill={c} />
            </g>
          );
        })}
        {hoverX !== null && hovered.length > 0 && (
          <g>
            <line x1={hoverX} x2={hoverX} y1={M.top} y2={M.top + IH} className={styles.crosshair} />
            {hovered.map((h) => (
              <circle key={h.strategy} cx={x(h.p.rounds)} cy={y(h.p.edgePct)} r={4} fill={STRATEGY_COLOR[h.strategy]} stroke="var(--panel)" strokeWidth={1.5} />
            ))}
          </g>
        )}
        {empty && (
          <text x={M.left + IW / 2} y={M.top + IH / 2} textAnchor="middle" className={styles.axisText}>
            The chart fills in as rounds are played
          </text>
        )}
      </svg>
      {hoverX !== null && hovered.length > 0 && (
        <div className={styles.tooltip} style={{ left: `${(hoverX / W) * 100}%`, transform: hoverX > W * 0.6 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}>
          {hovered.map((h) => (
            <div key={h.strategy} className={styles.tooltipRow}>
              <span className={styles.swatch} style={{ background: STRATEGY_COLOR[h.strategy] }} />
              <span>{STRATEGY_INFO[h.strategy].name}</span>
              <span className={styles.num}>
                {formatSigned(h.p.edgePct)}% ± {h.p.edgeSePct.toFixed(3)}
              </span>
              <span className={styles.faint}>@ {formatCompact(h.p.rounds)}</span>
            </div>
          ))}
        </div>
      )}
      <div className={styles.legend}>
        {series.map((s) => (
          <span key={s.strategy}>
            <span className={styles.swatch} style={{ background: STRATEGY_COLOR[s.strategy] }} />
            {STRATEGY_INFO[s.strategy].name}
          </span>
        ))}
        <span className={styles.faint}>Shaded: ±1 SE · dashed: break-even</span>
      </div>
    </div>
  );
}
