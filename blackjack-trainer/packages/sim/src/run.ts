import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { EdgeModel, Rules } from '@bj/engine';
import { playChunk, type Job, type StrategyName } from './play';
import { mergeTallies, summarize, type Stats, type Tally } from './tally';

export interface SimConfig {
  rules: Rules;
  strategy: StrategyName;
  rounds: number;
  seed: number;
  sessionLength?: number;
  bankroll?: number;
  /**
   * The run is split into this many independently seeded chunks, merged in chunk order, so the result
   * depends only on the config and never on how many workers ran it.
   */
  chunks?: number;
  /** For the perfect strategy: the fitted exact-composition edge model. */
  edgeModel?: EdgeModel;
  /** Collect the sums for fitting the edge model (see calibrate.ts). */
  calibrate?: boolean;
}

/** A config with its defaults filled in. */
export type ResolvedConfig = Required<Omit<SimConfig, 'edgeModel' | 'calibrate'>> & Pick<SimConfig, 'edgeModel' | 'calibrate'>;

export interface RunOptions {
  /** Worker threads; 0 runs every chunk in this thread. Defaults to all cores but one. */
  workers?: number;
}

export interface SimResult {
  config: ResolvedConfig;
  stats: Stats;
  tally: Tally;
  seconds: number;
}

/** Distinct, well-spread 32-bit seed for chunk `i` of a run seeded with `seed`. */
export function chunkSeed(seed: number, i: number): number {
  return ((seed >>> 0) ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
}

export function planJobs(config: ResolvedConfig): Job[] {
  const per = Math.ceil(config.rounds / config.chunks);
  const jobs: Job[] = [];
  for (let i = 0, left = config.rounds; left > 0; i++, left -= per) {
    const job: Job = {
      rules: config.rules,
      strategy: config.strategy,
      rounds: Math.min(per, left),
      seed: chunkSeed(config.seed, i),
      sessionLength: config.sessionLength,
      bankroll: config.bankroll,
    };
    if (config.edgeModel) job.edgeModel = config.edgeModel;
    if (config.calibrate) job.calibrate = true;
    jobs.push(job);
  }
  return jobs;
}

export async function simulate(input: SimConfig, options: RunOptions = {}): Promise<SimResult> {
  const config: ResolvedConfig = { sessionLength: 10_000, bankroll: 1_000, chunks: 64, ...input };
  const jobs = planJobs(config);
  const workers = Math.min(jobs.length, options.workers ?? Math.max(1, availableParallelism() - 1));
  const started = Date.now();
  const tallies = workers === 0 ? jobs.map(playChunk) : await runPool(jobs, workers);
  const tally = mergeTallies(tallies);
  return {
    config,
    stats: summarize(tally, config.sessionLength, config.bankroll),
    tally,
    seconds: (Date.now() - started) / 1000,
  };
}

/** Hand jobs to a pool of worker threads; results come back in job order. */
async function runPool(jobs: readonly Job[], size: number): Promise<Tally[]> {
  const results: Tally[] = new Array<Tally>(jobs.length);
  let next = 0;
  const workerUrl = new URL('./worker.mjs', import.meta.url);

  const drive = (worker: Worker) =>
    new Promise<void>((resolve, reject) => {
      let current = -1;
      const send = () => {
        if (next >= jobs.length) {
          void worker.terminate().then(() => resolve());
          return;
        }
        current = next++;
        worker.postMessage(jobs.at(current));
      };
      worker.on('message', (tally: Tally) => {
        results[current] = tally;
        send();
      });
      worker.on('error', reject);
      send();
    });

  const pool = Array.from({ length: size }, () => new Worker(workerUrl));
  await Promise.all(pool.map(drive));
  return results;
}
