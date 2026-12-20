/**
 * Runs one simulation in the browser on a pool of Web Workers. Chunks are planned, seeded and merged exactly as
 * in the CLI (`packages/sim/src/run.ts`), so the final result matches `npm run sim` for the same config, whatever
 * the number of workers. While it runs, it reports a live snapshot that merges finished chunks with the running
 * tallies of chunks still in play.
 */
import { mergeTallies, planJobs, resolveConfig, summarize, type ResolvedConfig, type SimConfig, type Stats, type Tally } from '@bj/sim/browser';
import type { WorkerFactory, WorkerLike, WorkerReply } from './protocol';

/** One point of the live history, for convergence charts. */
export interface HistoryPoint {
  rounds: number;
  seconds: number;
  edgePct: number;
  edgeSePct: number;
  evPer100: number;
  sdPer100: number;
}

export interface Progress {
  config: ResolvedConfig;
  roundsDone: number;
  roundsTotal: number;
  /** 0–1. */
  fraction: number;
  chunksDone: number;
  chunksTotal: number;
  seconds: number;
  roundsPerSecond: number;
  /** Estimated seconds left; null until there is enough to go on. */
  etaSeconds: number | null;
  /** Live figures from every round played so far. */
  stats: Stats;
  tally: Tally;
  history: HistoryPoint[];
}

export interface RunResult {
  config: ResolvedConfig;
  stats: Stats;
  tally: Tally;
  seconds: number;
  history: HistoryPoint[];
}

export interface RunOptions {
  workers: number;
  createWorker: WorkerFactory;
  onProgress?: (p: Progress) => void;
  /** Minimum milliseconds between progress reports (default 250). */
  throttleMs?: number;
  /** Rounds between worker progress messages (default 10,000). */
  every?: number;
  /** Clock in milliseconds; defaults to performance.now / Date.now. */
  now?: () => number;
}

export interface RunHandle {
  result: Promise<RunResult>;
  /** Stop the run: workers are terminated and `result` rejects with a CancelledError. */
  cancel(): void;
}

export class CancelledError extends Error {
  constructor() {
    super('Simulation stopped');
    this.name = 'CancelledError';
  }
}

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Default number of workers: all cores but one, at least one. */
export function defaultWorkers(): number {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  return Math.max(1, cores - 1);
}

export function startRun(input: SimConfig, options: RunOptions): RunHandle {
  const config = resolveConfig(input);
  const jobs = planJobs(config);
  const now = options.now ?? defaultNow;
  const throttle = options.throttleMs ?? 250;
  const every = options.every ?? 10_000;
  const started = now();
  const finished: (Tally | undefined)[] = new Array(jobs.length).fill(undefined);
  const running = new Map<number, Tally>();
  const history: HistoryPoint[] = [];
  const pool: WorkerLike[] = [];
  let next = 0;
  let done = 0;
  let lastReport = -Infinity;
  let stopped = false;
  let rejectRun: (e: Error) => void = () => {};

  const merged = (): Tally => {
    const parts: Tally[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const t = finished[i] ?? running.get(i);
      if (t) parts.push(t);
    }
    return mergeTallies(parts);
  };

  /** Rounds played so far, without merging tallies. */
  const roundsSoFar = () => {
    let n = 0;
    for (let i = 0; i < jobs.length; i++) n += (finished[i] ?? running.get(i))?.rounds ?? 0;
    return n;
  };
  // A history point is kept at least every 1% of the run, as well as at every report, so runs that finish
  // faster than the report throttle still have a convergence curve.
  const historyStep = Math.max(1, Math.floor(config.rounds / 100));
  const record = (tally: Tally, stats: Stats, seconds: number) => {
    if (tally.rounds <= 0) return;
    const last = history.at(-1);
    if (!last || last.rounds !== tally.rounds) {
      history.push({ rounds: tally.rounds, seconds, edgePct: stats.edgePct, edgeSePct: stats.edgeSePct, evPer100: stats.evPer100, sdPer100: stats.sdPer100 });
    }
  };

  const report = (force: boolean) => {
    const t = now();
    const onProgress = options.onProgress;
    if (!onProgress || (!force && t - lastReport < throttle)) {
      const last = history.at(-1)?.rounds ?? 0;
      if (roundsSoFar() - last >= historyStep) {
        const tally = merged();
        record(tally, summarize(tally, config.sessionLength, config.bankroll), (t - started) / 1000);
      }
      return;
    }
    lastReport = t;
    const tally = merged();
    const stats = summarize(tally, config.sessionLength, config.bankroll);
    const seconds = (t - started) / 1000;
    const roundsPerSecond = seconds > 0 ? tally.rounds / seconds : 0;
    record(tally, stats, seconds);
    const left = config.rounds - tally.rounds;
    onProgress({
      config,
      roundsDone: tally.rounds,
      roundsTotal: config.rounds,
      fraction: config.rounds ? tally.rounds / config.rounds : 1,
      chunksDone: done,
      chunksTotal: jobs.length,
      seconds,
      roundsPerSecond,
      etaSeconds: roundsPerSecond > 0 && seconds > 0.5 ? left / roundsPerSecond : null,
      stats,
      tally,
      history: [...history],
    });
  };

  const stopAll = () => {
    stopped = true;
    for (const w of pool) w.terminate();
  };

  const result = new Promise<RunResult>((resolve, reject) => {
    rejectRun = reject;
    if (jobs.length === 0) {
      reject(new Error('Nothing to simulate: rounds must be at least 1'));
      return;
    }
    const send = (w: WorkerLike) => {
      if (next >= jobs.length) return;
      const chunk = next++;
      w.postMessage({ chunk, job: jobs[chunk]!, every });
    };
    const onMessage = (w: WorkerLike) => (e: MessageEvent<WorkerReply>) => {
      if (stopped) return;
      const msg = e.data;
      if (msg.type === 'error') {
        stopAll();
        reject(new Error(msg.message));
        return;
      }
      if (msg.type === 'progress') {
        running.set(msg.chunk, msg.tally);
        report(false);
        return;
      }
      running.delete(msg.chunk);
      finished[msg.chunk] = msg.tally;
      done++;
      if (done === jobs.length) {
        stopAll();
        report(true);
        const tally = mergeTallies(finished as Tally[]);
        resolve({
          config,
          stats: summarize(tally, config.sessionLength, config.bankroll),
          tally,
          seconds: (now() - started) / 1000,
          history: [...history],
        });
        return;
      }
      report(false);
      send(w);
    };
    const size = Math.max(1, Math.min(options.workers, jobs.length));
    for (let i = 0; i < size; i++) {
      const w = options.createWorker();
      pool.push(w);
      w.onmessage = onMessage(w);
      w.onerror = (e) => {
        if (stopped) return;
        stopAll();
        reject(new Error(e.message || 'Simulator worker failed'));
      };
    }
    for (const w of pool) send(w);
  });

  return {
    result,
    cancel: () => {
      if (stopped) return;
      stopAll();
      rejectRun(new CancelledError());
    },
  };
}

/** Creates a real browser Web Worker running `worker.ts`. */
export function browserWorker(): WorkerLike {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;
}
