'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, type SessionState, type StepState } from '../../../lib/sim';
import { fmtRate, overallProgress } from './util';
import css from './option1.module.css';

const STATUS_LABEL: Record<SessionState['status'], string> = {
  idle: 'Ready',
  running: 'Running',
  done: 'Complete',
  stopped: 'Stopped',
  error: 'Error',
};

function StepChip({ step, active }: { step: StepState; active: boolean }) {
  const frac = step.status === 'done' ? 1 : (step.progress?.fraction ?? 0);
  const color = step.kind === 'calibrate' ? 'var(--muted)' : STRATEGY_COLOR[step.strategy];
  const state =
    step.status === 'done'
      ? 'done'
      : step.status === 'running'
        ? `${(frac * 100).toFixed(frac < 0.1 ? 1 : 0)}%`
        : step.status === 'stopped'
          ? 'stopped'
          : step.status === 'error'
            ? 'error'
            : 'queued';
  return (
    <li className={`${css.step} ${active ? css.stepActive : ''} ${step.status === 'done' ? css.stepDone : ''}`} title={`${step.label}: ${formatInt(step.rounds)} rounds`}>
      <div className={css.stepTop}>
        <span className={step.kind === 'calibrate' ? css.colorKeyHollow : css.colorKey} style={{ background: step.kind === 'calibrate' ? undefined : color }} aria-hidden="true" />
        <span className={css.stepLabel}>{step.label}</span>
        <span className={css.stepState}>
          {step.status === 'done' && (
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
              <path d="M2 6.5 5 9l5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {state}
        </span>
      </div>
      <div className={css.stepTrack}>
        <div className={css.stepFill} style={{ width: `${frac * 100}%`, background: color }} />
      </div>
      <div className={css.stepMeta}>
        {formatCompact(step.progress?.roundsDone ?? (step.status === 'done' ? step.rounds : 0))} / {formatCompact(step.rounds)}
        {step.kind === 'strategy' && STRATEGY_INFO[step.strategy].slow ? ' · exact' : ''}
      </div>
    </li>
  );
}

export function StatusBar({ state, now }: { state: SessionState; now: number }) {
  const o = overallProgress(state, now);
  const cur = state.steps[state.current];
  const rps = cur?.progress?.roundsPerSecond;
  const running = state.status === 'running';

  return (
    <section className={css.statusBar} aria-label="Run status">
      <div className={css.statusTop}>
        <span className={`${css.pill} ${css[`pill_${state.status}`]}`} role="status">
          {running && <span className={css.pulse} aria-hidden="true" />}
          {STATUS_LABEL[state.status]}
        </span>
        <span className={css.statusNow}>
          {running && cur
            ? cur.kind === 'calibrate'
              ? 'Fitting the edge model for perfect play'
              : `Simulating ${cur.label}`
            : state.status === 'idle'
              ? 'Choose settings on the left and run.'
              : state.status === 'done'
                ? `Finished ${state.steps.length} step${state.steps.length === 1 ? '' : 's'}`
                : state.status === 'stopped'
                  ? 'Stopped early; finished steps are kept.'
                  : (state.error ?? 'Something went wrong')}
        </span>
        <dl className={css.statusMetrics}>
          <div>
            <dt>Overall</dt>
            <dd>{state.steps.length ? `${(o.fraction * 100).toFixed(1)}%` : '—'}</dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>{running && rps ? fmtRate(rps) : '—'}</dd>
          </div>
          <div>
            <dt>Elapsed</dt>
            <dd>{state.startedAt ? formatDuration(o.elapsed) : '—'}</dd>
          </div>
          <div>
            <dt>ETA</dt>
            <dd>{running ? (o.etaSeconds != null ? formatDuration(o.etaSeconds) : 'estimating…') : '—'}</dd>
          </div>
        </dl>
      </div>
      <div
        className={css.overallTrack}
        role="progressbar"
        aria-label="Overall progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(o.fraction * 100)}
      >
        <div className={`${css.overallFill} ${running ? css.overallFillLive : ''}`} style={{ width: `${o.fraction * 100}%` }} />
      </div>
      {state.steps.length > 0 && (
        <ol className={css.pipeline} aria-label="Steps">
          {state.steps.map((s, i) => (
            <StepChip key={s.id} step={s} active={i === state.current} />
          ))}
        </ol>
      )}
      {running && cur?.kind === 'calibrate' && (
        <p className={css.calibrateNote}>
          No edge model exists for these rules, so perfect play needs one first: a {formatInt(cur.rounds)}-round flat-bet run fits how the exact
          composition predicts the edge. It is saved in this browser and reused next time.
        </p>
      )}
    </section>
  );
}
