'use client';

import { useMemo, useState } from 'react';
import { STRATEGY_INFO } from '../../../lib/sim';
import css from './lab.module.css';
import { Conditions, QuestionBar } from './Controls';
import { buildGrid, cellKey, type Cell } from './cells';
import { Inspector, QueueGrid, StatusStrip } from './QueuePanel';
import { EdgeSweepCard, GapCard, ResultsCard } from './Results';
import { DEFAULT_LAB, buildJobs, estimateSeconds, measureRates, sweepPoints, totals, type LabSettings } from './sweep';
import { useSweep } from './useSweep';

export function ParameterSweep() {
  const [lab, setLab] = useState<LabSettings>(DEFAULT_LAB);
  const { run, start, stop, reset } = useSweep();
  const [selected, setSelected] = useState<string | null>(null);
  const [following, setFollowing] = useState(true);
  const running = run.status === 'running';
  const active = run.status === 'idle' ? null : run;

  const points = useMemo(() => sweepPoints(lab.sweep), [lab.sweep]);
  const jobs = useMemo(() => buildJobs(lab, points), [lab, points]);
  const estimate = useMemo(() => estimateSeconds(jobs, lab.workers), [jobs, lab.workers]);
  const grid = useMemo(() => buildGrid(run), [run]);
  const tot = useMemo(
    () => totals(run.jobs, run.states, measureRates(run.states), run.lab?.workers ?? lab.workers),
    [run.jobs, run.states, run.lab, lab.workers],
  );
  const problems: string[] = [];
  if (!lab.strategies.length) problems.push('Pick at least one strategy.');
  if (points.length < 2) problems.push('The sweep needs at least two values.');

  const selCell: Cell | null =
    (selected && grid.cells.flat().find((c) => cellKey(c) === selected)) || (following ? grid.running : null);

  const onRun = () => {
    setSelected(null);
    setFollowing(true);
    void start(lab);
  };
  const cells = points.length * lab.strategies.length;
  void STRATEGY_INFO;

  return (
    <main className={css.page}>
      <h1>Parameter sweep</h1>
      <QuestionBar
        lab={lab}
        setLab={setLab}
        disabled={running}
        points={points}
        estimate={estimate}
        cells={cells}
        sessions={jobs.length}
        workers={lab.workers}
        onRun={onRun}
        onStop={stop}
        running={running}
        problems={problems}
      />
      <Conditions lab={lab} setLab={setLab} disabled={running} maxWorkers={8} />
      {active && (
        <>
          <StatusStrip run={run} grid={grid} tot={tot} now={Date.now()} />
          <div className={css.queue}>
            <section className={css.card}>
              <QueueGrid
                run={run}
                grid={grid}
                selected={selected}
                onSelect={(c) => {
                  setSelected(cellKey(c));
                  setFollowing(false);
                }}
              />
            </section>
            <section className={css.card}>
              <Inspector run={run} grid={grid} cell={selCell} following={following} onFollow={() => { setFollowing(true); setSelected(null); }} />
            </section>
          </div>
          {run.error && <p className={css.problem}>{run.error}</p>}
          <EdgeSweepCard run={run} grid={grid} />
          <GapCard run={run} grid={grid} />
          {!running && <ResultsCard run={run} grid={grid} />}
          {!running && (
            <button type="button" className={css.btnGhost} onClick={reset}>
              Clear results
            </button>
          )}
        </>
      )}
    </main>
  );
}
