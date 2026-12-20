'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, type SessionState, type SimSettings, type StepState } from '../../../lib/sim';
import { ROUGH_RATE, roundsPerShoe } from './util';
import s from './casino.module.css';

interface Props {
  state: SessionState;
  steps: StepState[];
  settings: SimSettings;
  canDeal: boolean;
  onDeal: () => void;
  onStop: () => void;
  onReset: () => void;
}

const stepColor = (st: StepState) => (st.kind === 'calibrate' ? 'var(--gold)' : STRATEGY_COLOR[st.strategy]);
const isSlow = (st: StepState) => st.kind === 'strategy' && STRATEGY_INFO[st.strategy].slow;

/** Measured or rough rounds a second for a step that has not started yet. */
function rateFor(st: StepState, steps: StepState[], workers: number): number {
  const same = steps.filter((o) => o !== st && isSlow(o) === isSlow(st) && o.progress && o.progress.roundsPerSecond > 0);
  if (same.length) return same[same.length - 1]!.progress!.roundsPerSecond;
  return (isSlow(st) ? ROUGH_RATE.slow : ROUGH_RATE.fast) * Math.max(1, workers);
}

/** Seconds left for the whole session: the running step's ETA plus estimates for the queued steps. */
function totalLeft(steps: StepState[], workers: number): { seconds: number; rough: boolean } {
  let seconds = 0;
  let rough = false;
  for (const st of steps) {
    if (st.status === 'running') {
      if (st.progress?.etaSeconds != null) seconds += st.progress.etaSeconds;
      else rough = true;
    } else if (st.status === 'queued') {
      const measured = steps.some((o) => o !== st && isSlow(o) === isSlow(st) && o.progress && o.progress.roundsPerSecond > 0);
      if (!measured) rough = true;
      seconds += st.rounds / rateFor(st, steps, workers);
    }
  }
  return { seconds, rough };
}

