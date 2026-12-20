'use client';

import { useEffect, useRef, useState } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatInt, formatSigned } from '../../../lib/sim';
import { verdict, type Diff } from './compare';
import { niceTicks } from './ConvergenceChart';
import s from './ab.module.css';
import { SideBadge } from './VariableGrid';

interface Props {
  diffs: Diff[];
  /** What differs between A and B, in words. */
  changed: string;
  running: boolean;
}

export function DiffPanel({ diffs, changed, running }: Props) {
  return (
    <section className={s.diffPanel} aria-label="Difference B minus A">
      <header className={s.diffHead}>
        <div>
          <h2 className={s.h2}>Difference · B − A</h2>
          <p className={s.diffSub}>{changed}</p>
        </div>
        {running && diffs.some((d) => d.live) && <span className={`${s.pill} ${s.pill_running}`}>Provisional, still running</span>}
      </header>

      {diffs.length === 0 ? (
        <p className={s.emptyDiff}>
          The difference appears here once both A and B have figures for the same strategy. Run A then B: with the same seed, most of the
          shared card luck cancels.
        </p>
      ) : (
        <>
          <ul className={s.verdicts}>
            {diffs.map((d) => {
              const v = verdict(d);
              return (
                <li key={d.strategy} className={s.verdict}>
                  <span className={s.verdictWho}>
                    <span className={s.dot} style={{ background: STRATEGY_COLOR[d.strategy] }} />
                    {STRATEGY_INFO[d.strategy].name}
                  </span>
                  <span className={s.verdictTag}>
                    {v.kind === 'tie' ? (
                      <span className={s.tieTag}>No clear winner</span>
                    ) : (
                      <>
                        <SideBadge side={v.kind} /> better
                      </>
                    )}
                  </span>
                  <span className={s.verdictText}>
                    {v.text}
                    {d.live && <span className={s.liveTag}>live</span>}
                  </span>
                </li>
              );
            })}
          </ul>

          <DivergingBars diffs={diffs} />

          <div className={s.tableScroll}>
            <table className={s.table}>
              <caption className={s.caption}>B − A per strategy. The tag says which side the change favours.</caption>
              <thead>
                <tr>
                  <th scope="col">Strategy</th>
                  <th scope="col">Edge % ± SE</th>
                  <th scope="col">z</th>
                  <th scope="col">EV / 100</th>
                  <th scope="col">SD / 100</th>
                  <th scope="col">N0</th>
                  <th scope="col">Risk of ruin</th>
                  <th scope="col">Session ruin</th>
                  <th scope="col">Drawdown 95th</th>
                  <th scope="col">Avg bet</th>
                </tr>
              </thead>
              <tbody>
                {diffs.map((d) => (
                  <tr key={d.strategy}>
                    <th scope="row">
                      <span className={s.dot} style={{ background: STRATEGY_COLOR[d.strategy] }} />
                      {STRATEGY_INFO[d.strategy].name}
                    </th>
                    <td>
                      {formatSigned(d.edge, 3)} <span className={s.se}>± {d.edgeSe.toFixed(3)}</span>
                      <Favour v={d.edge} higherIsBetter noise={d.edgeSe * 2} />
                    </td>
                    <td>{formatSigned(d.z, 1)}</td>
                    <td>
                      {formatSigned(d.ev, 2)}
                      <Favour v={d.ev} higherIsBetter />
                    </td>
                    <td>{formatSigned(d.sd, 1)}</td>
                    <td>
                      {d.n0 === null ? <span className={s.muted}>n/a</span> : formatSigned(d.n0, 0)}
                      {d.n0 !== null && <Favour v={d.n0} />}
                    </td>
                    <td>
                      {formatSigned(d.ror, 2)} pts
                      <Favour v={d.ror} />
                    </td>
                    <td>
                      {formatSigned(d.sessionRuin, 2)} pts
                      <Favour v={d.sessionRuin} />
                    </td>
                    <td>
                      {formatSigned(d.ddP95, 1)}
                      <Favour v={d.ddP95} />
                    </td>
                    <td>{formatSigned(d.avgBet, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.note}>
            Combined SE = √(SE<sub>A</sub>² + SE<sub>B</sub>²), which treats A and B as independent. With the same seed the two runs share much of
            their card luck, so the true uncertainty of the difference is usually smaller: this verdict is on the cautious side. About 2 SE or more is
            a difference worth trusting.
          </p>
        </>
      )}
    </section>
  );
}

function Favour({ v, higherIsBetter, noise = 0 }: { v: number; higherIsBetter?: boolean; noise?: number }) {
  if (v === 0 || Math.abs(v) <= noise) return null;
  const b = higherIsBetter ? v > 0 : v < 0;
  return <span className={b ? s.favB : s.favA}>{b ? 'B' : 'A'}</span>;
}

const ROW = 44;
const BAR = 16;

function DivergingBars({ diffs }: { diffs: Diff[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = width < 520;
  const left = narrow ? 8 : 150;
  const right = 16;
  const top = 28;
  const iw = width - left - right;
  const rowH = narrow ? ROW + 16 : ROW;
  const h = top + diffs.length * rowH + 24;
  const ext = Math.max(0.05, ...diffs.map((d) => Math.abs(d.edge) + d.edgeSe * 1.2)) * 1.1;
  const x = (v: number) => left + ((v + ext) / (2 * ext)) * iw;
  const ticks = niceTicks(-ext, ext, narrow ? 4 : 6);
  const hovered = diffs.find((d) => d.strategy === hover);

  return (
    <figure className={s.chart} aria-label="Edge difference per strategy">
      <figcaption className={s.chartHead}>
        <span className={s.chartTitle}>Edge difference, B − A, in percentage points (whisker ± 1 combined SE)</span>
      </figcaption>
      <div ref={ref} className={s.chartWrap}>
        <svg width={width} height={h} role="img" aria-label="Diverging bars: left means A better, right means B better">
          <text x={left} y={14} className={s.axisNote}>
            ← A better
          </text>
          <text x={left + iw} y={14} className={s.axisNote} textAnchor="end">
            B better →
          </text>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top - 4} y2={h - 20} className={s.grid} />
              <text x={x(t)} y={h - 6} className={s.tickX} textAnchor="middle">
                {formatSigned(t, ext < 0.5 ? 2 : 1)}
              </text>
            </g>
          ))}
          <line x1={x(0)} x2={x(0)} y1={top - 8} y2={h - 20} className={s.zeroAxis} />
          {diffs.map((d, i) => {
            const cy = top + i * rowH + (narrow ? 16 : 0) + rowH / 2 - (narrow ? 8 : 0);
            const x0 = x(0);
            const x1 = x(d.edge);
            const w = Math.abs(x1 - x0);
            const pos = d.edge >= 0;
            const r = Math.min(4, w);
            const path = pos
              ? `M${x0},${cy - BAR / 2} H${x1 - r} Q${x1},${cy - BAR / 2} ${x1},${cy - BAR / 2 + r} V${cy + BAR / 2 - r} Q${x1},${cy + BAR / 2} ${x1 - r},${cy + BAR / 2} H${x0} Z`
              : `M${x0},${cy - BAR / 2} H${x1 + r} Q${x1},${cy - BAR / 2} ${x1},${cy - BAR / 2 + r} V${cy + BAR / 2 - r} Q${x1},${cy + BAR / 2} ${x1 + r},${cy + BAR / 2} H${x0} Z`;
            const lo = x(d.edge - d.edgeSe);
            const hi = x(d.edge + d.edgeSe);
            const labelX = pos ? Math.max(x1, hi) + 6 : Math.min(x1, lo) - 6;
            const fitsLabel = pos ? labelX + 60 < left + iw + right : labelX - 60 > (narrow ? 0 : left);
            return (
              <g
                key={d.strategy}
                className={hover === d.strategy ? s.barHover : undefined}
                onPointerEnter={() => setHover(d.strategy)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(d.strategy)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${STRATEGY_INFO[d.strategy].name}: ${verdict(d).text}`}
              >
                <rect x={left} y={cy - rowH / 2 + (narrow ? -8 : 0)} width={iw} height={rowH} fill="transparent" />
                {narrow ? (
                  <text x={left} y={cy - BAR / 2 - 6} className={s.rowLabel}>
                    {STRATEGY_INFO[d.strategy].name}
                  </text>
                ) : (
                  <text x={left - 10} y={cy} className={s.rowLabel} textAnchor="end" dominantBaseline="middle">
                    {STRATEGY_INFO[d.strategy].name}
                  </text>
                )}
                {w > 0.5 && <path d={path} fill={STRATEGY_COLOR[d.strategy]} opacity={d.live ? 0.6 : 1} />}
                <line x1={lo} x2={hi} y1={cy} y2={cy} className={s.whisker} />
                <line x1={lo} x2={lo} y1={cy - 5} y2={cy + 5} className={s.whisker} />
                <line x1={hi} x2={hi} y1={cy - 5} y2={cy + 5} className={s.whisker} />
                {fitsLabel && (
                  <text x={labelX} y={cy} className={s.barLabel} textAnchor={pos ? 'start' : 'end'} dominantBaseline="middle">
                    {formatSigned(d.edge, 3)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hovered && (
          <div className={s.tooltip} style={{ left: Math.min(width - 230, Math.max(0, x(hovered.edge) - 100)), top: top + diffs.indexOf(hovered) * rowH + rowH }}>
            <div className={s.ttHead}>{STRATEGY_INFO[hovered.strategy].name}</div>
            <div className={s.ttRow}>
              <strong>
                {formatSigned(hovered.edge, 3)} pts <span className={s.ttSe}>± {hovered.edgeSe.toFixed(3)}</span>
              </strong>
              <span className={s.ttName}>z {formatSigned(hovered.z, 1)}</span>
            </div>
            <div className={s.ttRow}>
              <SideBadge side="A" />
              <strong>{formatSigned(hovered.a.stats.edgePct, 3)}%</strong>
              <span className={s.ttName}>{formatInt(hovered.a.stats.rounds)} rds</span>
            </div>
            <div className={s.ttRow}>
              <SideBadge side="B" />
              <strong>{formatSigned(hovered.b.stats.edgePct, 3)}%</strong>
              <span className={s.ttName}>{formatInt(hovered.b.stats.rounds)} rds</span>
            </div>
          </div>
        )}
      </div>
    </figure>
  );
}
