'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, formatSigned, type HistoryPoint, type StrategyName } from '../../../lib/sim';
import css from './option1.module.css';

export interface ChartSeries {
  id: StrategyName;
  points: HistoryPoint[];
  live: boolean;
}

type Metric = 'edge' | 'ev' | 'sd';

const METRICS: { id: Metric; label: string; unit: string; digits: number }[] = [
  { id: 'edge', label: 'Edge %', unit: '%', digits: 3 },
  { id: 'ev', label: 'EV / 100', unit: ' u', digits: 2 },
  { id: 'sd', label: 'SD / 100', unit: ' u', digits: 1 },
];

const value = (p: HistoryPoint, m: Metric) => (m === 'edge' ? p.edgePct : m === 'ev' ? p.evPer100 : p.sdPer100);

/** Clean tick steps: 1, 2, 2.5, 5 × 10^k. */
function niceTicks(lo: number, hi: number, count: number): number[] {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function tickDigits(ticks: number[]): number {
  const step = ticks.length > 1 ? Math.abs(ticks[1]! - ticks[0]!) : 1;
  return Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9) + (String(step).includes('.25') || String(step).includes('.5') ? 1 : 0)));
}

/** Last point at or before `rounds`, by binary search. */
function pointAt(points: HistoryPoint[], rounds: number): HistoryPoint | undefined {
  let lo = 0;
  let hi = points.length - 1;
  let best: HistoryPoint | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = points[mid]!;
    if (p.rounds <= rounds) {
      best = p;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}

const H = 340;
const M = { top: 14, right: 132, bottom: 34, left: 58 };

export function ConvergenceChart({ series, xMax }: { series: ChartSeries[]; xMax: number }) {
  const [metric, setMetric] = useState<Metric>('edge');
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const narrow = width < 560;
  const m = { ...M, right: narrow ? 16 : M.right, left: narrow ? 48 : M.left };
  const pw = width - m.left - m.right;
  const ph = H - m.top - m.bottom;
  const meta = METRICS.find((x) => x.id === metric)!;
  const band = metric === 'edge';

  const visible = series.filter((s) => s.points.length > 0);

  const { yLo, yHi, ticks, digits } = useMemo(() => {
    // Ignore the noisy first tenth of the x range when choosing the y range, so the converged part fills the plot.
    const cutoff = xMax * 0.1;
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of visible) {
      const pts = s.points.filter((p) => p.rounds >= cutoff);
      const use = pts.length ? pts : s.points.slice(-Math.max(1, Math.ceil(s.points.length / 2)));
      for (const p of use) {
        const v = value(p, metric);
        const e = band ? p.edgeSePct : 0;
        lo = Math.min(lo, v - e);
        hi = Math.max(hi, v + e);
      }
    }
    if (!Number.isFinite(lo)) {
      lo = metric === 'sd' ? 0 : -1;
      hi = metric === 'sd' ? 10 : 1;
    }
    if (metric !== 'sd') {
      lo = Math.min(lo, 0);
      hi = Math.max(hi, 0);
    }
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
    lo -= pad;
    hi += pad;
    const t = niceTicks(lo, hi, 5);
    const yLo = Math.min(lo, t[0] ?? lo);
    const yHi = Math.max(hi, t[t.length - 1] ?? hi);
    return { yLo, yHi, ticks: t, digits: tickDigits(t) };
  }, [visible, metric, band, xMax]);

  const x = (r: number) => m.left + (r / Math.max(1, xMax)) * pw;
  const y = (v: number) => m.top + (1 - (v - yLo) / (yHi - yLo || 1)) * ph;
  const xTicks = niceTicks(0, xMax, narrow ? 3 : 6).filter((t) => t <= xMax);

  const paths = visible.map((s) => {
    const line = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(value(p, metric)).toFixed(1)}`).join('');
    let area = '';
    if (band && s.points.length > 1) {
      const up = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rounds).toFixed(1)},${y(p.edgePct + p.edgeSePct).toFixed(1)}`).join('');
      const down = [...s.points]
        .reverse()
        .map((p) => `L${x(p.rounds).toFixed(1)},${y(p.edgePct - p.edgeSePct).toFixed(1)}`)
        .join('');
      area = `${up}${down}Z`;
    }
    return { s, line, area, last: s.points[s.points.length - 1]! };
  });

  // End labels: sorted by y and pushed apart, each tied to its line end by a leader.
  const labels = paths
    .map((p) => ({ id: p.s.id, ly: y(value(p.last, metric)), py: y(value(p.last, metric)), px: x(p.last.rounds), v: value(p.last, metric) }))
    .sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < labels.length; i++) labels[i]!.ly = Math.max(labels[i]!.ly, labels[i - 1]!.ly + 30);
  const overflow = labels.length ? labels[labels.length - 1]!.ly - (m.top + ph) : 0;
  if (overflow > 0) for (const l of labels) l.ly -= overflow;
  for (let i = 0; i < labels.length; i++) labels[i]!.ly = Math.max(labels[i]!.ly, m.top + 8 + i * 30);

  // Hover: snap to the nearest recorded x among all series.
  const allX = useMemo(() => {
    const set = new Set<number>();
    for (const s of visible) for (const p of s.points) set.add(p.rounds);
    return [...set].sort((a, b) => a - b);
  }, [visible]);
  const snap = (r: number) => {
    if (!allX.length) return null;
    let best = allX[0]!;
    for (const v of allX) if (Math.abs(v - r) < Math.abs(best - r)) best = v;
    return best;
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    const px = e.clientX - box.left;
    setHover(snap(((px - m.left) / pw) * xMax));
  };
  const onKey = (e: KeyboardEvent) => {
    if (!allX.length) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Escape') return;
    e.preventDefault();
    if (e.key === 'Escape') return setHover(null);
    const i = hover == null ? allX.length - 1 : allX.indexOf(hover);
    const step = Math.max(1, Math.round(allX.length / 40));
    const j = Math.min(allX.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? step : -step)));
    setHover(allX[j]!);
  };

  const hoverRows =
    hover == null
      ? []
      : visible.flatMap((s) => {
          const p = pointAt(s.points, hover);
          return p ? [{ s, p }] : [];
        });
  const fmtV = (v: number) => (metric === 'sd' ? v.toFixed(meta.digits) : formatSigned(v, meta.digits)) + meta.unit;
  const tipLeft = hover != null ? x(hover) : 0;

  return (
    <section className={css.chartCard} aria-label="Convergence chart">
      <div className={css.cardHead}>
        <div>
          <h2>Convergence</h2>
          <p className={css.cardSub}>
            {meta.label} of every round played so far{band ? ', shaded ±1 SE' : ''}, against rounds. The line settles as the error shrinks.
          </p>
        </div>
        <div className={css.chartControls}>
          <div className={css.segmentedSm} role="radiogroup" aria-label="Metric">
            {METRICS.map((mm) => (
              <button key={mm.id} type="button" role="radio" aria-checked={metric === mm.id} className={`${css.segment} ${metric === mm.id ? css.segmentOn : ''}`} onClick={() => setMetric(mm.id)}>
                {mm.label}
              </button>
            ))}
          </div>
          <div className={css.segmentedSm} role="radiogroup" aria-label="View">
            {(['chart', 'table'] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} className={`${css.segment} ${view === v ? css.segmentOn : ''}`} onClick={() => setView(v)}>
                {v === 'chart' ? 'Chart' : 'Table'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length >= 1 && (
        <ul className={css.legend} aria-label="Legend">
          {visible.map((s) => (
            <li key={s.id}>
              <svg width="16" height="8" aria-hidden="true">
                <line x1="1" x2="15" y1="4" y2="4" stroke={STRATEGY_COLOR[s.id]} strokeWidth="2" strokeLinecap="round" />
              </svg>
              {STRATEGY_INFO[s.id].name}
              {s.live && <span className={css.liveTag}>live</span>}
            </li>
          ))}
        </ul>
      )}

      <div ref={wrap} className={css.chartWrap} style={{ display: view === 'chart' ? undefined : 'none' }}>
        {visible.length === 0 ? (
          <div className={css.chartEmpty} style={{ height: H }}>
            Lines appear as soon as the first rounds are in.
          </div>
        ) : (
          <>
            <svg
              width={width}
              height={H}
              viewBox={`0 0 ${width} ${H}`}
              className={css.chartSvg}
              role="img"
              aria-label={`${meta.label} against rounds played for ${visible.map((s) => STRATEGY_INFO[s.id].name).join(', ')}. Use left and right arrow keys to read values.`}
              tabIndex={0}
              onKeyDown={onKey}
              onBlur={() => setHover(null)}
            >
              <defs>
                <clipPath id="o1-plot">
                  <rect x={m.left} y={m.top} width={pw} height={ph} />
                </clipPath>
              </defs>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={m.left} x2={m.left + pw} y1={y(t)} y2={y(t)} className={css.grid} />
                  <text x={m.left - 8} y={y(t)} className={css.axisText} textAnchor="end" dominantBaseline="middle">
                    {metric === 'sd' ? t.toFixed(digits) : formatSigned(t, digits)}
                  </text>
                </g>
              ))}
              {xTicks.map((t) => (
                <text key={t} x={x(t)} y={m.top + ph + 20} className={css.axisText} textAnchor={t === 0 ? 'start' : 'middle'}>
                  {t === 0 ? '0' : formatCompact(t)}
                </text>
              ))}
              <line x1={m.left} x2={m.left + pw} y1={m.top + ph} y2={m.top + ph} className={css.axis} />
              <text x={m.left + pw} y={H - 2} className={css.axisTitle} textAnchor="end">
                rounds played
              </text>

              <g clipPath="url(#o1-plot)">
                {paths.map((p) => p.area && <path key={`a-${p.s.id}`} d={p.area} fill={STRATEGY_COLOR[p.s.id]} opacity={0.12} />)}
                {metric !== 'sd' && <line x1={m.left} x2={m.left + pw} y1={y(0)} y2={y(0)} className={css.refLine} />}
                {paths.map((p) => (
                  <path key={`l-${p.s.id}`} d={p.line} fill="none" stroke={STRATEGY_COLOR[p.s.id]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {paths.map((p) => (
                  <circle key={`d-${p.s.id}`} cx={x(p.last.rounds)} cy={y(value(p.last, metric))} r={4} fill={STRATEGY_COLOR[p.s.id]} stroke="var(--panel)" strokeWidth={2} />
                ))}
              </g>
              {metric !== 'sd' && y(0) >= m.top && y(0) <= m.top + ph && (
                <text x={m.left + 6} y={y(0) - 5} className={css.refText}>
                  break-even 0
                </text>
              )}

              {!narrow &&
                labels.map((l) => (
                  <g key={`lbl-${l.id}`}>
                    <line x1={l.px + 6} y1={l.py} x2={m.left + pw + 10} y2={l.ly} className={css.leader} />
                    <text x={m.left + pw + 14} y={l.ly - 3} className={css.endValue}>
                      {fmtV(l.v)}
                    </text>
                    <text x={m.left + pw + 14} y={l.ly + 10} className={css.endName}>
                      {STRATEGY_INFO[l.id].name}
                    </text>
                  </g>
                ))}

              {hover != null && (
                <g pointerEvents="none">
                  <line x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + ph} className={css.crosshair} />
                  {hoverRows.map(({ s, p }) => {
                    const cy = y(value(p, metric));
                    if (cy < m.top || cy > m.top + ph) return null;
                    return <circle key={s.id} cx={x(p.rounds)} cy={cy} r={4} fill={STRATEGY_COLOR[s.id]} stroke="var(--panel)" strokeWidth={2} />;
                  })}
                </g>
              )}
              <rect
                x={m.left}
                y={m.top}
                width={pw}
                height={ph}
                fill="transparent"
                onPointerMove={onMove}
                onPointerDown={onMove}
                onPointerLeave={() => setHover(null)}
              />
            </svg>
            {hover != null && hoverRows.length > 0 && (
              <div
                className={css.tooltip}
                style={{
                  left: Math.min(Math.max(tipLeft, 90), width - 90),
                  transform: tipLeft > width / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
                }}
              >
                <div className={css.tooltipHead}>{formatInt(hover)} rounds</div>
                {hoverRows.map(({ s, p }) => (
                  <div key={s.id} className={css.tooltipRow}>
                    <svg width="12" height="6" aria-hidden="true">
                      <line x1="1" x2="11" y1="3" y2="3" stroke={STRATEGY_COLOR[s.id]} strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <strong>{fmtV(value(p, metric))}</strong>
                    {band && <span className={css.tooltipSe}>± {p.edgeSePct.toFixed(3)}</span>}
                    <span className={css.tooltipName}>{STRATEGY_INFO[s.id].name}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {view === 'table' && (
        <div className={css.tableScroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th scope="col">Strategy</th>
                <th scope="col" className={css.num}>Rounds</th>
                <th scope="col" className={css.num}>Edge %</th>
                <th scope="col" className={css.num}>± 1 SE</th>
                <th scope="col" className={css.num}>EV / 100</th>
                <th scope="col" className={css.num}>SD / 100</th>
                <th scope="col" className={css.num}>Points</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const p = s.points[s.points.length - 1]!;
                return (
                  <tr key={s.id}>
                    <th scope="row">
                      <span className={css.colorKey} style={{ background: STRATEGY_COLOR[s.id] }} aria-hidden="true" />
                      {STRATEGY_INFO[s.id].name}
                      {s.live && <span className={css.liveTag}>live</span>}
                    </th>
                    <td className={css.num}>{formatInt(p.rounds)}</td>
                    <td className={css.num}>{formatSigned(p.edgePct, 3)}</td>
                    <td className={css.num}>{p.edgeSePct.toFixed(3)}</td>
                    <td className={css.num}>{formatSigned(p.evPer100, 2)}</td>
                    <td className={css.num}>{p.sdPer100.toFixed(1)}</td>
                    <td className={css.num}>{s.points.length}</td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={7} className={css.emptyCell}>
                    No data yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
