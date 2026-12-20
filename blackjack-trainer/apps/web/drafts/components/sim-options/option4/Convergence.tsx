'use client';

import { useEffect, useRef, useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, formatSigned, type StepState, type StrategyName } from '../../../lib/sim';
import { formatTick, niceDomain, ticks } from './model';
import styles from './race.module.css';

interface Series {
  strategy: StrategyName;
  points: { rounds: number; edge: number; se: number }[];
  live: boolean;
}

const H = 240;
const M = { top: 14, right: 104, bottom: 30, left: 52 };

/** Edge estimate against rounds played for every strategy, with a ±1 SE band: shows the numbers settling. */
export function Convergence({ steps }: { steps: StepState[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series: Series[] = steps
    .filter((s) => s.kind === 'strategy')
    .map((s) => ({
      strategy: s.strategy,
      live: s.status === 'running',
      points: (s.result?.history ?? s.progress?.history ?? []).map((h) => ({ rounds: h.rounds, edge: h.edgePct, se: h.edgeSePct })),
    }))
    .filter((s) => s.points.length > 0);

  const xMax = Math.max(1, ...steps.filter((s) => s.kind === 'strategy').map((s) => s.rounds));
  // The first few reports are very noisy; fit the y axis to the later part of each line so it stays readable.
  const settled = series.flatMap((s) => {
    const last = s.points.at(-1)!;
    return s.points.filter((p) => p.rounds >= last.rounds * 0.2);
  });
  const domain = niceDomain(Math.min(0, ...settled.map((p) => p.edge - p.se)), Math.max(0, ...settled.map((p) => p.edge + p.se)), 0.5);
  const w = width;
  const iw = w - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (r: number) => M.left + (r / xMax) * iw;
  const y = (v: number) => M.top + (1 - (v - domain.min) / (domain.max - domain.min)) * ih;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * xMax);

  // End labels: skip any that would collide with one already placed.
  const placed: number[] = [];
  const endLabels = series
    .map((s) => ({ s, last: s.points.at(-1)! }))
    .sort((a, b) => b.last.edge - a.last.edge)
    .filter(({ last }) => {
      const yy = y(Math.max(domain.min, Math.min(domain.max, last.edge)));
      if (placed.some((p) => Math.abs(p - yy) < 14)) return false;
      placed.push(yy);
      return true;
    });

  const hoverRounds = hoverX == null ? null : Math.max(0, Math.min(xMax, ((hoverX - M.left) / iw) * xMax));
  const nearest = (s: Series, r: number) => {
    let best = s.points[0]!;
    for (const p of s.points) if (Math.abs(p.rounds - r) < Math.abs(best.rounds - r)) best = p;
    return best;
  };
  const hoverRows =
    hoverRounds == null ? [] : series.filter((s) => s.points[0]!.rounds <= hoverRounds * 1.05 + 1).map((s) => ({ s, p: nearest(s, hoverRounds) }));

  return (
    <section className={styles.panel} aria-labelledby="o4-conv-h">
      <div className={styles.panelHead}>
        <h2 id="o4-conv-h">Convergence: edge as rounds pile up</h2>
        <button type="button" className={styles.quick} onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {series.length > 1 && (
        <div className={styles.legend}>
          {series.map((s) => (
            <span key={s.strategy} className={styles.legendItem}>
              <span className={styles.lineKey} style={{ background: STRATEGY_COLOR[s.strategy] }} />
              {STRATEGY_INFO[s.strategy].name}
            </span>
          ))}
          <span className={styles.legendItem}>
            <span className={styles.bandKey} /> ±1 SE
          </span>
        </div>
      )}
      <div ref={box} className={styles.chartBox}>
        {series.length === 0 ? (
          <div className={styles.empty} style={{ height: H }}>
            Lines appear here as soon as the first strategy reports.
          </div>
        ) : showTable ? (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th>Rounds</th>
                  <th>Edge %</th>
                  <th>± 1 SE</th>
                </tr>
              </thead>
              <tbody>
                {series.flatMap((s) => {
                  const step = Math.max(1, Math.floor(s.points.length / 8));
                  const pts = s.points.filter((_, i) => i % step === 0 || i === s.points.length - 1);
                  return pts.map((p) => (
                    <tr key={s.strategy + p.rounds}>
                      <td>{STRATEGY_INFO[s.strategy].name}</td>
                      <td>{formatInt(p.rounds)}</td>
                      <td>{formatSigned(p.edge, 3)}</td>
                      <td>{p.se.toFixed(3)}</td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <svg
            width={w}
            height={H}
            className={styles.svg}
            onPointerMove={(e) => setHoverX(e.clientX - e.currentTarget.getBoundingClientRect().left)}
            onPointerLeave={() => setHoverX(null)}
            role="img"
            aria-label="Edge estimate against rounds played, per strategy"
          >
            <defs>
              <clipPath id="o4-conv-clip">
                <rect x={M.left} y={M.top} width={iw} height={ih} />
              </clipPath>
            </defs>
            {ticks(domain).map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} className={styles.svgGrid} />
                <text x={M.left - 8} y={y(t)} className={styles.svgTick} textAnchor="end" dominantBaseline="middle">
                  {formatTick(t, domain.step)}%
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t} x={x(t)} y={H - 10} className={styles.svgTick} textAnchor={t === 0 ? 'start' : t === xMax ? 'end' : 'middle'}>
                {formatCompact(t)}
              </text>
            ))}
            <g clipPath="url(#o4-conv-clip)">
              {series.map((s) => {
                const top = s.points.map((p) => `${x(p.rounds)},${y(p.edge + p.se)}`);
                const bottom = [...s.points].reverse().map((p) => `${x(p.rounds)},${y(p.edge - p.se)}`);
                return <polygon key={s.strategy} points={[...top, ...bottom].join(' ')} fill={STRATEGY_COLOR[s.strategy]} opacity={0.1} />;
              })}
              <line x1={M.left} x2={M.left + iw} y1={y(0)} y2={y(0)} className={styles.svgZero} />
              {series.map((s) => (
                <polyline
                  key={s.strategy}
                  points={s.points.map((p) => `${x(p.rounds)},${y(p.edge)}`).join(' ')}
                  fill="none"
                  stroke={STRATEGY_COLOR[s.strategy]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </g>
            <text x={M.left + iw + 6} y={y(0)} className={styles.svgRef} dominantBaseline="middle">
              break-even 0%
            </text>
            {series.map((s) => {
              const last = s.points.at(-1)!;
              const yy = y(Math.max(domain.min, Math.min(domain.max, last.edge)));
              return <circle key={s.strategy} cx={x(last.rounds)} cy={yy} r={4} fill={STRATEGY_COLOR[s.strategy]} className={styles.svgDot} />;
            })}
            {endLabels.map(({ s, last }) =>
              Math.abs(y(Math.max(domain.min, Math.min(domain.max, last.edge))) - y(0)) < 12 ? null : (
                <text key={s.strategy} x={x(last.rounds) + 8} y={y(Math.max(domain.min, Math.min(domain.max, last.edge)))} className={styles.svgLabel} dominantBaseline="middle">
                  {formatSigned(last.edge, 2)}%
                </text>
              ),
            )}
            {hoverRounds != null && hoverRows.length > 0 && (
              <line x1={x(hoverRounds)} x2={x(hoverRounds)} y1={M.top} y2={M.top + ih} className={styles.svgCross} />
            )}
          </svg>
        )}
        {!showTable && hoverRounds != null && hoverRows.length > 0 && (
          <div className={`${styles.tooltip} ${styles.tooltipDown}`} style={{ left: Math.min(Math.max(x(hoverRounds), 90), w - 90), top: M.top }} role="tooltip">
            <div className={styles.tipName}>{formatInt(hoverRounds)} rounds</div>
            {hoverRows
              .sort((a, b) => b.p.edge - a.p.edge)
              .map(({ s, p }) => (
                <div key={s.strategy} className={styles.tipLine}>
                  <span className={styles.lineKey} style={{ background: STRATEGY_COLOR[s.strategy] }} />
                  <strong>{formatSigned(p.edge, 3)}%</strong>
                  <span className={styles.pm}> ± {p.se.toFixed(3)}</span>
                  <span className={styles.tipSeries}>{STRATEGY_INFO[s.strategy].name}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}
