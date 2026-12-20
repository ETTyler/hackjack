'use client';

import { useEffect, useState } from 'react';
import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  formatCompact,
  formatInt,
  formatSigned,
  type SessionState,
  type Stats,
  type StepState,
} from '../../../lib/sim';
import { LineChart, ProgressRing, type LineSeries } from './charts';
import {
  aboutDuration,
  estimateStepSeconds,
  formatDuration,
  metricSe,
  metricValue,
  roundsOf,
  speedClass,
  stepVerb,
  type Metric,
  type Rates,
} from './helpers';
import { Segmented } from './controls';
import s from './wizard.module.css';

const CAL_COLOR = '#98a69e';

function stepColor(step: StepState) {
  return step.kind === 'calibrate' ? CAL_COLOR : STRATEGY_COLOR[step.strategy];
}

function stepStats(step: StepState): Stats | undefined {
  return step.result?.stats ?? step.progress?.stats;
}

/** Seconds left for the whole session: the running step's ETA plus estimates for the queued ones. */
function remainingSeconds(state: SessionState, rates: Rates): number | null {
  const settings = state.settings;
  if (!settings || state.current < 0) return null;
  const cur = state.steps[state.current]!;
  const curEta = cur.progress?.etaSeconds ?? null;
  if (curEta === null) return null;
  // Scale the queued estimates by how fast this machine is actually going right now.
  const live = cur.progress && cur.progress.roundsPerSecond > 0 ? cur.progress.roundsPerSecond / settings.workers : null;
  const adj: Rates = live ? { ...rates, [speedClass(cur)]: live } : rates;
  let rest = 0;
  for (let i = state.current + 1; i < state.steps.length; i++) rest += estimateStepSeconds(state.steps[i]!, settings.workers, adj);
  return curEta + rest;
}

export function StatusSentence({ state, rates }: { state: SessionState; rates: Rates }) {
  const cur = state.current >= 0 ? state.steps[state.current] : undefined;
  const strategies = state.steps.filter((x) => x.kind === 'strategy');
  const finished = strategies.filter((x) => x.status === 'done').length;
  if (state.status === 'running' && cur) {
    const p = cur.progress;
    const left = remainingSeconds(state, rates);
    return (
      <>
        <p className={s.sentence} aria-live="polite">
          {stepVerb(cur)}:{' '}
          {p ? (
            <>
              <strong>{roundsOf(p.roundsDone, p.roundsTotal)}</strong> rounds,{' '}
              {p.etaSeconds !== null ? <>{aboutDuration(p.etaSeconds)} left</> : <>measuring speed…</>}
            </>
          ) : (
            <>starting {state.settings?.workers ?? ''} workers…</>
          )}
          .
        </p>
        <p className={s.sentenceSub}>
          Step {state.current + 1} of {state.steps.length}
          {left !== null && state.current < state.steps.length - 1 && <> · whole run {aboutDuration(left)} left</>}
          {state.startedAt && <> · running for {formatDuration((Date.now() - state.startedAt) / 1000)}</>}
        </p>
      </>
    );
  }
  if (state.status === 'done')
    return (
      <p className={s.sentence}>
        All done: {strategies.length} {strategies.length === 1 ? 'strategy' : 'strategies'} played in{' '}
        {formatDuration(((state.finishedAt ?? 0) - (state.startedAt ?? 0)) / 1000)}.
      </p>
    );
  if (state.status === 'stopped')
    return (
      <p className={s.sentence}>
        Stopped. {finished} of {strategies.length} {strategies.length === 1 ? 'strategy' : 'strategies'} finished
        {finished ? '; their results are kept' : ''}.
      </p>
    );
  if (state.status === 'error') return <p className={`${s.sentence} ${s.bad}`}>The simulation failed: {state.error}</p>;
  return <p className={s.sentence}>Nothing is running.</p>;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={s.tile}>
      <span className={s.tileLabel}>{label}</span>
      <span className={s.tileValue}>{value}</span>
      {sub && <span className={s.tileSub}>{sub}</span>}
    </div>
  );
}

