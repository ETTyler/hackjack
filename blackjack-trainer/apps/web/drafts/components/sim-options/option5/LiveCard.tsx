'use client';

import { useEffect, useState } from 'react';
import {
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  type SessionState,
  type StepState,
} from '../../../lib/sim';
import { ConvergenceChart, type Series } from './ConvergenceChart';
import { StatsTable, type StatsRow } from './StatsTable';
import { fmtEv, fmtN0, fmtPct, hasSessions, shortRules, type Pending, type Rates } from './store';
import css from './notebook.module.css';

function stepIcon(st: StepState['status']) {
  return st === 'done' ? '✓' : st === 'running' ? '●' : st === 'stopped' ? '■' : st === 'error' ? '!' : '○';
}

/** Seconds left in the whole experiment: the running step's ETA plus queued steps at measured speeds. */
function overallEta(state: SessionState, rates: Rates): number | null {
  const s = state.settings;
  if (!s) return null;
  const cur = state.steps[state.current];
  if (!cur) return null;
  let eta = cur.progress?.etaSeconds ?? null;
  if (eta === null) return null;
  const w = Math.max(1, s.workers);
  for (const step of state.steps.slice(state.current + 1)) {
    const slow = step.kind === 'strategy' && STRATEGY_INFO[step.strategy].slow;
    eta += step.rounds / ((slow ? rates.slow : rates.fast) * w);
  }
  return eta;
}

