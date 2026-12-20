'use client';

import { useMemo, useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatSigned, type HistoryPoint, type SessionState, type StrategyName } from '../../../lib/sim';
import { niceTicks, useWidth } from './util';
import c from './charts.module.css';

type Metric = 'edge' | 'ev';

interface Series {
  id: StrategyName;
  points: HistoryPoint[];
  live: boolean;
}

const value = (p: HistoryPoint, m: Metric) => (m === 'edge' ? p.edgePct : p.evPer100);
/** One standard error: of the edge %, or of EV per 100 (100·sd/√n, where sdPer100 = 10·sd). */
const error = (p: HistoryPoint, m: Metric) => (m === 'edge' ? p.edgeSePct : (p.sdPer100 * 10) / Math.sqrt(Math.max(1, p.rounds)));
const fmt = (v: number, m: Metric) => (m === 'edge' ? `${formatSigned(v, 3)}%` : `${formatSigned(v, 2)} u`);

function nearest(points: HistoryPoint[], rounds: number): HistoryPoint | undefined {
  let lo = 0;
  let hi = points.length - 1;
  if (hi < 0) return undefined;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid]!.rounds < rounds) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo]!.rounds - rounds) <= Math.abs(points[hi]!.rounds - rounds) ? points[lo] : points[hi];
}

