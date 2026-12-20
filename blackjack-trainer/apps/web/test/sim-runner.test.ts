import { DEFAULT_RULES } from '@bj/engine';
import { playChunk } from '@bj/sim/browser';
import { simulate } from '@bj/sim';
import { describe, expect, it } from 'vitest';
import type { WorkerFactory, WorkerLike, WorkerReply } from '../lib/sim/protocol';
import { CancelledError, startRun, type Progress } from '../lib/sim/runner';
import { planSteps, Session, sessionMarkdown, type SessionState } from '../lib/sim/session';
import { formatCompact, formatDuration, formatSigned, parseCount } from '../lib/sim/format';

/** Stands in for a Web Worker: plays the chunk on a later tick in this thread. */
const fakeWorkers: WorkerFactory = () => {
  let dead = false;
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    terminate: () => {
      dead = true;
    },
    postMessage: (req) => {
      setTimeout(() => {
        if (dead) return;
        const send = (data: WorkerReply) => w.onmessage?.({ data } as MessageEvent<WorkerReply>);
        const tally = playChunk(req.job, (t) => send({ type: 'progress', chunk: req.chunk, tally: structuredClone(t) }), req.every);
        send({ type: 'done', chunk: req.chunk, tally });
      }, 0);
    },
  };
  return w;
};

const config = { rules: DEFAULT_RULES, strategy: 'counter' as const, rounds: 40_000, seed: 7 };

describe('browser runner', () => {
  it('matches the CLI simulator exactly, whatever the worker count', async () => {
    const cli = await simulate(config, { workers: 0 });
    for (const workers of [1, 3]) {
      const run = await startRun(config, { workers, createWorker: fakeWorkers, every: 200 }).result;
      expect(run.tally.net).toBe(cli.tally.net);
      expect(run.tally.rounds).toBe(40_000);
      expect(run.stats.edgePct).toBe(cli.stats.edgePct);
    }
  });

  it('reports live progress that ends at the full run', async () => {
    const seen: Progress[] = [];
    await startRun(config, { workers: 2, createWorker: fakeWorkers, every: 100, throttleMs: 0, onProgress: (p) => seen.push(p) }).result;
    expect(seen.length).toBeGreaterThan(10);
    const rounds = seen.map((p) => p.roundsDone);
    expect([...rounds].sort((a, b) => a - b)).toEqual(rounds);
    expect(seen.at(-1)!.roundsDone).toBe(40_000);
    expect(seen.at(-1)!.fraction).toBe(1);
    expect(seen.at(-1)!.history.length).toBeGreaterThan(5);
  });

  it('stops when cancelled', async () => {
    const handle = startRun({ ...config, rounds: 1_000_000 }, { workers: 1, createWorker: fakeWorkers });
    handle.cancel();
    await expect(handle.result).rejects.toBeInstanceOf(CancelledError);
  });
});

describe('session', () => {
  const settings = { rules: DEFAULT_RULES, strategies: ['counter' as const, 'flat' as const], rounds: 20_000, seed: 1, bankroll: 1000, sessionLength: 1000, workers: 2, fitRounds: 1_000_000 };

  it('runs strategies in the standard order and builds a CLI-style report', async () => {
    const states: SessionState[] = [];
    const final = await new Session(fakeWorkers, (s) => states.push(s)).start(settings);
    expect(final.status).toBe('done');
    expect(final.steps.map((s) => s.strategy)).toEqual(['flat', 'counter']);
    expect(final.steps.every((s) => s.result?.stats.rounds === 20_000)).toBe(true);
    expect(sessionMarkdown(final)).toContain('| flat 1-unit bet, basic strategy |');
  });

  it('fits an edge model first when perfect play has none for the rules', () => {
    expect(planSteps({ ...settings, strategies: ['perfect'] }).map((s) => s.kind)).toEqual(['strategy']); // bundled 8-deck model
    const steps = planSteps({ ...settings, strategies: ['perfect'], rules: { ...DEFAULT_RULES, decks: 6 } });
    expect(steps.map((s) => s.kind)).toEqual(['calibrate', 'strategy']);
  });
});

describe('format', () => {
  it('formats and parses counts, signs and durations', () => {
    expect(formatCompact(10_000_000)).toBe('10M');
    expect(formatCompact(1_500)).toBe('1.5k');
    expect(formatSigned(-0.4)).toBe('−0.400');
    expect(formatSigned(0.375)).toBe('+0.375');
    expect(formatDuration(185)).toBe('3m 05s');
    expect(parseCount('10M')).toBe(10_000_000);
    expect(parseCount('1,000')).toBe(1000);
    expect(parseCount('abc')).toBeNull();
  });
});
