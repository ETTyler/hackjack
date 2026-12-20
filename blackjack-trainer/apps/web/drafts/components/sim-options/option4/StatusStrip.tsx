'use client';

import { STRATEGY_COLOR, formatCompact, formatDuration, type SessionState, type StepState } from '../../../lib/sim';
import styles from './race.module.css';

interface Props {
  state: SessionState;
  steps: StepState[];
  totalLeft: number | null;
  now: number;
}

/** The pipeline of steps (fit model → strategies) with overall timing and what is running now. */
export function StatusStrip({ state, steps, totalLeft, now }: Props) {
  const running = state.status === 'running';
  const cur = state.current >= 0 ? steps[state.current] : undefined;
  const p = cur?.progress;
  const elapsed = state.startedAt ? ((state.finishedAt ?? now) - state.startedAt) / 1000 : 0;
  const doneCount = steps.filter((s) => s.status === 'done').length;

  let headline: string;
  if (state.status === 'idle') headline = 'Ready. Lanes below show the plan; press Start race.';
  else if (running && cur) headline = `Step ${state.current + 1} of ${steps.length}: ${cur.kind === 'calibrate' ? 'fitting the edge model for perfect play' : cur.label}`;
  else if (state.status === 'done') headline = `Finished: ${doneCount} step${doneCount === 1 ? '' : 's'} in ${formatDuration(elapsed)}`;
  else if (state.status === 'stopped') headline = `Stopped after ${formatDuration(elapsed)}. Finished lanes keep their results; the stopped one shows partial numbers.`;
  else if (state.status === 'error') headline = `Error: ${state.error ?? 'unknown'}`;
  else headline = '';

  return (
    <section className={`${styles.status} ${state.status === 'error' ? styles.statusError : ''}`} aria-live="polite" aria-label="Run status">
      <div className={styles.statusTop}>
        <span className={styles.statusHead}>
          {running && <span className={styles.pulse} aria-hidden />}
          {headline}
        </span>
        <span className={styles.statusFigures}>
          {running && p && (
            <>
              <span>
                <span className={styles.statLabel}>Speed</span>
                {formatCompact(p.roundsPerSecond)} rounds/s
              </span>
              <span>
                <span className={styles.statLabel}>This step</span>
                {p.etaSeconds != null ? `${formatDuration(p.etaSeconds)} left` : 'measuring…'}
              </span>
            </>
          )}
          {running && (
            <span>
              <span className={styles.statLabel}>All steps</span>
              {totalLeft != null ? `≈ ${formatDuration(totalLeft)} left` : '…'}
            </span>
          )}
          {state.status !== 'idle' && (
            <span>
              <span className={styles.statLabel}>Elapsed</span>
              {formatDuration(elapsed)}
            </span>
          )}
        </span>
      </div>
      <ol className={styles.pipeline} aria-label="Steps">
        {steps.map((s, i) => {
          const frac = s.status === 'done' ? 1 : (s.progress?.fraction ?? 0);
          const color = s.kind === 'calibrate' ? 'var(--gold)' : STRATEGY_COLOR[s.strategy];
          return (
            <li key={s.id} className={`${styles.pipeStep} ${styles['pipe_' + s.status]}`} title={`${s.label}: ${s.status}`}>
              <span className={styles.pipeLabel}>
                <span className={styles.pipeNum}>{i + 1}</span>
                {s.kind === 'calibrate' ? 'Fit edge model' : s.label}
                <span className={styles.pipeState}>
                  {s.status === 'done' ? '✓' : s.status === 'running' ? `${Math.floor(frac * 100)}%` : s.status === 'stopped' ? 'stopped' : s.status === 'error' ? '!' : ''}
                </span>
              </span>
              <span className={styles.pipeBar}>
                <span style={{ width: `${frac * 100}%`, background: color }} />
              </span>
            </li>
          );
        })}
      </ol>
      {cur?.kind === 'calibrate' && running && (
        <p className={styles.calNote}>
          Perfect play sizes its bets from an exact-composition edge model, and there is none for these rules yet. This step plays {formatCompact(cur.rounds)} flat-bet
          rounds to fit one, then saves it in this browser so the next race with these rules skips it.
        </p>
      )}
    </section>
  );
}
