import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '@bj/engine';
import { REFERENCE_VALUE, addToFit, emptyFit, fitEdgeModel, playChunk, simulate, solve, type Job } from '../src';

const job = (over: Partial<Job>): Job => ({
  rules: { ...DEFAULT_RULES, decks: 2 },
  strategy: 'exact-flat',
  rounds: 300,
  seed: 5,
  sessionLength: 100,
  bankroll: 100,
  ...over,
});

describe('least squares', () => {
  it('solves a small system', () => {
    expect(solve([2, 1, 1, 3], [3, 5]).map((v) => Number(v.toFixed(10)))).toEqual([0.8, 1.4]);
  });

  it('recovers known weights from noiseless data and centres them like effects of removal', () => {
    const truth = [-0.6, 0.4, 0.45, 0.55, 0.7, 0.45, 0.3, 0, -0.2, -0.5].map((w) => w / 100);
    const fit = emptyFit(10);
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    for (let n = 0; n < 2000; n++) {
      const f = Array.from({ length: 10 }, rand);
      const mean = f.reduce((s, x) => s + x, 0) / 10;
      const x = f.map((v) => v - mean); // features always sum to zero
      const y = -0.005 + x.reduce((s, xi, i) => s + truth[i]! * xi, 0);
      addToFit(fit, [1, ...x.filter((_, k) => k !== REFERENCE_VALUE)], x[0]!, y);
    }
    const { model } = fitEdgeModel(fit, 2, 1);
    expect(model.intercept).toBeCloseTo(-0.005, 8);
    // Shifted so 4 of each value and 16 tens sum to zero.
    const shift = truth.reduce((s, w, i) => s + w * (i === 9 ? 16 : 4), 0) / 52;
    model.weights.forEach((w, i) => expect(w).toBeCloseTo(truth[i]! - shift, 8));
  });
});

describe('exact strategies in the simulator', () => {
  it('plays exact rounds with a flat bet, deterministically', () => {
    const a = playChunk(job({}));
    expect(a.wagered).toBe(300);
    expect(playChunk(job({}))).toEqual(a);
  });

  it('collects fit sums only when calibrating', () => {
    expect(playChunk(job({ strategy: 'flat' })).fit).toBeUndefined();
    expect(playChunk(job({ strategy: 'flat', calibrate: true })).fit?.n).toBe(300);
  });

  it('needs an edge model for the perfect strategy, and bets from it', () => {
    expect(() => playChunk(job({ strategy: 'perfect' }))).toThrow('edge model');
    const edgeModel = { decks: 2, intercept: -0.005, weights: [-0.006, 0.004, 0.004, 0.006, 0.007, 0.005, 0.003, 0, -0.002, -0.005], tcIntercept: -0.005, tcSlope: 0.005, rounds: 1 };
    expect(playChunk(job({ strategy: 'perfect', edgeModel })).wagered).toBeGreaterThan(300);
  });

  it('passes the edge model and calibration through to worker threads', async () => {
    const config = { rules: { ...DEFAULT_RULES, decks: 2 }, strategy: 'flat' as const, rounds: 4000, seed: 3, chunks: 4, calibrate: true };
    const inline = await simulate(config, { workers: 0 });
    const pooled = await simulate(config, { workers: 2 });
    expect(pooled.tally.fit).toEqual(inline.tally.fit);
  }, 60_000);
});
