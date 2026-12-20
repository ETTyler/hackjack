'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, formatSigned, type SessionState, type StepState } from '../../../lib/sim';
import { overall } from './derive';
import s from './lens.module.css';

const STATUS_TEXT: Record<StepState['status'], string> = { queued: 'Queued', running: 'Running', done: 'Done', stopped: 'Stopped', error: 'Error' };

function Spark({ step }: { step: StepState }) {
  const h = step.progress?.history ?? [];
  if (h.length < 2) return <div className={s.sparkEmpty}>Edge trace appears after a few updates</div>;
  const W = 240;
  const H = 56;
  const lo = Math.min(0, ...h.map((p) => p.edgePct - p.edgeSePct));
  const hi = Math.max(0, ...h.map((p) => p.edgePct + p.edgeSePct));
  const x = (i: number) => (i / (h.length - 1)) * W;
  const y = (v: number) => (hi === lo ? H / 2 : H - 4 - ((v - lo) / (hi - lo)) * (H - 8));
  const band = [...h.map((p, i) => `${x(i)},${y(p.edgePct + p.edgeSePct)}`), ...h.map((p, i) => `${x(h.length - 1 - i)},${y(h[h.length - 1 - i]!.edgePct - h[h.length - 1 - i]!.edgeSePct)}`)].join(' ');
  const line = h.map((p, i) => `${x(i)},${y(p.edgePct)}`).join(' ');
  const color = step.kind === 'calibrate' ? 'var(--muted)' : STRATEGY_COLOR[step.strategy];
  return (
    <svg className={s.spark} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Live player edge with ±1 SE band, converging as rounds accumulate">
      <polygon points={band} fill={color} opacity={0.12} />
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ProgressPanel({ state, now }: { state: SessionState; now: number }) {
  const { fraction, elapsed, eta } = overall(state, now);
  const cur = state.current >= 0 ? state.steps[state.current] : undefined;
  const p = cur?.progress;
  const statusWord =
    state.status === 'running' ? (cur?.kind === 'calibrate' ? 'Fitting edge model' : `Running ${cur?.label ?? ''}`) : { idle: 'Ready', done: 'Finished', stopped: 'Stopped', error: 'Error', running: '' }[state.status];

  return (
    <section className={`${s.card} ${s.progress}`} aria-live="polite">
      <div className={s.progressHead}>
        <div>
          <h2>Simulation status</h2>
          <div className={s.statusLine}>
            <span className={`${s.dot} ${s[`dot_${state.status}`]}`} aria-hidden />
            <strong>{statusWord}</strong>
            {state.status !== 'idle' && <span className={s.mutedText}>· {formatDuration(elapsed)} elapsed</span>}
            {eta != null && <span className={s.mutedText}>· about {formatDuration(eta)} left</span>}
          </div>
        </div>
        <div className={s.overallPct}>{state.status === 'idle' ? '—' : `${Math.floor(fraction * 100)}%`}</div>
      </div>
      <div className={s.track} role="progressbar" aria-label="Overall progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}>
        <div className={s.fill} style={{ width: `${fraction * 100}%` }} />
      </div>

      {state.steps.length > 0 ? (
        <ol className={s.pipeline}>
          {state.steps.map((st, i) => {
            const f = st.status === 'done' ? 1 : (st.progress?.fraction ?? 0);
            const color = st.kind === 'calibrate' ? 'var(--muted)' : STRATEGY_COLOR[st.strategy];
            return (
              <li key={st.id} className={`${s.stage} ${i === state.current ? s.stageNow : ''}`}>
                <div className={s.stageTop}>
                  <span className={s.stageIdx}>{i + 1}</span>
                  <span className={s.swatchSm} style={{ background: color }} aria-hidden />
                  <span className={s.stageName}>{st.label}</span>
                  {st.kind === 'strategy' && STRATEGY_INFO[st.strategy].slow && <span className={s.slowTag}>slow</span>}
                </div>
                <div className={s.stageBar}>
                  <div style={{ width: `${f * 100}%`, background: color }} />
                </div>
                <div className={s.stageMeta}>
                  <span>{STATUS_TEXT[st.status]}</span>
                  <span>
                    {formatCompact(st.progress?.roundsDone ?? (st.status === 'done' ? st.rounds : 0))} / {formatCompact(st.rounds)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={s.mutedText}>Choose strategies and press Run. Steps appear here: one per strategy, plus an edge-model fit first if perfect play needs one.</p>
      )}

      {cur && (
        <div className={s.nowRow}>
          <div className={s.nowStats}>
            <div className={s.kv}>
              <span>Step</span>
              <strong>{cur.kind === 'calibrate' ? 'Edge-model fit (flat-bet calibration)' : cur.label}</strong>
            </div>
            <div className={s.kv}>
              <span>Rounds</span>
              <strong>
                {formatInt(p?.roundsDone ?? 0)} / {formatInt(cur.rounds)}
              </strong>
            </div>
            <div className={s.kv}>
              <span>Speed</span>
              <strong>{p ? `${formatCompact(p.roundsPerSecond)} rounds/s` : 'starting…'}</strong>
            </div>
            <div className={s.kv}>
              <span>Step ETA</span>
              <strong>{p?.etaSeconds != null ? formatDuration(p.etaSeconds) : '—'}</strong>
            </div>
            <div className={s.kv}>
              <span>Chunks</span>
              <strong>{p ? `${p.chunksDone} / ${p.chunksTotal}` : '—'}</strong>
            </div>
            <div className={s.kv}>
              <span>Live edge</span>
              <strong>{p ? `${formatSigned(p.stats.edgePct)}% ± ${p.stats.edgeSePct.toFixed(3)}` : '—'}</strong>
            </div>
          </div>
          <div className={s.sparkWrap}>
            <span className={s.sparkLabel}>Live edge ± 1 SE · dashed = break-even</span>
            <Spark step={cur} />
          </div>
        </div>
      )}
      {state.status === 'error' && <p className={s.errorText}>Error: {state.error}</p>}
    </section>
  );
}
