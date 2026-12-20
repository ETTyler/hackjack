import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { playChunk, type Job } from './play';
import { planJobs, resolveConfig, type ResolvedConfig, type SimConfig } from './plan';
import { mergeTallies, summarize, type Stats, type Tally } from './tally';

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

export async function simulate(input: SimConfig, options: RunOptions = {}): Promise<SimResult> {
  const config = resolveConfig(input);
  const jobs = planJobs(config);
  const workers = Math.min(jobs.length, options.workers ?? Math.max(1, availableParallelism() - 1));
  const started = Date.now();
  const tallies = workers === 0 ? jobs.map((job) => playChunk(job)) : await runPool(jobs, workers);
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
