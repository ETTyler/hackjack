import type { EdgeModel, Rules } from '@bj/engine';
import type { Job, StrategyName } from './play';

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

export function resolveConfig(input: SimConfig): ResolvedConfig {
  return { sessionLength: 10_000, bankroll: 1_000, chunks: 64, ...input };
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
