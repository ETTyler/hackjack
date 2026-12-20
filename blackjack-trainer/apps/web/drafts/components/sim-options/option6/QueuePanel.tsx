'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatDuration, formatInt, formatSigned, type Stats, type StepState } from '../../../lib/sim';
import { cellKey, type Cell, type Grid } from './cells';
import { ConvergenceChart } from './ConvergenceChart';
import { SWEEP_VARS, modelStatus, type Totals } from './sweep';
import type { SweepRun } from './useSweep';
import css from './lab.module.css';

const STATUS_TEXT: Record<SweepRun['status'], string> = { idle: 'Ready', running: 'Running', done: 'Finished', stopped: 'Stopped', error: 'Error' };

// ── Overall status ────────────────────────────────────────────────────

export function StatusStrip({ run, grid, tot, now }: { run: SweepRun; grid: Grid; tot: Totals; now: number }) {
  const frac = tot.workTotal ? tot.workDone / tot.workTotal : 0;
  const elapsed = run.startedAt ? ((run.finishedAt ?? now) - run.startedAt) / 1000 : 0;
  const varName = run.lab ? SWEEP_VARS[run.lab.sweep.variable].name : '';
  const liveStep = grid.runningFit?.step ?? grid.running?.step ?? null;
  const rps = liveStep?.progress?.roundsPerSecond ?? 0;
  let doing = '';
  if (run.status === 'running') {
    if (grid.runningFit) doing = `Fitting edge model · ${varName} ${run.points[grid.runningFit.valueIndex]?.label}`;
    else if (grid.running) doing = `${varName} ${run.points[grid.running.valueIndex]?.label} · ${STRATEGY_INFO[grid.running.strategy].name}`;
    else doing = 'Starting…';
  }
  return (
    <div className={css.status} data-status={run.status}>
      <div className={css.statusTop}>
        <span className={`${css.pill} ${css[`pill_${run.status}`]}`}>{STATUS_TEXT[run.status]}</span>
        <span className={css.statusDoing}>
          {run.status === 'idle'
            ? 'Set the question above and run the sweep. Cells fill in below as each session finishes.'
            : run.status === 'running'
              ? doing
              : run.status === 'error'
                ? run.error
                : `${tot.cellsDone} of ${tot.cellsTotal} cells finished in ${formatDuration(elapsed)}`}
        </span>
      </div>
      {run.status !== 'idle' && (
        <>
          <div
            className={css.overall}
            role="progressbar"
            aria-valuenow={Math.round(frac * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Overall sweep progress"
          >
            <span style={{ width: `${(frac * 100).toFixed(2)}%` }} />
          </div>
          <dl className={css.statusFigures}>
            <div>
              <dt>Overall</dt>
              <dd>{(frac * 100).toFixed(1)}%</dd>
            </div>
            <div>
              <dt>Cells</dt>
              <dd>
                {tot.cellsDone} / {tot.cellsTotal}
              </dd>
            </div>
            <div>
              <dt>Session</dt>
              <dd>
                {Math.max(0, run.current) + (run.status === 'running' ? 1 : 0)} / {run.jobs.length}
              </dd>
            </div>
            <div>
              <dt>Elapsed</dt>
              <dd>{formatDuration(elapsed)}</dd>
            </div>
            <div>
              <dt>ETA</dt>
              <dd>{run.status === 'running' ? (elapsed > 1.5 ? formatDuration(tot.secondsLeft) : 'measuring…') : '—'}</dd>
            </div>
            <div>
              <dt>Speed</dt>
              <dd>{run.status === 'running' && rps ? `${formatCompact(rps)} rounds/s` : '—'}</dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}

// ── Queue grid: sweep value × strategy ────────────────────────────────

function stepFraction(s: StepState | null): number {
  if (!s) return 0;
  if (s.result) return 1;
  return s.progress ? s.progress.fraction : 0;
}

function CellButton({ cell, selected, onSelect }: { cell: Cell; selected: boolean; onSelect: () => void }) {
  const color = STRATEGY_COLOR[cell.strategy];
  const frac = stepFraction(cell.step);
  const s = cell.stats;
  const label =
    cell.status === 'queued'
      ? 'queued'
      : cell.status === 'stopped'
        ? 'stopped'
        : cell.status === 'error'
          ? 'error'
          : cell.status === 'running' && !s
            ? 'starting'
            : null;
  return (
    <button
      type="button"
      className={`${css.cell} ${selected ? css.cellSelected : ''} ${cell.status === 'running' ? css.cellRunning : ''}`}
      data-status={cell.status}
      onClick={onSelect}
      aria-label={`${STRATEGY_INFO[cell.strategy].name}: ${s ? `${formatSigned(s.edgePct, 3)}% ± ${s.edgeSePct.toFixed(3)}` : cell.status}`}
      style={{ ['--cell-color' as string]: color }}
    >
      <span className={css.cellFill} style={{ width: `${frac * 100}%`, background: color }} />
      {label ? (
        <span className={css.cellIdle}>{label}</span>
      ) : (
        <>
          <span className={css.cellEdge}>{formatSigned(s!.edgePct, 2)}%</span>
          <span className={css.cellSe}>
            ±{s!.edgeSePct.toFixed(2)}
            {cell.status === 'running' && <em> · {Math.round(frac * 100)}%</em>}
          </span>
        </>
      )}
    </button>
  );
}

export function QueueGrid({ run, grid, selected, onSelect }: { run: SweepRun; grid: Grid; selected: string | null; onSelect: (c: Cell) => void }) {
  if (!run.lab) return null;
  const lab = run.lab;
  const showFit = lab.strategies.includes('perfect');
  return (
    <div className={css.gridScroll}>
      <table className={css.queue}>
        <thead>
          <tr>
            <th scope="col">{SWEEP_VARS[lab.sweep.variable].name}</th>
            {showFit && (
              <th scope="col" title="Edge model for perfect play">
                Edge model
              </th>
            )}
            {grid.strategies.map((s) => (
              <th key={s} scope="col">
                <span className={css.swatchLine} style={{ background: STRATEGY_COLOR[s] }} />
                {STRATEGY_INFO[s].name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {run.points.map((p, vi) => {
            const fit = grid.fits[vi];
            const job = run.jobs.find((j) => j.valueIndex === vi && j.group === 'slow');
            const ms = job ? modelStatus(job.settings.rules) : 'missing';
            return (
              <tr key={p.key}>
                <th scope="row">{p.label}</th>
                {showFit && (
                  <td>
                    <FitBadge fit={fit} source={ms} />
                  </td>
                )}
                {grid.cells[vi]!.map((c) => (
                  <td key={c.strategy}>
                    <CellButton cell={c} selected={selected === cellKey(c)} onSelect={() => onSelect(c)} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FitBadge({ fit, source }: { fit: StepState | null | undefined; source: 'bundled' | 'browser' | 'missing' }) {
  if (fit) {
    const frac = stepFraction(fit);
    if (fit.status === 'running')
      return (
        <span className={`${css.fit} ${css.fitRunning}`}>
          <span className={css.fitBar}>
            <span style={{ width: `${frac * 100}%` }} />
          </span>
          fitting {Math.round(frac * 100)}%
        </span>
      );
    if (fit.status === 'done') return <span className={css.fit}>fitted here</span>;
    if (fit.status === 'queued') return <span className={`${css.fit} ${css.fitNeed}`}>fit queued</span>;
    return <span className={`${css.fit} ${css.fitNeed}`}>fit {fit.status}</span>;
  }
  return <span className={`${css.fit} ${source === 'missing' ? css.fitNeed : ''}`}>{source === 'bundled' ? 'bundled' : source === 'browser' ? 'saved' : 'fit needed'}</span>;
}

// ── Inspector: live or final stats of one cell ────────────────────────

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string | undefined; tone?: 'good' | 'bad' | undefined }) {
  return (
    <div className={css.tile}>
      <span className={css.tileLabel}>{label}</span>
      <span className={`${css.tileValue} ${tone ? css[tone] : ''}`}>{value}</span>
      {sub && <span className={css.tileSub}>{sub}</span>}
    </div>
  );
}

export function StatTiles({ s }: { s: Stats }) {
  const edgeTone = s.edgePct - s.edgeSePct > 0 ? 'good' : s.edgePct + s.edgeSePct < 0 ? 'bad' : undefined;
  return (
    <div className={css.tiles}>
      <Tile
        label="Player edge"
        value={`${formatSigned(s.edgePct, 3)}%`}
        sub={`± ${s.edgeSePct.toFixed(3)} (1 SE) · ${s.edgePct < 0 ? 'house edge' : 'player edge'}`}
        tone={edgeTone}
      />
      <Tile label="EV / 100 hands" value={`${formatSigned(s.evPer100, 2)} u`} />
      <Tile label="SD / 100 hands" value={`${s.sdPer100.toFixed(1)} u`} />
      <Tile label="N0" value={s.n0 === null ? 'no edge' : formatCompact(s.n0)} sub={s.n0 === null ? 'EV ≤ 0' : 'rounds to beat 1 SD'} />
      <Tile label="Risk of ruin" value={`${s.riskOfRuinPct.toFixed(s.riskOfRuinPct < 10 ? 2 : 1)}%`} sub={`${formatInt(s.bankroll)}u bankroll`} />
      <Tile label="Session ruin" value={`${s.sessionRuinPct.toFixed(2)}%`} sub={`${formatInt(s.sessions)} × ${formatCompact(s.sessionLength)} rounds`} />
      <Tile label="Drawdown, median" value={`${formatCompact(s.drawdownMedian)} u`} />
      <Tile label="Drawdown, 95th pct" value={`${formatCompact(s.drawdownP95)} u`} />
      <Tile label="Average bet" value={`${s.avgBet.toFixed(2)} u`} />
    </div>
  );
}

export function Inspector({ run, grid, cell, following, onFollow }: { run: SweepRun; grid: Grid; cell: Cell | null; following: boolean; onFollow: () => void }) {
  const varName = run.lab ? SWEEP_VARS[run.lab.sweep.variable].name : '';
  if (grid.runningFit && following) {
    const f = grid.runningFit.step;
    const p = f.progress;
    return (
      <div className={css.inspector}>
        <div className={css.inspHead}>
          <span className={`${css.pill} ${css.pill_fit}`}>Fitting edge model</span>
          <strong>
            {varName} {run.points[grid.runningFit.valueIndex]?.label}
          </strong>
        </div>
        <p className={css.help}>
          Perfect play needs an exact-composition edge model for these rules. This flat-bet calibration run fits one; it is saved in this browser and the perfect-play cell
          starts as soon as it finishes.
        </p>
        <CellProgress step={f} />
        {p && p.roundsDone > 0 && <p className={css.faint}>Flat-bet edge so far: {formatSigned(p.stats.edgePct, 3)}% ± {p.stats.edgeSePct.toFixed(3)}</p>}
      </div>
    );
  }
  if (!cell) {
    return (
      <div className={`${css.inspector} ${css.inspEmpty}`}>
        {run.status === 'idle' ? 'Live statistics of the running cell appear here. Click any cell in the grid to inspect it.' : 'Waiting for the first cell…'}
      </div>
    );
  }
  const info = STRATEGY_INFO[cell.strategy];
  const step = cell.step;
  return (
    <div className={css.inspector}>
      <div className={css.inspHead}>
        <span className={css.swatchLine} style={{ background: STRATEGY_COLOR[cell.strategy] }} />
        <strong>{info.name}</strong>
        <span className={css.muted}>
          at {varName.toLowerCase()} {run.points[cell.valueIndex]?.label}
        </span>
        <span className={`${css.pill} ${cell.status === 'running' ? css.pill_running : cell.final ? css.pill_done : css.pill_idle}`}>
          {cell.status === 'running' ? 'live' : cell.final ? 'final' : cell.status}
        </span>
        {!following && run.status === 'running' && (
          <button type="button" className={css.linkBtn} onClick={onFollow}>
            Follow running cell
          </button>
        )}
      </div>
      <p className={css.help}>
        {info.description} {info.slow && 'Exact strategy, about 40× slower.'}
      </p>
      {step && <CellProgress step={step} />}
      {cell.stats ? <StatTiles s={cell.stats} /> : <p className={css.faint}>No rounds played yet.</p>}
      {step?.progress && (
        <div className={css.conv}>
          <span className={css.tileLabel}>Convergence of the edge (± 1 SE band)</span>
          <ConvergenceChart history={step.result?.history ?? step.progress.history} color={STRATEGY_COLOR[cell.strategy]} name={info.name} />
        </div>
      )}
    </div>
  );
}

function CellProgress({ step }: { step: StepState }) {
  const p = step.progress;
  const frac = step.result ? 1 : (p?.fraction ?? 0);
  return (
    <div className={css.cellProgress}>
      <div className={css.overall}>
        <span style={{ width: `${frac * 100}%` }} />
      </div>
      <dl className={css.statusFigures}>
        <div>
          <dt>Rounds</dt>
          <dd>
            {formatCompact(step.result ? step.rounds : (p?.roundsDone ?? 0))} / {formatCompact(step.rounds)}
          </dd>
        </div>
        <div>
          <dt>Speed</dt>
          <dd>{p ? `${formatCompact(step.result ? step.rounds / Math.max(0.001, step.result.seconds) : p.roundsPerSecond)}/s` : '—'}</dd>
        </div>
        <div>
          <dt>{step.result ? 'Took' : 'ETA'}</dt>
          <dd>{step.result ? formatDuration(step.result.seconds) : p?.etaSeconds != null ? formatDuration(p.etaSeconds) : '—'}</dd>
        </div>
        <div>
          <dt>Chunks</dt>
          <dd>{p ? `${p.chunksDone} / ${p.chunksTotal}` : '—'}</dd>
        </div>
      </dl>
    </div>
  );
}
