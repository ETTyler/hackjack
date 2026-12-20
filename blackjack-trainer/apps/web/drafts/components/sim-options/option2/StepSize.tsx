'use client';

import { useCallback } from 'react';
import { LIMITS, STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, type SimSettings, type StepState } from '../../../lib/sim';
import { CountInput } from './controls';
import { DEFAULT_RATES, estimateStepSeconds, formatDuration, type Rates } from './helpers';
import s from './wizard.module.css';

export function PlanEstimate({ plan, workers, rates, compact }: { plan: StepState[]; workers: number; rates: Rates; compact?: boolean }) {
  const est = plan.map((p) => estimateStepSeconds(p, workers, rates));
  const total = est.reduce((a, b) => a + b, 0);
  const max = Math.max(...est, 1e-9);
  const measured = (Object.keys(rates) as (keyof Rates)[]).some((k) => rates[k] !== DEFAULT_RATES[k]);
  return (
    <div className={s.estimate}>
      <div className={s.estHead}>
        <span className={s.estLabel}>Estimated run time</span>
        <span className={s.estTotal}>{plan.length ? formatDuration(total) : '—'}</span>
      </div>
      <ol className={s.estList}>
        {plan.map((p, i) => (
          <li key={p.id}>
            <span className={s.estName}>
              <span className={s.swatch} style={{ background: p.kind === 'calibrate' ? 'var(--faint)' : STRATEGY_COLOR[p.strategy] }} aria-hidden />
              {p.label}
              {!compact && <span className={s.estRounds}> · {formatCompact(p.rounds)}</span>}
            </span>
            <span className={s.estBar} aria-hidden>
              <span style={{ width: `${Math.max(2, (est[i]! / max) * 100)}%` }} />
            </span>
            <span className={s.estTime}>{formatDuration(est[i]!)}</span>
          </li>
        ))}
      </ol>
      <p className={s.estNote}>
        {measured
          ? 'Based on the speed this browser measured on earlier runs, with '
          : 'Based on typical speeds (refined after your first run on this device), with '}
        {workers} worker{workers === 1 ? '' : 's'}. Other busy programs slow it down.
      </p>
    </div>
  );
}