export function LiveCard({ pending, state, onStop, rates }: { pending: Pending; state: SessionState; onStop: () => void; rates: Rates }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const steps = state.steps;
  const cur = steps[state.current];
  const p = cur?.progress;
  const elapsed = state.startedAt ? (now - state.startedAt) / 1000 : 0;
  const eta = overallEta(state, rates);
  const calibrating = cur?.kind === 'calibrate';
  const totalRounds = steps.reduce((a, s) => a + s.rounds, 0);
  const doneRounds = steps.reduce((a, s) => a + (s.status === 'done' ? s.rounds : s.progress?.roundsDone ?? 0), 0);
  const overall = totalRounds ? doneRounds / totalRounds : 0;

  const strategySteps = steps.filter((s) => s.kind === 'strategy');
  const series: Series[] = strategySteps
    .map((s) => ({ strategy: s.strategy, points: s.result?.history ?? s.progress?.history ?? [], live: s.status === 'running' }))
    .filter((s) => s.points.length > 0);
  const rows: StatsRow[] = strategySteps.map((s) => ({
    strategy: s.strategy,
    stats: s.result?.stats ?? s.progress?.stats ?? null,
    status: s.status,
    note: s.status === 'running' && s.progress ? `${Math.round(s.progress.fraction * 100)}%` : undefined,
  }));

  const live = !calibrating ? p?.stats : undefined;

  return (
    <article className={`${css.card} ${css.liveCard}`} aria-live="off" aria-label={`Running: ${pending.name}`}>
      <header className={css.liveHead}>
        <div className={css.liveTitle}>
          <span className={css.runDot} aria-hidden />
          <div>
            <h3 className={css.cardName}>{pending.name}</h3>
            <div className={css.cardMeta}>
              Running · {shortRules(pending.settings)} · {formatCompact(pending.settings.rounds)} rounds / strategy · seed {pending.settings.seed}
            </div>
            {pending.note && <p className={css.cardNote}>{pending.note}</p>}
          </div>
        </div>
        <div className={css.liveClock}>
          <div>
            <span className={css.clockLabel}>Elapsed</span>
            <span className={css.clockValue}>{formatDuration(elapsed)}</span>
          </div>
          <div>
            <span className={css.clockLabel}>Left ≈</span>
            <span className={css.clockValue}>{eta === null ? '…' : formatDuration(eta)}</span>
          </div>
          <button type="button" className={css.stopBtn} onClick={onStop}>
            ■ Stop
          </button>
        </div>
      </header>

      <div className={css.overallBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overall * 100)} aria-label="Whole experiment">
        <div style={{ width: `${overall * 100}%` }} />
      </div>

      <ol className={css.pipeline} aria-label="Steps">
        {steps.map((s, i) => {
          const frac = s.status === 'done' ? 1 : s.progress?.fraction ?? 0;
          const res = s.result;
          return (
            <li key={s.id} className={`${css.pStep} ${css[`p_${s.status}`] ?? ''}`}>
              <div className={css.pTop}>
                <span className={css.pIcon} aria-hidden>
                  {stepIcon(s.status)}
                </span>
                {s.kind === 'strategy' ? (
                  <span className={css.swatch} style={{ background: STRATEGY_COLOR[s.strategy] }} aria-hidden />
                ) : (
                  <span className={css.fitGlyph} aria-hidden>
                    ƒ
                  </span>
                )}
                <span className={css.pName}>
                  {i + 1}. {s.label}
                </span>
              </div>
              <div className={css.pBar}>
                <div style={{ width: `${frac * 100}%` }} />
              </div>
              <div className={css.pSub}>
                {s.status === 'running' && s.progress
                  ? `${formatCompact(s.progress.roundsDone)} / ${formatCompact(s.rounds)}`
                  : s.status === 'done' && res
                    ? `${formatDuration(res.seconds)} · ${formatCompact(res.stats.rounds / Math.max(res.seconds, 1e-3))}/s`
                    : s.status === 'queued'
                      ? `${formatCompact(s.rounds)} rounds${s.kind === 'strategy' && STRATEGY_INFO[s.strategy].slow ? ' · slow' : ''}`
                      : s.status}
              </div>
            </li>
          );
        })}
      </ol>

      {cur && p && (
        <div className={css.nowRow}>
          <div className={css.nowText}>
            <strong>
              Step {state.current + 1} of {steps.length}: {cur.label}
            </strong>
            {calibrating ? (
              <span>
                {' '}
                — flat-bet basic-strategy rounds, regressing each result on the cards left, to fit the exact-composition edge model perfect play bets from. The
                model is saved in this browser and reused next time.
              </span>
            ) : (
              <span> — {STRATEGY_INFO[cur.strategy].description}</span>
            )}
          </div>
          <dl className={css.nowStats}>
            <div>
              <dt>Rounds</dt>
              <dd>
                {formatInt(p.roundsDone)} <span className={css.dim}>/ {formatInt(p.roundsTotal)}</span>
              </dd>
            </div>
            <div>
              <dt>Speed</dt>
              <dd>{formatCompact(p.roundsPerSecond)} rounds/s</dd>
            </div>
            <div>
              <dt>Chunks</dt>
              <dd>
                {p.chunksDone} / {p.chunksTotal}
              </dd>
            </div>
            <div>
              <dt>Step ETA</dt>
              <dd>{p.etaSeconds === null ? '…' : formatDuration(p.etaSeconds)}</dd>
            </div>
          </dl>
        </div>
      )}

      {live && cur && (
        <div className={css.liveFigures}>
          <div className={css.hero}>
            <span className={css.heroLabel}>
              <span className={css.swatch} style={{ background: STRATEGY_COLOR[cur.strategy] }} aria-hidden /> {STRATEGY_INFO[cur.strategy].name} · live edge
            </span>
            <span className={css.heroValue}>
              {formatSigned(live.edgePct)}%<span className={css.heroSe}> ± {live.edgeSePct.toFixed(3)}</span>
            </span>
            <span className={css.heroHint}>{live.edgePct < 0 ? 'house edge (player loses)' : 'player edge'} · 1 SE</span>
          </div>
          <dl className={css.tiles}>
            <div>
              <dt>EV / 100 hands</dt>
              <dd>{fmtEv(live.evPer100)} u</dd>
            </div>
            <div>
              <dt>SD / 100</dt>
              <dd>{live.sdPer100.toFixed(1)} u</dd>
            </div>
            <div>
              <dt>Average bet</dt>
              <dd>{live.avgBet.toFixed(2)} u</dd>
            </div>
            <div>
              <dt>N0</dt>
              <dd>{fmtN0(live)}</dd>
            </div>
            <div>
              <dt>Risk of ruin</dt>
              <dd>{fmtPct(live.riskOfRuinPct)}</dd>
            </div>
            <div>
              <dt>Session ruin</dt>
              <dd>{hasSessions(live) ? fmtPct(live.sessionRuinPct) : '—'}</dd>
            </div>
            <div>
              <dt>Drawdown median / p95</dt>
              <dd>{hasSessions(live) ? `${live.drawdownMedian.toFixed(0)} / ${live.drawdownP95.toFixed(0)} u` : '—'}</dd>
            </div>
          </dl>
        </div>
      )}

      <div className={css.liveBody}>
        <ConvergenceChart series={series} xMax={pending.settings.rounds} title="Live convergence" />
        <StatsTable rows={rows} caption="Every strategy, live: running rows update as rounds come in" />
      </div>
    </article>
  );
}