/** How each seat's running estimate settles as rounds accumulate, with a ±1 SE band for the seat in the gauges. */
export function ConvergenceChart({ state, focused }: { state: SessionState; focused: StrategyName | null }) {
  const [metric, setMetric] = useState<Metric>('edge');
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(700);

  const series: Series[] = useMemo(
    () =>
      state.steps
        .filter((st) => st.kind === 'strategy' && (st.result?.history.length || st.progress?.history.length))
        .map((st) => ({ id: st.strategy, points: st.result?.history ?? st.progress!.history, live: st.status === 'running' })),
    [state.steps],
  );
  const maxRounds = state.settings?.rounds ?? 1;

  const narrow = width < 560;
  const M = { l: 56, r: narrow ? 14 : 150, t: 22, b: 36 };
  const H = 300;
  const iw = Math.max(50, width - M.l - M.r);
  const ih = H - M.t - M.b;

  // Y domain: the estimates once a few percent of the rounds are in (the first points swing wildly), the band, and 0.
  const [y0, y1] = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (const sr of series) {
      const cutoff = 0.04 * maxRounds;
      const pts = sr.points.filter((p) => p.rounds >= cutoff);
      const use = pts.length ? pts : sr.points.slice(-1);
      for (const p of use) {
        const v = value(p, metric);
        const band = sr.id === focused ? error(p, metric) : 0;
        lo = Math.min(lo, v - band);
        hi = Math.max(hi, v + band);
      }
    }
    if (hi - lo < 1e-9) {
      lo -= 1;
      hi += 1;
    }
    const pad = (hi - lo) * 0.08;
    return [lo - pad, hi + pad];
  }, [series, metric, focused, maxRounds]);

  const x = (r: number) => M.l + (r / maxRounds) * iw;
  const y = (v: number) => M.t + ih - ((Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0)) * ih;
  const yTicks = niceTicks(y0, y1, 5);
  const xTicks = niceTicks(0, maxRounds, narrow ? 3 : 5);

  const path = (pts: HistoryPoint[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)} ${y(value(p, metric)).toFixed(1)}`).join('');
  const focusSeries = series.find((sr) => sr.id === focused);
  const band = focusSeries
    ? (() => {
        const pts = focusSeries.points.filter((p) => p.rounds >= 0.01 * maxRounds);
        if (pts.length < 2) return '';
        const top = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)} ${y(value(p, metric) + error(p, metric)).toFixed(1)}`).join('');
        const bot = [...pts].reverse().map((p) => `L${x(p.rounds).toFixed(1)} ${y(value(p, metric) - error(p, metric)).toFixed(1)}`).join('');
        return `${top}${bot}Z`;
      })()
    : '';

  // End labels with leader lines: sorted by height, pushed apart to at least 15px.
  const ends = series
    .map((sr) => ({ sr, last: sr.points[sr.points.length - 1]! }))
    .map((e) => ({ ...e, ly: y(value(e.last, metric)), y: y(value(e.last, metric)) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i]!.ly = Math.max(ends[i]!.ly, ends[i - 1]!.ly + 15);
  const overflow = ends.length ? ends[ends.length - 1]!.ly - (M.t + ih) : 0;
  if (overflow > 0) ends.forEach((e) => (e.ly -= overflow));

  // Hover: snap to the nearest recorded point of any series.
  const hoverRounds = hover == null ? null : (hover - M.l) / iw * maxRounds;
  const hoverRows =
    hoverRounds == null
      ? []
      : series
          .map((sr) => {
            const last = sr.points[sr.points.length - 1]!;
            if (hoverRounds > last.rounds * 1.02 + maxRounds * 0.01) return null;
            const p = nearest(sr.points, hoverRounds);
            return p ? { sr, p } : null;
          })
          .filter((r): r is { sr: Series; p: HistoryPoint } => !!r);
  const snapX = hoverRows.length ? x((hoverRows.find((r) => r.sr.id === focused) ?? hoverRows[0]!).p.rounds) : null;
  const tipLeft = snapX != null ? (snapX > width - 230 ? snapX - 222 : snapX + 12) : 0;

  const checkpoints = [0.1, 0.25, 0.5, 0.75, 1].map((f) => f * maxRounds);

  return (
    <div className={c.chartCard}>
      <div className={c.chartHead}>
        <div>
          <h3 className={c.chartTitle}>{metric === 'edge' ? 'Player edge as rounds accumulate' : 'EV per 100 hands as rounds accumulate'}</h3>
          <p className={c.chartSub}>
            Running estimate for each seat{focusSeries ? `; shaded band is ±1 SE for ${STRATEGY_INFO[focusSeries.id].name}` : ''}. Below the dashed line the house wins.
          </p>
        </div>
        <div className={c.toggles}>
          <div className={c.segmented} role="group" aria-label="Metric">
            <button type="button" aria-pressed={metric === 'edge'} className={metric === 'edge' ? c.segOn : ''} onClick={() => setMetric('edge')}>
              Edge %
            </button>
            <button type="button" aria-pressed={metric === 'ev'} className={metric === 'ev' ? c.segOn : ''} onClick={() => setMetric('ev')}>
              EV / 100
            </button>
          </div>
          <button type="button" className={c.tableToggle} aria-pressed={table} onClick={() => setTable((t) => !t)}>
            {table ? 'Show chart' : 'Show table'}
          </button>
        </div>
      </div>

      {series.length > 1 && (
        <ul className={c.legend} aria-label="Legend">
          {series.map((sr) => (
            <li key={sr.id}>
              <span className={c.lineKey} style={{ background: STRATEGY_COLOR[sr.id] }} aria-hidden />
              {STRATEGY_INFO[sr.id].name}
              {sr.live ? ' (live)' : ''}
            </li>
          ))}
        </ul>
      )}

      <div ref={ref} className={c.plotWrap}>
        {!series.length ? (
          <div className={c.empty} style={{ height: H }}>
            The chart draws each seat&apos;s estimate as it is dealt.
          </div>
        ) : table ? (
          <div className={c.tableScroll}>
            <table className={c.table}>
              <thead>
                <tr>
                  <th scope="col">Rounds</th>
                  {series.map((sr) => (
                    <th key={sr.id} scope="col">
                      {STRATEGY_INFO[sr.id].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {checkpoints.map((r) => (
                  <tr key={r}>
                    <th scope="row">{formatCompact(r)}</th>
                    {series.map((sr) => {
                      const last = sr.points[sr.points.length - 1]!;
                      const p = last.rounds >= r * 0.98 ? nearest(sr.points, r) : undefined;
                      return <td key={sr.id}>{p ? `${fmt(value(p, metric), metric)} ± ${error(p, metric).toFixed(metric === 'edge' ? 3 : 2)}` : '—'}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <svg
            width={width}
            height={H}
            className={c.svg}
            role="img"
            aria-label="Convergence chart; use Show table for the numbers"
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const px = e.clientX - box.left;
              setHover(px >= M.l && px <= M.l + iw ? px : null);
            }}
            onPointerLeave={() => setHover(null)}
          >
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={M.l} x2={M.l + iw} y1={y(t)} y2={y(t)} className={c.grid} />
                <text x={M.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className={c.tick}>
                  {metric === 'edge' ? `${formatSigned(t, Math.abs(t) < 1 && t !== 0 ? 2 : 1)}%` : formatSigned(t, 1)}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t} x={x(t)} y={M.t + ih + 20} textAnchor="middle" className={c.tick}>
                {formatCompact(t)}
              </text>
            ))}
            <text x={M.l + iw} y={H - 2} textAnchor="end" className={c.axisName}>
              rounds played
            </text>
            <line x1={M.l} x2={M.l + iw} y1={M.t + ih} y2={M.t + ih} className={c.axis} />

            {band && <path d={band} fill={STRATEGY_COLOR[focusSeries!.id]} opacity="0.12" />}
            {/* Break-even reference: over the band, under the lines. */}
            <line x1={M.l} x2={M.l + iw} y1={y(0)} y2={y(0)} className={c.refLine} />
            <text x={M.l + 6} y={y(0) - 6} className={c.refLabel}>
              Break-even 0{metric === 'edge' ? '%' : ' u'}
            </text>

            {series.map((sr) => (
              <path key={sr.id} d={path(sr.points)} fill="none" stroke={STRATEGY_COLOR[sr.id]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity={focused && sr.id !== focused ? 0.75 : 1} />
            ))}
            {ends.map(({ sr, last, y: ey, ly }) => (
              <g key={sr.id}>
                <circle cx={x(last.rounds)} cy={ey} r="4" fill={STRATEGY_COLOR[sr.id]} stroke="var(--panel)" strokeWidth="2" />
                {!narrow && (
                  <>
                    <path d={`M${x(last.rounds) + 6} ${ey} L${M.l + iw + 10} ${ly}`} className={c.leader} />
                    <text x={M.l + iw + 14} y={ly} dy="0.32em" className={c.endLabel}>
                      <tspan className={c.endValue}>{fmt(value(last, metric), metric)}</tspan>
                      <tspan dx="5">{STRATEGY_INFO[sr.id].name.length > 14 ? `${STRATEGY_INFO[sr.id].name.slice(0, 13)}…` : STRATEGY_INFO[sr.id].name}</tspan>
                    </text>
                  </>
                )}
              </g>
            ))}

            {snapX != null && <line x1={snapX} x2={snapX} y1={M.t} y2={M.t + ih} className={c.crosshair} />}
            {snapX != null &&
              hoverRows.map(({ sr, p }) => <circle key={sr.id} cx={x(p.rounds)} cy={y(value(p, metric))} r="4" fill={STRATEGY_COLOR[sr.id]} stroke="var(--panel)" strokeWidth="2" />)}
          </svg>
        )}
        {!table && snapX != null && hoverRows.length > 0 && (
          <div className={c.tooltip} style={{ left: tipLeft, top: M.t }} role="status">
            <div className={c.tipHead}>{formatCompact(hoverRows[0]!.p.rounds)} rounds</div>
            {hoverRows.map(({ sr, p }) => (
              <div key={sr.id} className={c.tipRow}>
                <span className={c.lineKey} style={{ background: STRATEGY_COLOR[sr.id] }} aria-hidden />
                <span className={c.tipValue}>{fmt(value(p, metric), metric)}</span>
                <span className={c.tipSe}>± {error(p, metric).toFixed(metric === 'edge' ? 3 : 2)}</span>
                <span className={c.tipName}>{STRATEGY_INFO[sr.id].name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