export function StatTiles({ stats, showRisk = true }: { stats: Stats; showRisk?: boolean }) {
  return (
    <div className={s.tiles}>
      <Tile label="SD per 100 hands" value={`${stats.sdPer100.toFixed(1)} u`} />
      <Tile label="Average bet" value={`${stats.avgBet.toFixed(2)} u`} />
      <Tile label="N0" value={stats.n0 === null ? '—' : formatCompact(stats.n0)} sub={stats.n0 === null ? 'only when EV > 0' : 'hands to beat 1 SD'} />
      {showRisk && (
        <>
          <Tile label="Risk of ruin" value={`${stats.riskOfRuinPct < 0.01 && stats.riskOfRuinPct > 0 ? '<0.01' : stats.riskOfRuinPct.toFixed(stats.riskOfRuinPct >= 10 ? 0 : 2)}%`} sub={`${formatInt(stats.bankroll)}-unit bankroll`} />
          <Tile label="Session ruin" value={`${stats.sessionRuinPct.toFixed(1)}%`} sub={`${formatInt(stats.sessions)} sessions`} />
          <Tile label="Drawdown" value={`${formatCompact(stats.drawdownMedian)} u`} sub={`median · 95th pct ${formatCompact(stats.drawdownP95)} u`} />
        </>
      )}
    </div>
  );
}

export function convergenceSeries(state: SessionState, metric: Metric): LineSeries[] {
  return state.steps
    .filter((st) => st.kind === 'strategy')
    .map((st) => {
      const history = st.result?.history ?? st.progress?.history ?? [];
      const live = st.status === 'running';
      return {
        id: st.id,
        label: st.label,
        color: STRATEGY_COLOR[st.strategy],
        band: live,
        live,
        points: history.map((h) =>
          metric === 'edge'
            ? { x: h.rounds, y: h.edgePct, se: h.edgeSePct }
            : { x: h.rounds, y: h.evPer100, se: (10 * h.sdPer100) / Math.sqrt(Math.max(1, h.rounds)) },
        ),
      };
    })
    .filter((x) => x.points.length > 0);
}

function lastWithStats(steps: StepState[]): number {
  for (let i = steps.length - 1; i >= 0; i--) if (stepStats(steps[i]!)) return i;
  return -1;
}

