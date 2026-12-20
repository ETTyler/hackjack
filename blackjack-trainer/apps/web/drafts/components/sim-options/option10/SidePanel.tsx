'use client';

import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  planSteps,
  type SessionState,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';
import { fmtN0, sideSummary, statsByStrategy } from './compare';
import { ConvergenceChart, type Series } from './ConvergenceChart';
import s from './ab.module.css';
import { SideBadge } from './VariableGrid';
import { estimateSeconds, toSettings, type Side, type Vars } from './vars';

interface Props {
  side: Side;
  state: SessionState;
  vars: Vars;
  other: Vars;
  strategies: StrategyName[];
  /** True while the other side is running and this one is queued after it. */
  waiting: boolean;
  yDomain: [number, number];
}

const STATUS_TEXT: Record<SessionState['status'], string> = {
  idle: 'Ready',
  running: 'Running',
  done: 'Done',
  stopped: 'Stopped',
  error: 'Error',
};

export function SidePanel({ side, state, vars, other, strategies, waiting, yDomain }: Props) {
  const idle = state.status === 'idle';
  const steps: StepState[] = idle ? (strategies.length ? planSteps(toSettings(vars, strategies)) : []) : state.steps;
  const cur = state.current >= 0 ? state.steps[state.current] : undefined;
  const p = cur?.progress;
  const statusText = waiting ? 'Queued after A' : STATUS_TEXT[state.status];
  const totalSeconds = state.startedAt ? ((state.finishedAt ?? Date.now()) - state.startedAt) / 1000 : 0;
  const etaAll = sideEta(state);
  const byStrat = statsByStrategy(state);
  const shownStrats = (Object.keys(byStrat) as StrategyName[]).filter((k) => byStrat[k]);
  const xMax = Math.max(vars.rounds, ...state.steps.filter((st) => st.kind === 'strategy').map((st) => st.rounds));
  const series: Series[] = state.steps
    .filter((st) => st.kind === 'strategy' && (st.result || st.progress))
    .map((st) => ({ strategy: st.strategy, points: (st.result?.history ?? st.progress?.history) || [], live: !st.result }));

  return (
    <section className={side === 'A' ? s.sideA : s.sideB} aria-label={`Config ${side}`}>
      <header className={s.sideHead}>
        <div className={s.sideTitle}>
          <SideBadge side={side} />
          <div>
            <h3 className={s.sideName}>Config {side}</h3>
            <div className={s.sideSummary}>{sideSummary(vars, other)}</div>
          </div>
        </div>
        <span className={`${s.pill} ${s['pill_' + (waiting ? 'waiting' : state.status)]}`}>{statusText}</span>
      </header>

      <ol className={s.pipeline} aria-label={`Steps for ${side}`}>
        {steps.length === 0 && <li className={s.muted}>Choose at least one strategy.</li>}
        {steps.map((st, i) => (
          <StepRow key={st.id} step={st} index={i} />
        ))}
      </ol>

      <div className={s.nowBox} aria-live="polite">
        {state.status === 'running' && cur && p ? (
          <>
            <div className={s.nowTop}>
              <span className={s.nowLabel}>
                {cur.kind === 'calibrate' ? 'Fitting the edge model' : `Running ${cur.label}`}
                <span className={s.muted}>
                  {' '}
                  · step {state.current + 1} of {state.steps.length}
                </span>
              </span>
              <span className={s.nowPct}>{(p.fraction * 100).toFixed(1)}%</span>
            </div>
            <Bar fraction={p.fraction} />
            <dl className={s.nowStats}>
              <div>
                <dt>Rounds</dt>
                <dd>
                  {formatCompact(p.roundsDone)} / {formatCompact(p.roundsTotal)}
                </dd>
              </div>
              <div>
                <dt>Speed</dt>
                <dd>{formatCompact(p.roundsPerSecond)}/s</dd>
              </div>
              <div>
                <dt>Step ETA</dt>
                <dd>{p.etaSeconds === null ? '…' : formatDuration(p.etaSeconds)}</dd>
              </div>
              <div>
                <dt>Side ETA</dt>
                <dd>{etaAll === null ? '…' : formatDuration(etaAll)}</dd>
              </div>
            </dl>
            {cur.kind === 'calibrate' && (
              <p className={s.note}>
                Perfect play needs an edge model for these exact rules and none exists yet, so a flat-bet calibration of{' '}
                {formatCompact(cur.rounds)} rounds runs first. The fitted model is saved in this browser for next time.
              </p>
            )}
          </>
        ) : idle ? (
          <p className={s.muted}>
            {waiting ? 'Starts when A finishes.' : strategies.length ? `Rough time on this machine: about ${formatDuration(estimateSeconds(vars, strategies))}.` : ''}
          </p>
        ) : (
          <p className={s.muted}>
            {STATUS_TEXT[state.status]} in {formatDuration(totalSeconds)}
            {state.error ? `: ${state.error}` : '.'}
          </p>
        )}
      </div>

      <div className={s.tableScroll}>
        <table className={s.table}>
          <caption className={s.caption}>Results {state.status === 'running' ? '(live)' : ''}</caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {shownStrats.map((k) => (
                <th scope="col" key={k}>
                  <span className={s.dot} style={{ background: STRATEGY_COLOR[k] }} />
                  {STRATEGY_INFO[k].name}
                  {byStrat[k]!.live && <span className={s.liveTag}>live</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownStrats.length === 0 ? (
              <tr>
                <td className={s.muted} colSpan={2}>
                  No results yet.
                </td>
              </tr>
            ) : (
              METRICS.map((m) => (
                <tr key={m.label} className={m.lead ? s.leadRow : undefined}>
                  <th scope="row">{m.label}</th>
                  {shownStrats.map((k) => (
                    <td key={k}>{m.value(byStrat[k]!.stats)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConvergenceChart title={`Edge % as rounds accumulate, ${side}`} series={series} xMax={xMax} yDomain={yDomain} />
    </section>
  );
}

type St = NonNullable<ReturnType<typeof statsByStrategy>[StrategyName]>['stats'];

const METRICS: { label: string; lead?: boolean; value: (x: St) => React.ReactNode }[] = [
  {
    label: 'Player edge %',
    lead: true,
    value: (x) => (
      <>
        {formatSigned(x.edgePct, 3)} <span className={s.se}>± {x.edgeSePct.toFixed(3)}</span>
      </>
    ),
  },
  { label: 'EV / 100 (units)', lead: true, value: (x) => formatSigned(x.evPer100, 2) },
  { label: 'SD / 100 (units)', value: (x) => x.sdPer100.toFixed(1) },
  { label: 'N0 (rounds)', value: (x) => fmtN0(x.n0) },
  { label: 'Risk of ruin', value: (x) => `${x.riskOfRuinPct.toFixed(2)}%` },
  { label: 'Session ruin', value: (x) => `${x.sessionRuinPct.toFixed(2)}%` },
  { label: 'Drawdown, median', value: (x) => x.drawdownMedian.toFixed(1) },
  { label: 'Drawdown, 95th pct', value: (x) => x.drawdownP95.toFixed(1) },
  { label: 'Average bet', value: (x) => x.avgBet.toFixed(2) },
  { label: 'Rounds', value: (x) => formatInt(x.rounds) },
];

function Bar({ fraction, thin }: { fraction: number; thin?: boolean }) {
  return (
    <div className={thin ? s.barThin : s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}>
      <div className={s.barFill} style={{ width: `${Math.min(100, fraction * 100)}%` }} />
    </div>
  );
}

function StepRow({ step, index }: { step: StepState; index: number }) {
  const p = step.progress;
  const frac = step.status === 'done' ? 1 : (p?.fraction ?? 0);
  const info = step.kind === 'strategy' ? STRATEGY_INFO[step.strategy] : null;
  return (
    <li className={`${s.step} ${s['step_' + step.status]}`}>
      <span className={s.stepNum} aria-hidden>
        {step.status === 'done' ? <Check /> : index + 1}
      </span>
      <div className={s.stepBody}>
        <div className={s.stepTop}>
          <span className={s.stepName}>
            {step.kind === 'strategy' && <span className={s.dot} style={{ background: STRATEGY_COLOR[step.strategy] }} />}
            {step.kind === 'calibrate' ? 'Fit edge model' : step.label}
            {info?.slow && <span className={s.slowTag}>exact · ~40× slower</span>}
          </span>
          <span className={s.stepMeta}>
            {step.status === 'running' && p ? `${formatCompact(p.roundsPerSecond)}/s` : step.status === 'done' && step.result ? formatDuration(step.result.seconds) : step.status}
          </span>
        </div>
        <Bar fraction={frac} thin />
        <div className={s.stepSub}>
          {formatCompact(p?.roundsDone ?? (step.status === 'done' ? step.rounds : 0))} / {formatCompact(step.rounds)} rounds
          {step.kind === 'calibrate' && ' · flat-bet calibration for perfect play'}
        </div>
      </div>
    </li>
  );
}

function Check() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/** ETA for the rest of this side: current step's ETA plus queued steps at measured speeds. */
function sideEta(state: SessionState): number | null {
  if (state.status !== 'running') return null;
  const cur = state.steps[state.current];
  if (!cur?.progress || cur.progress.etaSeconds === null) return null;
  const slowOf = (st: StepState) => st.kind === 'strategy' && STRATEGY_INFO[st.strategy].slow;
  let fast: number | null = null;
  let slow: number | null = null;
  for (const st of state.steps) {
    const rps = st.result ? st.result.stats.rounds / Math.max(1e-6, st.result.seconds) : st.progress?.roundsPerSecond;
    if (!rps || !Number.isFinite(rps)) continue;
    if (slowOf(st)) slow = rps;
    else fast = rps;
  }
  if (fast === null && slow !== null) fast = slow * 40;
  if (slow === null && fast !== null) slow = fast / 40;
  if (fast === null || slow === null) return null;
  let eta = cur.progress.etaSeconds;
  for (const st of state.steps.slice(state.current + 1)) eta += st.rounds / (slowOf(st) ? slow : fast);
  return eta;
}
