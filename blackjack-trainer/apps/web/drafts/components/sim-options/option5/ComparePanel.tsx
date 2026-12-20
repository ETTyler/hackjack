'use client';

import { useState } from 'react';
import { formatSigned, STRATEGY_COLOR, STRATEGY_INFO, STRATEGY_ORDER, type Stats, type StrategyName } from '../../../lib/sim';
import { niceTicks, tickDigits, useWidth } from './useWidth';
import { settingRows, type Experiment } from './store';
import css from './notebook.module.css';
import ch from './chart.module.css';

interface Diff {
  d: number;
  se: number;
  z: number;
}

/** Difference b − a with the combined standard error of two independent runs. */
function diff(a: number, aSe: number, b: number, bSe: number): Diff {
  const se = Math.sqrt(aSe * aSe + bSe * bSe);
  const d = b - a;
  return { d, se, z: se > 0 ? d / se : 0 };
}
const evSe = (s: Stats) => s.edgeSePct * s.avgBet;

function verdict(z: number): string {
  const a = Math.abs(z);
  if (a >= 3) return 'clear difference';
  if (a >= 2) return 'likely real';
  if (a >= 1) return 'weak hint';
  return 'within noise';
}

export function ComparePanel({ exps, onClose, onClear }: { exps: Experiment[]; onClose: () => void; onClear: () => void }) {
  const [baseId, setBaseId] = useState(exps[0]!.id);
  const [allSettings, setAllSettings] = useState(false);
  const [copied, setCopied] = useState(false);
  const base = exps.find((e) => e.id === baseId) ?? exps[0]!;
  const ordered = [base, ...exps.filter((e) => e.id !== base.id)];
  const num = (e: Experiment) => String.fromCharCode(65 + ordered.indexOf(e));

  const settingTable = settingRows(base.settings).map((row) => {
    const values = ordered.map((e) => settingRows(e.settings).find((r) => r.key === row.key)!.value);
    return { ...row, values, differs: values.some((v) => v !== values[0]) };
  });
  const differing = settingTable.filter((r) => r.differs);
  const shownSettings = allSettings ? [...differing, ...settingTable.filter((r) => !r.differs)] : differing;

  const strategies = STRATEGY_ORDER.filter((k) => ordered.some((e) => e.results.some((r) => r.strategy === k)));
  const get = (e: Experiment, k: StrategyName) => e.results.find((r) => r.strategy === k);

  const markdown = () => {
    const lines = [
      `# Comparison: ${ordered.map((e) => e.name).join(' vs ')}`,
      '',
      `Baseline: ${base.name}. Differences are other − baseline, ± combined 1 SE of independent runs.`,
      '',
      differing.length ? `Settings that differ: ${differing.map((r) => `${r.label} (${r.values.join(' vs ')})`).join('; ')}.` : 'All settings are the same.',
      '',
      '| Strategy | Experiment | Edge % | Δ edge (pts) | EV / 100 | Δ EV / 100 | z |',
      '| --- | --- | --- | --- | --- | --- | --- |',
    ];
    for (const k of strategies) {
      const b = get(base, k);
      for (const e of ordered) {
        const r = get(e, k);
        if (!r) continue;
        const s = r.stats;
        const isBase = e.id === base.id;
        const de = b && !isBase ? diff(b.stats.edgePct, b.stats.edgeSePct, s.edgePct, s.edgeSePct) : null;
        const dv = b && !isBase ? diff(b.stats.evPer100, evSe(b.stats), s.evPer100, evSe(s)) : null;
        lines.push(
          `| ${STRATEGY_INFO[k].name} | ${e.name}${isBase ? ' (baseline)' : ''}${r.partial ? ' (partial)' : ''} | ${formatSigned(s.edgePct)} ± ${s.edgeSePct.toFixed(3)} | ${de ? `${formatSigned(de.d)} ± ${de.se.toFixed(3)}` : ''} | ${formatSigned(s.evPer100, 2)} | ${dv ? `${formatSigned(dv.d, 2)} ± ${dv.se.toFixed(2)}` : ''} | ${de ? de.z.toFixed(1) : ''} |`,
        );
      }
    }
    return lines.join('\n');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <section className={css.compare} aria-label="Compare experiments">
      <header className={css.compareHead}>
        <div>
          <h2>Compare · {ordered.length} experiments</h2>
          <p className={css.dimP}>Differences are each experiment minus the baseline, ± the combined 1 SE (√(SE₁² + SE₂²)). |z| ≥ 2 is unlikely to be noise.</p>
        </div>
        <div className={css.actions}>
          <label className={css.baseSel}>
            Baseline
            <select value={base.id} onChange={(e) => setBaseId(e.target.value)} className={css.input}>
              {exps.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={copy}>
            {copied ? '✓ Copied' : 'Copy Markdown'}
          </button>
          <button type="button" onClick={onClear}>Untick all</button>
          <button type="button" onClick={onClose} aria-label="Close compare">
            ✕
          </button>
        </div>
      </header>

      <div className={css.tableWrap}>
        <table className={css.diffTable}>
          <thead>
            <tr>
              <th scope="col">Setting</th>
              {ordered.map((e) => (
                <th scope="col" key={e.id}>
                  <span className={css.expLetter}>{num(e)}</span> {e.name}
                  {e.id === base.id && <span className={css.baseTag}>baseline</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownSettings.map((r) => (
              <tr key={r.key} className={r.differs ? css.diffRow : ''}>
                <th scope="row">
                  {r.differs && <span className={css.diffMark}>≠</span>}
                  {r.label}
                </th>
                {r.values.map((v, i) => (
                  <td key={i} className={r.differs && v !== r.values[0] ? css.diffCell : ''}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
            {!differing.length && !allSettings && (
              <tr>
                <td colSpan={ordered.length + 1} className={css.dim}>
                  Same settings in every experiment (re-runs of one setup).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <button type="button" className={css.linkBtn} onClick={() => setAllSettings((a) => !a)}>
        {allSettings ? 'Show only settings that differ' : `Show all ${settingTable.length} settings`}
      </button>

      <div className={css.tableWrap}>
        <table className={css.stats}>
          <caption>Per-strategy outcomes</caption>
          <thead>
            <tr>
              <th scope="col">Strategy · experiment</th>
              <th scope="col">Edge % ± SE</th>
              <th scope="col" title="Other − baseline, percentage points, ± combined SE">Δ edge (pts)</th>
              <th scope="col">z</th>
              <th scope="col">Reading</th>
              <th scope="col">EV / 100</th>
              <th scope="col" title="Other − baseline, units per 100 hands, ± combined SE">Δ EV / 100</th>
              <th scope="col">Avg bet</th>
              <th scope="col">Risk of ruin</th>
            </tr>
          </thead>
          <tbody>
            {strategies.map((k) => {
              const b = get(base, k);
              return ordered.map((e, i) => {
                const r = get(e, k);
                const isBase = e.id === base.id;
                const first = i === 0;
                if (!r)
                  return (
                    <tr key={`${k}-${e.id}`} className={first ? css.groupStart : ''}>
                      <th scope="row">
                        <span className={css.swatch} style={{ background: STRATEGY_COLOR[k] }} aria-hidden />
                        {STRATEGY_INFO[k].name} · <span className={css.expLetter}>{num(e)}</span>
                      </th>
                      <td colSpan={8} className={css.dim}>
                        Not run in this experiment
                      </td>
                    </tr>
                  );
                const s = r.stats;
                const de = b && !isBase ? diff(b.stats.edgePct, b.stats.edgeSePct, s.edgePct, s.edgeSePct) : null;
                const dv = b && !isBase ? diff(b.stats.evPer100, evSe(b.stats), s.evPer100, evSe(s)) : null;
                return (
                  <tr key={`${k}-${e.id}`} className={first ? css.groupStart : ''}>
                    <th scope="row">
                      <span className={css.swatch} style={{ background: STRATEGY_COLOR[k] }} aria-hidden />
                      {STRATEGY_INFO[k].name} · <span className={css.expLetter}>{num(e)}</span> <span className={css.dim}>{e.name}</span>
                      {r.partial && <span className={css.queuedTag}>partial</span>}
                    </th>
                    <td>
                      <span className={s.edgePct >= 0 ? css.pos : css.neg}>{formatSigned(s.edgePct)}</span>
                      <span className={css.dim}> ± {s.edgeSePct.toFixed(3)}</span>
                    </td>
                    <td>
                      {isBase ? (
                        <span className={css.dim}>baseline</span>
                      ) : de ? (
                        <>
                          <strong className={de.d >= 0 ? css.pos : css.neg}>{formatSigned(de.d)}</strong>
                          <span className={css.dim}> ± {de.se.toFixed(3)}</span>
                        </>
                      ) : (
                        <span className={css.dim}>no baseline</span>
                      )}
                    </td>
                    <td>{de ? de.z.toFixed(1) : ''}</td>
                    <td className={css.dim}>{de ? verdict(de.z) : ''}</td>
                    <td>
                      <span className={s.evPer100 >= 0 ? css.pos : css.neg}>{formatSigned(s.evPer100, 2)}</span>
                    </td>
                    <td>
                      {dv && (
                        <>
                          <span className={dv.d >= 0 ? css.pos : css.neg}>{formatSigned(dv.d, 2)}</span>
                          <span className={css.dim}> ± {dv.se.toFixed(2)}</span>
                        </>
                      )}
                    </td>
                    <td>{s.avgBet.toFixed(2)}</td>
                    <td>{s.riskOfRuinPct >= 99.95 ? '100%' : `${s.riskOfRuinPct.toFixed(2)}%`}</td>
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      </div>

      <EdgeDotPlot ordered={ordered} strategies={strategies} label={num} />
    </section>
  );
}

/** Edge ± 1 SE per strategy and experiment on one shared axis, with the break-even line. */
function EdgeDotPlot({ ordered, strategies, label }: { ordered: Experiment[]; strategies: StrategyName[]; label: (e: Experiment) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const rows: { key: string; k: StrategyName; e: Experiment; s: Stats; first: boolean }[] = [];
  for (const k of strategies) {
    let first = true;
    for (const e of ordered) {
      const r = e.results.find((x) => x.strategy === k);
      if (!r) continue;
      rows.push({ key: `${k}-${e.id}`, k, e, s: r.stats, first });
      first = false;
    }
  }
  if (!rows.length) return null;
  const narrow = width < 560;
  const left = narrow ? 120 : 230;
  const right = 70;
  const rowH = 26;
  const top = 8;
  const gaps = rows.filter((r) => r.first).length - 1;
  const height = top + rows.length * rowH + gaps * 10 + 30;
  let lo = Math.min(0, ...rows.map((r) => r.s.edgePct - r.s.edgeSePct));
  let hi = Math.max(0, ...rows.map((r) => r.s.edgePct + r.s.edgeSePct));
  const pad = (hi - lo) * 0.06 || 0.1;
  lo -= pad;
  hi += pad;
  const ticks = niceTicks(lo, hi, narrow ? 3 : 6);
  lo = Math.min(lo, ticks[0]!);
  hi = Math.max(hi, ticks.at(-1)!);
  const digits = tickDigits(ticks);
  const plotW = Math.max(60, width - left - right);
  const x = (v: number) => left + ((v - lo) / (hi - lo)) * plotW;
  let yCursor = top;
  const placed = rows.map((r) => {
    if (r.first && r !== rows[0]) yCursor += 10;
    const y = yCursor + rowH / 2;
    yCursor += rowH;
    return { ...r, y };
  });
  const plotBottom = yCursor;
  const h = placed.find((p) => p.key === hover);

  return (
    <div className={ch.chart}>
      <div className={ch.head}>
        <div>
          <div className={ch.title}>Edge by experiment</div>
          <div className={ch.sub}>Player edge, % of initial bets · dot = estimate, bar = ± 1 SE · numbers are in the table above</div>
        </div>
      </div>
      <ul className={ch.legend}>
        {strategies.map((k) => (
          <li key={k}>
            <span className={ch.key} style={{ background: STRATEGY_COLOR[k] }} />
            {STRATEGY_INFO[k].name}
          </li>
        ))}
      </ul>
      <div ref={ref} className={ch.plotWrap}>
        <svg width={width} height={height} className={ch.svg} role="img" aria-label="Edge plus or minus one standard error for each strategy and experiment">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top} y2={plotBottom} className={ch.grid} />
              <text x={x(t)} y={plotBottom + 18} className={ch.xTick}>
                {t.toFixed(digits)}%
              </text>
            </g>
          ))}
          {placed.map((p) => (
            <g
              key={p.key}
              className={ch.hitRow}
              tabIndex={0}
              onPointerEnter={() => setHover(p.key)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(p.key)}
              onBlur={() => setHover(null)}
            >
              <rect x={0} y={p.y - rowH / 2} width={width} height={rowH} className={ch.hitBg} rx={4} />
              {p.first && p !== placed[0] && <line x1={0} x2={width} y1={p.y - rowH / 2 - 5} y2={p.y - rowH / 2 - 5} className={ch.groupRule} />}
              <text x={8} y={p.y} className={ch.dotRowLabel}>
                {label(p.e)}
                <tspan className={ch.dotRowSub}> {truncate(p.e.name, narrow ? 12 : 28)}</tspan>
              </text>
              <line x1={x(p.s.edgePct - p.s.edgeSePct)} x2={x(p.s.edgePct + p.s.edgeSePct)} y1={p.y} y2={p.y} stroke={STRATEGY_COLOR[p.k]} className={ch.whisker} />
              <circle cx={x(p.s.edgePct)} cy={p.y} r={5} fill={STRATEGY_COLOR[p.k]} className={ch.dot} />
              <text x={left + plotW + 8} y={p.y} className={ch.valueLabel}>
                {formatSigned(p.s.edgePct, 2)}%
              </text>
            </g>
          ))}
          {lo < 0 && hi > 0 && (
            <>
              <line x1={x(0)} x2={x(0)} y1={top} y2={plotBottom} className={ch.ref} pointerEvents="none" />
              <text x={x(0) + 4} y={top + 8} className={ch.refLabel}>
                break-even 0
              </text>
            </>
          )}
        </svg>
        {h && (
          <div className={ch.tip} style={{ left: Math.min(Math.max(8, x(h.s.edgePct) + 12), width - 230), top: Math.min(h.y + 12, height - 90) }}>
            <div className={ch.tipHead}>
              {label(h.e)} {h.e.name}
            </div>
            <div className={ch.tipRow}>
              <span className={ch.tipKey} style={{ background: STRATEGY_COLOR[h.k] }} />
              <strong>{formatSigned(h.s.edgePct)}%</strong>
              <span className={ch.tipSe}>± {h.s.edgeSePct.toFixed(3)}</span>
              <span className={ch.tipName}>{STRATEGY_INFO[h.k].name}</span>
            </div>
            <div className={ch.tipRow}>
              <strong>{formatSigned(h.s.evPer100, 2)}</strong>
              <span className={ch.tipName}>EV / 100 units</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