export function RunScreen({
  state,
  rates,
  onStop,
  onVerdict,
  onSetup,
}: {
  state: SessionState;
  rates: Rates;
  onStop: () => void;
  onVerdict: () => void;
  onSetup: () => void;
}) {
  const [metric, setMetric] = useState<Metric>('edge');
  const [, tick] = useState(0);
  const running = state.status === 'running';
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const settings = state.settings;
  if (!settings) return null;

  // The step in focus: the running one, else the last that has numbers.
  const focusIndex = state.current >= 0 ? state.current : lastWithStats(state.steps);
  const focus = focusIndex >= 0 ? state.steps[focusIndex] : undefined;
  const p = focus?.progress;
  const stats = focus ? stepStats(focus) : undefined;
  const fraction = focus?.status === 'done' ? 1 : (p?.fraction ?? 0);
  const color = focus ? stepColor(focus) : 'var(--accent)';
  const series = convergenceSeries(state, metric);
  const hasResults = state.steps.some((x) => x.kind === 'strategy' && x.result);

  return (
    <div className={s.stepBody}>
      <div className={s.runTop}>
        <div className={s.runTopText}>
          <StatusSentence state={state} rates={rates} />
        </div>
        <div className={s.runActions}>
          {running ? (
            <button type="button" className={s.stopBtn} onClick={onStop}>
              ■ Stop
            </button>
          ) : (
            <>
              <button type="button" className={s.ghostBtn} onClick={onSetup}>
                Back to setup
              </button>
              {hasResults && (
                <button type="button" className={s.primaryBtn} onClick={onVerdict}>
                  See the verdict →
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className={s.runStage}>
        <div className={s.ringCol}>
          <ProgressRing
            fraction={fraction}
            size={232}
            stroke={14}
            color={color}
            label={focus ? `${focus.label} progress` : 'Progress'}
          >
            <span className={s.ringPct}>{Math.floor(fraction * 100)}%</span>
            <span className={s.ringRounds}>{p ? `${formatCompact(p.roundsDone)} / ${formatCompact(p.roundsTotal)}` : focus ? `0 / ${formatCompact(focus.rounds)}` : ''}</span>
            <span className={s.ringName}>{focus?.label}</span>
          </ProgressRing>
          <div className={s.speedRow}>
            <span>
              <em>Speed</em> {p ? `${formatCompact(p.roundsPerSecond)}/s` : '—'}
            </span>
            <span>
              <em>Elapsed</em> {p ? formatDuration(p.seconds) : '—'}
            </span>
            <span>
              <em>ETA</em> {running && p?.etaSeconds != null ? formatDuration(p.etaSeconds) : focus?.status === 'done' ? 'done' : '—'}
            </span>
          </div>
          {focus && focus.kind === 'strategy' && STRATEGY_INFO[focus.strategy].slow && running && (
            <p className={s.slowNote}>Exact strategy: about 40× slower than counting, so this step takes longest.</p>
          )}
        </div>

        <div className={s.liveCol}>
          {focus && stats ? (
            <>
              <div className={s.liveHead}>
                <span className={s.swatchLg} style={{ background: color }} aria-hidden />
                <span>
                  {focus.kind === 'calibrate' ? 'Calibration run (flat bet) · fitting the edge model' : focus.label}
                  <span className={s.liveTag}>{focus.status === 'running' ? 'live' : focus.status === 'done' ? 'final' : focus.status === 'stopped' ? 'partial' : ''}</span>
                </span>
              </div>
              <div className={s.heroRow}>
                <div className={s.hero}>
                  <span className={s.heroLabel}>Player edge</span>
                  <span className={`${s.heroValue} ${stats.edgePct >= 0 ? s.good : s.bad}`}>{formatSigned(stats.edgePct, 3)}%</span>
                  <span className={s.heroSub}>
                    ± {stats.edgeSePct.toFixed(3)}% (1 SE) · {stats.edgePct < 0 ? 'house edge' : 'player advantage'}
                  </span>
                </div>
                <div className={s.hero}>
                  <span className={s.heroLabel}>EV per 100 hands</span>
                  <span className={`${s.heroValue2} ${stats.evPer100 >= 0 ? s.good : s.bad}`}>{formatSigned(stats.evPer100, 2)} u</span>
                  <span className={s.heroSub}>± {metricSe(stats, 'ev').toFixed(2)} u (1 SE)</span>
                </div>
              </div>
              <StatTiles stats={stats} />
            </>
          ) : (
            <p className={s.muted}>Waiting for the first numbers…</p>
          )}
        </div>
      </div>

      <ol className={s.chain} aria-label="Steps">
        {state.steps.map((st, i) => {
          const f = st.status === 'done' ? 1 : (st.progress?.fraction ?? 0);
          const sst = stepStats(st);
          return (
            <li key={st.id} className={`${s.chainItem} ${i === state.current ? s.chainNow : ''}`}>
              <ProgressRing fraction={f} size={48} stroke={5} color={stepColor(st)} label={`${st.label}: ${Math.round(f * 100)}%`}>
                <span className={s.chainIcon}>{st.status === 'done' ? '✓' : st.status === 'stopped' ? '■' : st.status === 'error' ? '!' : i + 1}</span>
              </ProgressRing>
              <span className={s.chainText}>
                <strong>{st.label}</strong>
                <span>
                  {st.status === 'queued'
                    ? `queued · ${formatCompact(st.rounds)} rounds`
                    : st.kind === 'calibrate'
                      ? st.status === 'done'
                        ? 'edge model fitted'
                        : `${st.status} · ${Math.floor(f * 100)}%`
                      : sst
                        ? `${formatSigned(metricValue(sst, 'edge'), 3)}% edge${st.status === 'running' ? ' so far' : st.status === 'stopped' ? ' (partial)' : ''}`
                        : st.status}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      <section className={s.card}>
        <div className={s.cardHead}>
          <div>
            <h2>How the numbers are settling</h2>
            <p className={s.cardSub}>
              Each line is a strategy&apos;s running result. Early swings are noise; the shaded band on the live line is ±1 SE and narrows as
              rounds pile up.
            </p>
          </div>
          <Segmented
            label="Chart metric"
            value={metric}
            options={[
              { value: 'edge', label: 'Edge %' },
              { value: 'ev', label: 'EV / 100' },
            ]}
            onChange={setMetric}
          />
        </div>
        {series.length ? (
          <LineChart
            series={series}
            xMax={settings.rounds}
            yLabel={metric === 'edge' ? 'player edge, %' : 'EV per 100 hands, units'}
            format={(v) => (metric === 'edge' ? `${formatSigned(v, 3)}%` : `${formatSigned(v, 2)} u`)}
            zeroLabel="Break-even 0"
          />
        ) : (
          <p className={s.muted}>{state.steps[0]?.kind === 'calibrate' && running ? 'The chart starts once the first strategy begins (after calibration).' : 'Waiting for data…'}</p>
        )}
      </section>
    </div>
  );
}
