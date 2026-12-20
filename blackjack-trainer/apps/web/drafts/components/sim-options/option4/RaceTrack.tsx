'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, formatSigned } from '../../../lib/sim';
import { AXIS_LIMIT, formatTick, pos, rankLanes, ticks, type Domain, type Lane } from './model';
import styles from './race.module.css';

interface Props {
  lanes: Lane[];
  domain: Domain;
  idle: boolean;
}

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

function statusLabel(l: Lane): string {
  switch (l.status) {
    case 'done':
      return 'final';
    case 'running':
      return 'live';
    case 'stopped':
      return 'stopped · partial';
    case 'error':
      return 'error';
    default:
      return 'queued';
  }
}

export function RaceTrack({ lanes, domain, idle }: Props) {
  const ranked = rankLanes(lanes);
  const rankOf = new Map(ranked.map((l, i) => [l.strategy, i]));
  const tickValues = ticks(domain);
  const zero = pos(domain, 0);
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ lane: Lane; x: number; y: number } | null>(null);

  const showTip = (lane: Lane, el: HTMLElement) => {
    const box = wrap.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!box) return;
    setTip({ lane, x: r.left - box.left + r.width / 2, y: r.top - box.top });
  };

  return (
    <div className={styles.race} ref={wrap}>
      {/* Shared edge axis, aligned with the track column of every lane. */}
      <div className={styles.axisRow} aria-hidden>
        <div className={styles.axisSpacer} />
        <div className={styles.axisTrack}>
          {tickValues.map((t) => (
            <span key={t} className={styles.tick} style={{ left: `${pos(domain, t)}%` }}>
              {formatTick(t, domain.step)}%
            </span>
          ))}
        </div>
        <div className={styles.axisSpacerRight}>
          <span>EV / 100</span>
          <span>N0</span>
          <span>Risk of ruin</span>
        </div>
      </div>

      <div className={styles.lanes} style={{ '--n': lanes.length } as CSSProperties} role="list" aria-label="Strategies ranked by current edge">
        {lanes.map((l) => {
          const rank = rankOf.get(l.strategy) ?? 0;
          const info = STRATEGY_INFO[l.strategy];
          const color = STRATEGY_COLOR[l.strategy];
          const s = l.stats;
          const e = s?.edgePct ?? 0;
          const se = s?.edgeSePct ?? 0;
          const clipped = s && (e - 2 * se < domain.min || e + 2 * se > domain.max);
          return (
            <div
              key={l.strategy}
              role="listitem"
              className={`${styles.lane} ${styles['lane_' + l.status]}`}
              style={{ '--rank': rank, '--c': color } as CSSProperties}
              tabIndex={0}
              aria-label={`${ordinal(rank + 1)}: ${info.name}, ${statusLabel(l)}${s ? `, edge ${formatSigned(e, 3)}% ± ${se.toFixed(3)}` : ''}`}
              onPointerEnter={(ev) => s && showTip(l, ev.currentTarget.querySelector(`.${styles.dot}`) ?? ev.currentTarget)}
              onPointerLeave={() => setTip(null)}
              onFocus={(ev) => s && showTip(l, ev.currentTarget.querySelector(`.${styles.dot}`) ?? ev.currentTarget)}
              onBlur={() => setTip(null)}
            >
              <div className={styles.laneLabel}>
                <span className={styles.rank}>{s ? ordinal(rank + 1) : '—'}</span>
                <span className={styles.laneName}>
                  <span className={styles.swatch} style={{ background: color }} aria-hidden />
                  <span title={info.description}>{info.name}</span>
                  {info.slow && (
                    <span className={styles.slowTag} title="Exact strategies are about 40 times slower than counting ones">
                      exact
                    </span>
                  )}
                </span>
                <span className={styles.laneEdge}>
                  {s ? (
                    <>
                      <strong>{formatSigned(e, 2)}%</strong>
                      <span className={styles.pm}> ± {se.toFixed(2)}</span>
                    </>
                  ) : (
                    <span className={styles.muted}>edge —</span>
                  )}
                </span>
                <span className={`${styles.badge} ${styles['badge_' + l.status]}`}>
                  {l.status === 'running' && <span className={styles.pulse} aria-hidden />}
                  {l.status === 'done' && (
                    <svg className={styles.lock} viewBox="0 0 12 12" aria-hidden>
                      <rect x="2" y="5.5" width="8" height="5.5" rx="1" fill="currentColor" />
                      <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    </svg>
                  )}
                  {statusLabel(l)}
                </span>
              </div>

              <div className={styles.track}>
                {tickValues.map((t) => (
                  <span key={t} className={styles.grid} style={{ left: `${pos(domain, t)}%` }} />
                ))}
                <span className={styles.zero} style={{ left: `${zero}%` }} />
                {s ? (
                  <>
                    <span className={styles.w2} style={{ left: `${pos(domain, e - 2 * se)}%`, width: `${pos(domain, e + 2 * se) - pos(domain, e - 2 * se)}%` }} />
                    <span className={styles.w1} style={{ left: `${pos(domain, e - se)}%`, width: `${pos(domain, e + se) - pos(domain, e - se)}%` }} />
                    <span className={styles.dot} style={{ left: `${pos(domain, e)}%` }} />
                    {clipped && <span className={styles.clipNote}>whisker runs off the axis (±{AXIS_LIMIT}% shown)</span>}
                  </>
                ) : (
                  <span className={styles.trackNote}>
                    {l.status === 'queued' && l.estimateSeconds != null
                      ? `${idle ? 'Will run' : 'Queued'} · ${formatCompact(l.roundsTotal)} rounds · est. ${formatDuration(l.estimateSeconds)}`
                      : l.status === 'running'
                        ? 'Warming up workers…'
                        : 'No rounds played'}
                  </span>
                )}
                <span className={styles.progress} aria-hidden>
                  <span style={{ width: `${(l.fraction * 100).toFixed(2)}%` }} />
                </span>
              </div>

              <div className={styles.laneStats}>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>EV/100</span>
                  {s ? `${formatSigned(s.evPer100, 2)}u` : '—'}
                </span>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>N0</span>
                  {s ? (s.n0 != null ? formatCompact(s.n0) : 'never') : '—'}
                </span>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>RoR</span>
                  {s ? `${s.riskOfRuinPct >= 99.95 ? '100' : s.riskOfRuinPct.toFixed(s.riskOfRuinPct < 1 ? 2 : 1)}%` : '—'}
                </span>
                <span className={styles.laneProgress}>
                  {l.status === 'running'
                    ? `${Math.floor(l.fraction * 100)}% · ${formatCompact(l.roundsPerSecond)}/s · ${l.etaSeconds != null ? formatDuration(l.etaSeconds) + ' left' : '…'}`
                    : l.status === 'done'
                      ? `${formatCompact(l.roundsTotal)} rounds in ${formatDuration(l.seconds)}`
                      : l.status === 'stopped'
                        ? `${formatInt(s?.rounds ?? 0)} of ${formatCompact(l.roundsTotal)} rounds`
                        : `${formatCompact(l.roundsTotal)} rounds`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.axisFoot} aria-hidden>
        <div className={styles.axisSpacer} />
        <div className={styles.axisFootTrack}>
          <span>← house edge</span>
          <span className={styles.zeroLabel} style={{ left: `${zero}%` }}>
            break-even 0%
          </span>
          <span>player edge →</span>
        </div>
        <div className={styles.axisSpacerRight}>
          <span className={styles.keyItem}>
            <span className={styles.keyDot} /> edge
          </span>
          <span className={styles.keyItem}>
            <span className={styles.keyW1} /> ±1 SE
          </span>
          <span className={styles.keyItem}>
            <span className={styles.keyW2} /> ±2 SE
          </span>
        </div>
      </div>

      {tip && tip.lane.stats && (
        <div className={styles.tooltip} style={{ left: tip.x, top: tip.y }} role="tooltip">
          <div className={styles.tipValue}>
            {formatSigned(tip.lane.stats.edgePct, 3)}% <span className={styles.pm}>± {tip.lane.stats.edgeSePct.toFixed(3)}</span>
          </div>
          <div className={styles.tipName}>
            <span className={styles.lineKey} style={{ background: STRATEGY_COLOR[tip.lane.strategy] }} />
            {STRATEGY_INFO[tip.lane.strategy].name} · {statusLabel(tip.lane)}
          </div>
          <div className={styles.tipRow}>
            95% range {formatSigned(tip.lane.stats.edgePct - 1.96 * tip.lane.stats.edgeSePct, 2)} to {formatSigned(tip.lane.stats.edgePct + 1.96 * tip.lane.stats.edgeSePct, 2)}%
          </div>
          <div className={styles.tipRow}>
            {formatInt(tip.lane.stats.rounds)} rounds · avg bet {tip.lane.stats.avgBet.toFixed(2)}u
          </div>
          <div className={styles.tipRow}>{STRATEGY_INFO[tip.lane.strategy].description}</div>
        </div>
      )}
    </div>
  );
}