/** The dealer's position: deal / stop, what is being dealt now, and the dealing-progress rail. */
export function DealerStation({ state, steps, settings, canDeal, onDeal, onStop, onReset }: Props) {
  const running = state.status === 'running';
  const current = state.current >= 0 ? state.steps[state.current] : undefined;
  const p = current?.progress;
  const perShoe = roundsPerShoe(settings.rules.decks, settings.rules.penetration);
  const roundsAll = state.steps.reduce((sum, st) => sum + (st.result?.stats.rounds ?? st.progress?.roundsDone ?? 0), 0);
  const elapsed = state.startedAt ? ((state.finishedAt ?? Date.now()) - state.startedAt) / 1000 : 0;
  const left = totalLeft(steps, settings.workers);

  let headline: string;
  let detail: string;
  switch (state.status) {
    case 'running':
      headline = current?.kind === 'calibrate' ? 'Fitting the edge model' : `Dealing to ${current?.label ?? ''}`;
      detail =
        current?.kind === 'calibrate'
          ? `Perfect play needs an edge model for these rules. A flat-bet calibration run of ${formatCompact(current.rounds)} rounds fits one first; it is saved in this browser for next time.`
          : `Seat ${state.steps.filter((x) => x.kind === 'strategy').indexOf(current!) + 1} of ${state.steps.filter((x) => x.kind === 'strategy').length}${current && isSlow(current) ? ' · exact strategy, about 40× slower per round' : ''}`;
      break;
    case 'done':
      headline = 'All seats settled';
      detail = `${formatInt(roundsAll)} rounds dealt in ${formatDuration(elapsed)}`;
      break;
    case 'stopped':
      headline = 'Stopped';
      detail = `You stopped the deal after ${formatDuration(elapsed)}. Finished seats keep their results.`;
      break;
    case 'error':
      headline = 'The deal failed';
      detail = state.error ?? 'Unknown error';
      break;
    default:
      headline = canDeal ? 'Table open' : 'Seat a strategy';
      detail = canDeal
        ? `${steps.filter((x) => x.kind === 'strategy').length} seat(s) × ${formatCompact(settings.rounds)} rounds. Rough time ${left.seconds < 1 ? 'under a second' : `≈ ${formatDuration(left.seconds)}`} on ${settings.workers} worker${settings.workers === 1 ? '' : 's'}.`
        : 'Tap an empty betting spot below to seat a strategy.';
  }

  return (
    <div className={s.dealer}>
      <div className={s.feltLabel}>Dealer</div>
      <div className={s.dealerCard} aria-live="polite">
        <div className={s.dealerHead}>
          <span className={`${s.statusLamp} ${s[`lamp_${state.status}`] ?? ''}`} aria-hidden />
          <span className={s.dealerHeadline}>{headline}</span>
        </div>
        <p className={s.dealerDetail}>{detail}</p>

        <dl className={s.dealerStats}>
          <div>
            <dt>Rounds this step</dt>
            <dd>{p ? `${formatCompact(p.roundsDone)} / ${formatCompact(p.roundsTotal)}` : '—'}</dd>
          </div>
          <div>
            <dt>Rounds a second</dt>
            <dd>{p && p.roundsPerSecond > 0 ? formatCompact(p.roundsPerSecond) : '—'}</dd>
          </div>
          <div>
            <dt>Step ETA</dt>
            <dd>{running ? (p?.etaSeconds != null ? formatDuration(p.etaSeconds) : 'estimating…') : '—'}</dd>
          </div>
          <div>
            <dt>{running ? 'Total left' : 'Elapsed'}</dt>
            <dd>{running ? `${left.rough ? '≈ ' : ''}${formatDuration(left.seconds)}` : state.startedAt ? formatDuration(elapsed) : '—'}</dd>
          </div>
          <div title={`Estimated from rounds played at about 5.4 cards a round with ${Math.round(settings.rules.penetration * 100)}% penetration`}>
            <dt>Shoes dealt (est.)</dt>
            <dd>{roundsAll ? `≈ ${formatCompact(roundsAll / perShoe)}` : '—'}</dd>
          </div>
          <div>
            <dt>Rounds dealt</dt>
            <dd>{roundsAll ? formatCompact(roundsAll) : '—'}</dd>
          </div>
        </dl>

        <div className={s.dealerButtons}>
          {running ? (
            <button type="button" className={s.stopBtn} onClick={onStop}>
              Stop the deal
            </button>
          ) : (
            <button type="button" className={s.dealBtn} onClick={onDeal} disabled={!canDeal}>
              {state.status === 'idle' ? 'Deal' : 'Deal again'}
            </button>
          )}
          {!running && state.status !== 'idle' && (
            <button type="button" className={s.ghostBtn} onClick={onReset}>
              Clear table
            </button>
          )}
        </div>
      </div>

      <ProgressRail steps={steps} />
    </div>
  );
}

/** One segment per step, filled as it is dealt; the running segment carries a moving dealer puck. */
function ProgressRail({ steps }: { steps: StepState[] }) {
  if (!steps.length) return null;
  return (
    <div className={s.rail} role="list" aria-label="Dealing progress">
      {steps.map((st) => {
        const frac = st.status === 'done' ? 1 : (st.progress?.fraction ?? 0);
        const pct = Math.round(frac * 100);
        const statusText =
          st.status === 'running' ? `${pct}%` : st.status === 'done' ? 'done' : st.status === 'stopped' ? `stopped ${pct}%` : st.status === 'error' ? 'error' : 'queued';
        return (
          <div key={st.id} className={`${s.railSeg} ${st.status === 'running' ? s.railSegLive : ''}`} role="listitem" aria-label={`${st.label}: ${statusText}`}>
            <div className={s.railTrack}>
              <div className={s.railFill} style={{ width: `${frac * 100}%`, background: stepColor(st) }} />
            </div>
            <div className={s.railLabel}>
              <span className={s.keyDot} style={{ background: stepColor(st) }} aria-hidden />
              <span className={s.railName}>{st.kind === 'calibrate' ? 'Edge model fit' : st.label}</span>
              <span className={s.railStatus}>{statusText}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
