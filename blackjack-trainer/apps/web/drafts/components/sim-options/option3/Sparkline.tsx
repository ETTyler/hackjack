'use client';

import type { HistoryPoint } from '../../../lib/sim';
import { edgeDomain } from './chartUtils';
import styles from './mission.module.css';

/** A tiny edge-convergence line for one strategy: edge % against rounds played, with break-even dashed. */
export function Sparkline({ points, color, roundsTotal, label }: { points: HistoryPoint[]; color: string; roundsTotal: number; label: string }) {
  const w = 120;
  const h = 24;
  const pad = 3;
  if (points.length < 2) {
    return <svg className={styles.spark} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" />;
  }
  const [lo, hi] = edgeDomain([points], false);
  const x = (r: number) => pad + (r / Math.max(1, roundsTotal)) * (w - 2 * pad);
  const y = (v: number) => pad + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (h - 2 * pad);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(p.edgePct).toFixed(1)}`).join('');
  const last = points.at(-1)!;
  return (
    <svg
      className={styles.spark}
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`${label}: edge converging to ${last.edgePct.toFixed(3)}% after ${last.rounds} rounds`}
    >
      <line x1={pad} x2={w - pad} y1={y(0)} y2={y(0)} className={styles.sparkZero} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.rounds)} cy={y(last.edgePct)} r={2.5} fill={color} />
    </svg>
  );
}
