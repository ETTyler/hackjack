import { STRATEGY_ORDER, type Stats, type StepState, type StrategyName } from '../../../lib/sim';
import { isSlow } from './sweep';
import type { SweepRun } from './useSweep';

export interface Cell {
  valueIndex: number;
  strategy: StrategyName;
  jobIndex: number;
  step: StepState | null;
  status: StepState['status'];
  /** Final stats when done, live stats while running (null before any round is played). */
  stats: Stats | null;
  final: boolean;
}

export interface Grid {
  strategies: StrategyName[];
  /** cells[valueIndex][strategyIndex] */
  cells: Cell[][];
  /** The edge-model fit step of each sweep value, if it has one. */
  fits: (StepState | null)[];
  /** The cell running now, or null (also null while a fit runs). */
  running: Cell | null;
  /** The fit running now, with its sweep value index. */
  runningFit: { valueIndex: number; step: StepState } | null;
}

export function buildGrid(run: SweepRun): Grid {
  const lab = run.lab;
  const strategies = lab ? STRATEGY_ORDER.filter((s) => lab.strategies.includes(s)) : [];
  let running: Cell | null = null;
  let runningFit: Grid['runningFit'] = null;
  const fits: (StepState | null)[] = run.points.map(() => null);
  const cells = run.points.map((_, vi) =>
    strategies.map((strategy): Cell => {
      const group = isSlow(strategy) ? 'slow' : 'fast';
      const jobIndex = run.jobs.findIndex((j) => j.valueIndex === vi && j.group === group);
      const st = run.states[jobIndex] ?? null;
      const step = st?.steps.find((s) => s.kind === 'strategy' && s.strategy === strategy) ?? null;
      const fit = st?.steps.find((s) => s.kind === 'calibrate');
      if (fit) {
        fits[vi] = fit;
        if (fit.status === 'running') runningFit = { valueIndex: vi, step: fit };
      }
      const stats = step?.result?.stats ?? (step?.progress && step.progress.roundsDone > 0 ? step.progress.stats : null);
      const cell: Cell = { valueIndex: vi, strategy, jobIndex, step, status: step?.status ?? 'queued', stats, final: !!step?.result };
      if (step?.status === 'running') running = cell;
      return cell;
    }),
  );
  return { strategies, cells, fits, running, runningFit };
}

export const cellKey = (c: { valueIndex: number; strategy: StrategyName }) => `${c.valueIndex}:${c.strategy}`;
