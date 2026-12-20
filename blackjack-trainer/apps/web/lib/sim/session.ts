/**
 * A simulation session: one or more strategies run one after another on the same rules and seed, as
 * `npm run perfect` does. If the perfect strategy is chosen and no edge model exists for the rules, the session
 * fits one first (a flat-bet calibration run). Framework-free, so it can be tested; `useSimulator` wraps it.
 */
import { DEFAULT_RULES, type Rules } from '@bj/engine';
import { fitEdgeModel, formatStrategies, type StrategyName } from '@bj/sim/browser';
import { findModel, saveModel, type StoredModel } from './models';
import { CancelledError, startRun, type Progress, type RunHandle, type RunResult } from './runner';
import { STRATEGY_INFO, STRATEGY_ORDER } from './strategies';
import type { WorkerFactory } from './protocol';

export interface SimSettings {
  rules: Rules;
  /** Strategies to run, in any order; they are run in STRATEGY_ORDER. */
  strategies: StrategyName[];
  /** Rounds per strategy. */
  rounds: number;
  seed: number;
  /** Bankroll in units, for risk of ruin and session ruin. */
  bankroll: number;
  /** Rounds per session, for drawdown and session ruin. */
  sessionLength: number;
  /** Web Workers to use. */
  workers: number;
  /** Rounds for fitting an edge model when the perfect strategy needs one and none exists for the rules. */
  fitRounds: number;
}

export const DEFAULT_SETTINGS: SimSettings = {
  rules: DEFAULT_RULES,
  strategies: ['flat', 'counter'],
  rounds: 1_000_000,
  seed: 2026,
  bankroll: 1_000,
  sessionLength: 10_000,
  workers: 3,
  fitRounds: 20_000_000,
};

/** Limits the settings inputs should respect; the engine rejects penetration outside (0, 1]. */
export const LIMITS = {
  rounds: { min: 1_000, max: 1_000_000_000 },
  penetration: { min: 0.25, max: 0.95 },
  decks: [1, 2, 4, 6, 8] as const,
  bankroll: { min: 10, max: 1_000_000 },
  sessionLength: { min: 100, max: 1_000_000 },
  fitRounds: { min: 1_000_000, max: 1_000_000_000 },
} as const;

export type StepKind = 'calibrate' | 'strategy';
export type StepStatus = 'queued' | 'running' | 'done' | 'stopped' | 'error';

export interface StepState {
  id: string;
  kind: StepKind;
  /** The strategy run by this step (for calibrate: the flat bet used to fit the model). */
  strategy: StrategyName;
  label: string;
  rounds: number;
  status: StepStatus;
  progress?: Progress;
  result?: RunResult;
  error?: string;
}

export type SessionStatus = 'idle' | 'running' | 'done' | 'stopped' | 'error';

export interface SessionState {
  status: SessionStatus;
  settings: SimSettings | null;
  steps: StepState[];
  /** Index into `steps` of the step running now, or -1. */
  current: number;
  /** The edge model used by the perfect strategy in this session, if any. */
  model: StoredModel | null;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

export const IDLE: SessionState = {
  status: 'idle',
  settings: null,
  steps: [],
  current: -1,
  model: null,
  error: null,
  startedAt: null,
  finishedAt: null,
};

/** The steps a session will run for these settings, before it starts. */
export function planSteps(settings: SimSettings): StepState[] {
  const chosen = STRATEGY_ORDER.filter((s) => settings.strategies.includes(s));
  const steps: StepState[] = [];
  if (chosen.includes('perfect') && !findModel(settings.rules)) {
    steps.push({ id: 'calibrate', kind: 'calibrate', strategy: 'flat', label: 'Fit edge model', rounds: settings.fitRounds, status: 'queued' });
  }
  for (const s of chosen) {
    steps.push({ id: s, kind: 'strategy', strategy: s, label: STRATEGY_INFO[s].name, rounds: settings.rounds, status: 'queued' });
  }
  return steps;
}

/** Finished strategy results of a session, in run order. */
export function sessionResults(state: SessionState): RunResult[] {
  return state.steps.filter((s) => s.kind === 'strategy' && s.result).map((s) => s.result!);
}

/** A Markdown report in the same format as `npm run perfect`, for copying into packages/sim/reports. */
export function sessionMarkdown(state: SessionState, title = 'Simulation results'): string {
  const results = sessionResults(state);
  return results.length ? formatStrategies(results, title) : '';
}

/** Runs a session, reporting each state change. Call `stop()` to end it early. */
export class Session {
  private state: SessionState = IDLE;
  private handle: RunHandle | null = null;
  private stopped = false;

  constructor(
    private readonly createWorker: WorkerFactory,
    private readonly onChange: (state: SessionState) => void,
  ) {}

  get snapshot(): SessionState {
    return this.state;
  }

  private set(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  private setStep(i: number, patch: Partial<StepState>) {
    const steps = this.state.steps.map((s, k) => (k === i ? { ...s, ...patch } : s));
    this.set({ steps });
  }

  async start(settings: SimSettings): Promise<SessionState> {
    if (this.state.status === 'running') throw new Error('A simulation is already running');
    if (settings.strategies.length === 0) throw new Error('Choose at least one strategy');
    this.stopped = false;
    this.set({ ...IDLE, status: 'running', settings, steps: planSteps(settings), model: findModel(settings.rules) ?? null, startedAt: Date.now() });

    for (let i = 0; i < this.state.steps.length; i++) {
      if (this.stopped) break;
      const step = this.state.steps[i]!;
      this.set({ current: i });
      this.setStep(i, { status: 'running' });
      const calibrate = step.kind === 'calibrate';
      const model = this.state.model?.model;
      this.handle = startRun(
        {
          rules: settings.rules,
          strategy: step.strategy,
          rounds: step.rounds,
          seed: settings.seed,
          sessionLength: settings.sessionLength,
          bankroll: settings.bankroll,
          ...(calibrate ? { calibrate: true } : {}),
          ...(step.strategy === 'perfect' && model ? { edgeModel: model } : {}),
        },
        { workers: settings.workers, createWorker: this.createWorker, onProgress: (progress) => this.setStep(i, { progress }) },
      );
      try {
        const result = await this.handle.result;
        this.setStep(i, { status: 'done', result });
        if (calibrate) {
          const t = result.tally;
          const mean = t.net / t.rounds;
          const fitted = fitEdgeModel(t.fit!, settings.rules.decks, t.sumSquares / t.rounds - mean * mean);
          this.set({ model: saveModel(settings.rules, fitted) });
        }
      } catch (err) {
        if (err instanceof CancelledError) {
          this.setStep(i, { status: 'stopped' });
          this.set({ status: 'stopped', current: -1, finishedAt: Date.now() });
          return this.state;
        }
        const message = err instanceof Error ? err.message : String(err);
        this.setStep(i, { status: 'error', error: message });
        this.set({ status: 'error', error: message, current: -1, finishedAt: Date.now() });
        return this.state;
      } finally {
        this.handle = null;
      }
    }
    this.set({ status: this.stopped ? 'stopped' : 'done', current: -1, finishedAt: Date.now() });
    return this.state;
  }

  stop(): void {
    this.stopped = true;
    this.handle?.cancel();
  }

  reset(): void {
    this.stop();
    this.set(IDLE);
  }
}
