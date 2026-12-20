'use client';

import { useState, type CSSProperties } from 'react';
import { STRATEGY_COLOR, STRATEGY_INFO, formatSigned, type StrategyName } from '../../../lib/sim';
import { formatTick, gapOf, niceDomain, pos, ticks, type Gap, type GapMetric, type Lane } from './model';
import styles from './race.module.css';

interface Props {
  lanes: Lane[];
}

const VERDICT: Record<Gap['verdict'], { text: string; tone: 'good' | 'bad' | 'neutral' }> = {
  'clearly-better': { text: 'clearly better', tone: 'good' },
  'clearly-worse': { text: 'clearly worse', tone: 'bad' },
  'leaning-better': { text: 'probably better, not yet conclusive', tone: 'neutral' },
  'leaning-worse': { text: 'probably worse, not yet conclusive', tone: 'neutral' },
  noise: { text: 'within noise', tone: 'neutral' },
};

const PREFERRED_BASE: StrategyName[] = ['counter', 'flat', 'ramp', 'exact-play', 'exact-flat', 'perfect'];

export function GapPanel({ lanes }: Props) {
  const [metric, setMetric] = useState<GapMetric>('edge');
  const [base, setBase] = useState<StrategyName | 'all' | null>(null);
  const chosen = lanes.map((l) => l.strategy);
  const baseline = base === 'all' ? 'all' : base && chosen.includes(base) ? base : (PREFERRED_BASE.find((s) => chosen.includes(s)) ?? null);

  if (lanes.length < 2) {
    return (
      <section className={styles.panel}>
        <h2>Gap</h2>
        <p className={styles.muted}>Pick at least two strategies to see how far apart they are.</p>
      </section>
    );
  }

  const pairs: [Lane, Lane][] = [];
  if (baseline === 'all') {
    for (let i = 0; i < lanes.length; i++) for (let j = i + 1; j < lanes.length; j++) pairs.push([lanes[j]!, lanes[i]!]);
  } else {
    const b = lanes.find((l) => l.strategy === baseline)!;
    for (const l of lanes) if (l !== b) pairs.push([l, b]);
  }
  const gaps = pairs.map(([a, b]) => ({ a, b, g: gapOf(a, b, metric) }));
  const real = gaps.flatMap((x) => (x.g ? [x.g] : []));
  const domain = niceDomain(Math.min(0, ...real.map((g) => g.diff - 2 * g.se)), Math.max(0, ...real.map((g) => g.diff + 2 * g.se)), metric === 'edge' ? 0.2 : 1);
  const unit = metric === 'edge' ? ' pp' : 'u';
  const digits = metric === 'edge' ? 3 : 2;

  return (
    <section className={styles.panel} aria-labelledby="o4-gap-h">
      <div className={styles.panelHead}>
        <h2 id="o4-gap-h">Gap between strategies</h2>
        <div className={styles.panelControls}>
          <label className={styles.smallLabel}>
            Compare against
            <select className={styles.select} value={baseline ?? ''} onChange={(e) => setBase(e.target.value as StrategyName | 'all')}>
              {lanes.map((l) => (
                <option key={l.strategy} value={l.strategy}>
                  {STRATEGY_INFO[l.strategy].name}
                </option>
              ))}
              <option value="all">All pairs</option>
            </select>
          </label>
          <div className={styles.segmented} role="radiogroup" aria-label="Gap metric">
            <button type="button" role="radio" aria-checked={metric === 'edge'} className={metric === 'edge' ? styles.segOn : ''} onClick={() => setMetric('edge')}>
              Edge %
            </button>
            <button type="button" role="radio" aria-checked={metric === 'ev'} className={metric === 'ev' ? styles.segOn : ''} onClick={() => setMetric('ev')}>
              EV / 100
            </button>
          </div>
        </div>
      </div>
      <p className={styles.panelNote}>
        Difference = A − B {metric === 'edge' ? 'in percentage points of edge' : 'in units won per 100 hands'}, with combined SE = √(SE_A² + SE_B²) (runs treated as
        independent). |z| ≥ 2 is called clearly different; below 1 it is within noise.
      </p>

      <ul className={styles.gapList}>
        {gaps.map(({ a, b, g }) => (
          <li key={a.strategy + b.strategy} className={styles.gapRow}>
            <div className={styles.gapNames}>
              <span className={styles.swatch} style={{ background: STRATEGY_COLOR[a.strategy] }} aria-hidden />
              <strong>{STRATEGY_INFO[a.strategy].name}</strong>
              <span className={styles.muted}> − </span>
              <span className={styles.swatch} style={{ background: STRATEGY_COLOR[b.strategy] }} aria-hidden />
              <span>{STRATEGY_INFO[b.strategy].name}</span>
            </div>
            {g ? (
              <>
                <div className={styles.gapValue}>
                  <strong>
                    {formatSigned(g.diff, digits)}
                    {unit}
                  </strong>
                  <span className={styles.pm}>
                    {' '}
                    ± {g.se.toFixed(digits)} · z {formatSigned(g.z, 1)}
                  </span>
                </div>
                <div className={styles.gapTrack} aria-hidden>
                  {ticks(domain).map((t) => (
                    <span key={t} className={styles.grid} style={{ left: `${pos(domain, t)}%` }} />
                  ))}
                  <span className={styles.zero} style={{ left: `${pos(domain, 0)}%` }} />
                  <span
                    className={styles.w2}
                    style={{ left: `${pos(domain, g.diff - 2 * g.se)}%`, width: `${pos(domain, g.diff + 2 * g.se) - pos(domain, g.diff - 2 * g.se)}%`, '--c': 'var(--muted)' } as CSSProperties}
                  />
                  <span
                    className={styles.w1}
                    style={{ left: `${pos(domain, g.diff - g.se)}%`, width: `${pos(domain, g.diff + g.se) - pos(domain, g.diff - g.se)}%`, '--c': 'var(--text)' } as CSSProperties}
                  />
                  <span className={styles.dot} style={{ left: `${pos(domain, g.diff)}%`, '--c': 'var(--text)' } as CSSProperties} />
                </div>
                <div className={`${styles.verdict} ${styles['tone_' + VERDICT[g.verdict].tone]}`}>
                  {g.verdict === 'clearly-better' ? '▲ ' : g.verdict === 'clearly-worse' ? '▼ ' : ''}
                  {STRATEGY_INFO[a.strategy].name} is {VERDICT[g.verdict].text}
                  {g.provisional && <span className={styles.provisional}> · provisional, still running</span>}
                </div>
              </>
            ) : (
              <div className={styles.gapWaiting}>Waiting for both strategies to play some rounds.</div>
            )}
          </li>
        ))}
      </ul>
      {real.length > 0 && (
        <div className={styles.gapAxis} aria-hidden>
          {ticks(domain).map((t) => (
            <span key={t} className={styles.tick} style={{ left: `${pos(domain, t)}%` }}>
              {formatTick(t, domain.step)}
              {metric === 'edge' ? '' : 'u'}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