export function StepSize({
  settings,
  onChange,
  plan,
  rates,
  maxWorkers,
  suggestedWorkers,
  perfectNeedsModel,
  onValid,
}: {
  settings: SimSettings;
  onChange: (patch: Partial<SimSettings>) => void;
  plan: StepState[];
  rates: Rates;
  maxWorkers: number;
  suggestedWorkers: number;
  perfectNeedsModel: boolean;
  onValid: (field: string, ok: boolean) => void;
}) {
  const sessions = Math.floor(settings.rounds / settings.sessionLength);
  const flatSe = (100 * 1.15) / Math.sqrt(settings.rounds);
  const v = {
    rounds: useCallback((ok: boolean) => onValid('rounds', ok), [onValid]),
    bankroll: useCallback((ok: boolean) => onValid('bankroll', ok), [onValid]),
    sessionLength: useCallback((ok: boolean) => onValid('sessionLength', ok), [onValid]),
    fitRounds: useCallback((ok: boolean) => onValid('fitRounds', ok), [onValid]),
  };
  const hasExact = settings.strategies.some((x) => STRATEGY_INFO[x].slow);

  return (
    <div className={s.stepBody}>
      <header className={s.stepIntro}>
        <h1>How big a run, and how big a bankroll?</h1>
        <p>
          More rounds shrink the error bars: four times the rounds halves the standard error. Bankroll and session length don&apos;t change
          the edge; they feed the risk figures (risk of ruin, session ruin and drawdowns).
        </p>
      </header>

      <div className={s.sizeLayout}>
        <div className={s.sizeFields}>
          <section className={s.fieldGroup}>
            <h2>Run size</h2>
            <CountInput
              label="Rounds per strategy"
              value={settings.rounds}
              min={LIMITS.rounds.min}
              max={LIMITS.rounds.max}
              presets={hasExact ? [20_000, 100_000, 1_000_000, 5_000_000] : [100_000, 1_000_000, 10_000_000, 100_000_000]}
              onChange={(rounds) => onChange({ rounds })}
              onValid={v.rounds}
              hint={
                <>
                  Flat-bet edge would be known to about ±{flatSe.toFixed(flatSe < 0.01 ? 4 : 3)}% (1 SE) at this size; bet ramps vary more.
                  {hasExact && ' Exact strategies run about 40× slower — keep their rounds modest.'}
                </>
              }
            />
            <div className={s.field}>
              <label className={s.fieldLabel} htmlFor="o2-workers">
                Workers <span className={s.fieldValue}>{settings.workers}</span>
              </label>
              <input
                id="o2-workers"
                type="range"
                className={s.range}
                min={1}
                max={maxWorkers}
                value={settings.workers}
                onChange={(e) => onChange({ workers: Number(e.target.value) })}
              />
              <p className={s.fieldHint}>
                Parallel simulators in this browser. Suggested for this machine: {suggestedWorkers} (all cores but one, so the page stays
                responsive). The worker count never changes the result, only the speed.
              </p>
            </div>
            <div className={s.field}>
              <label className={s.fieldLabel} htmlFor="o2-seed">
                Seed
              </label>
              <div className={s.inputRow}>
                <input
                  id="o2-seed"
                  className={s.input}
                  inputMode="numeric"
                  value={settings.seed}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/[^\d]/g, ''));
                    if (Number.isFinite(n)) onChange({ seed: n });
                  }}
                />
                <button type="button" className={s.ghostBtn} onClick={() => onChange({ seed: Math.floor(Math.random() * 1_000_000) })}>
                  New random seed
                </button>
              </div>
              <p className={s.fieldHint}>The same seed and settings reproduce the command-line report exactly.</p>
            </div>
          </section>

          <section className={s.fieldGroup}>
            <h2>Bankroll &amp; sessions</h2>
            <CountInput
              label="Bankroll"
              suffix="units"
              value={settings.bankroll}
              min={LIMITS.bankroll.min}
              max={LIMITS.bankroll.max}
              presets={[200, 500, 1_000, 5_000]}
              onChange={(bankroll) => onChange({ bankroll })}
              onValid={v.bankroll}
              hint="Units = minimum bets. Used for long-run risk of ruin and for session ruin."
            />
            <CountInput
              label="Session length"
              suffix="rounds"
              value={settings.sessionLength}
              min={LIMITS.sessionLength.min}
              max={LIMITS.sessionLength.max}
              presets={[1_000, 10_000, 100_000]}
              onChange={(sessionLength) => onChange({ sessionLength })}
              onValid={v.sessionLength}
              hint={
                sessions < 100 ? (
                  <span className={s.warnText}>
                    Only {formatInt(sessions)} session{sessions === 1 ? '' : 's'} of this length fit in the run, so session ruin and drawdown
                    figures will be rough. Aim for 100 or more.
                  </span>
                ) : (
                  `The run is cut into ${formatInt(sessions)} sessions for drawdown and session-ruin figures.`
                )
              }
            />
          </section>

          <section className={`${s.fieldGroup} ${perfectNeedsModel ? s.fieldGroupAlert : ''}`}>
            <h2>Edge model for perfect play</h2>
            <CountInput
              label="Edge-model fit rounds"
              value={settings.fitRounds}
              min={LIMITS.fitRounds.min}
              max={LIMITS.fitRounds.max}
              presets={[5_000_000, 20_000_000, 100_000_000]}
              onChange={(fitRounds) => onChange({ fitRounds })}
              onValid={v.fitRounds}
              hint={
                perfectNeedsModel
                  ? 'Perfect play sizes its bets from an edge model, and none exists yet for these rules. The run starts with a flat-bet calibration of this many rounds; the fitted model is saved in this browser for next time.'
                  : settings.strategies.includes('perfect')
                    ? 'An edge model already exists for these rules, so no calibration is needed and this setting is not used.'
                    : 'Only used when Perfect information is chosen and no edge model exists for the rules.'
              }
            />
          </section>
        </div>

        <aside className={s.sizeAside}>
          <PlanEstimate plan={plan} workers={settings.workers} rates={rates} />
        </aside>
      </div>
    </div>
  );
}
