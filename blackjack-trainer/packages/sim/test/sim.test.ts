import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '@bj/engine';
import {
  RULE_EFFECTS,
  chunkSeed,
  compareRules,
  formatComparison,
  mergeTallies,
  planJobs,
  playChunk,
  simulate,
  summarize,
  tolerance,
  type Job,
} from '../src';

const job = (over: Partial<Job> = {}): Job => ({
  rules: DEFAULT_RULES,
  strategy: 'counter',
  rounds: 5_000,
  seed: 7,
  sessionLength: 1_000,
  bankroll: 100,
  ...over,
});

describe('summarize', () => {
  it('computes edge, EV, SD, N0 and risk of ruin from raw totals', () => {
    // 4 rounds of 1 unit with results +1, +1, -1, +1: mean 0.5, variance 0.75.
    const s = summarize(
      { rounds: 4, wagered: 4, net: 2, sumSquares: 4, drawdowns: [3, 1, 2, 10], ruinedSessions: 1 },
      100,
      10,
    );
    expect(s.edgePct).toBeCloseTo(50);
    expect(s.evPer100).toBeCloseTo(50);
    expect(s.sdPer100).toBeCloseTo(10 * Math.sqrt(0.75));
    expect(s.edgeSePct).toBeCloseTo((100 * Math.sqrt(0.75)) / 2);
    expect(s.n0).toBeCloseTo(0.75 / 0.25);
    expect(s.riskOfRuinPct).toBeCloseTo(100 * Math.exp((-2 * 0.5 * 10) / 0.75));
    expect(s.sessions).toBe(4);
    expect(s.sessionRuinPct).toBe(25);
    expect(s.drawdownMedian).toBe(2);
    expect(s.drawdownP95).toBe(10);
  });

  it('reports no N0 and certain ruin without an edge', () => {
    const s = summarize({ rounds: 2, wagered: 2, net: -1, sumSquares: 1, drawdowns: [], ruinedSessions: 0 }, 100, 10);
    expect(s.n0).toBeNull();
    expect(s.riskOfRuinPct).toBe(100);
  });

  it('merges tallies by summing totals and keeping every session', () => {
    const a = playChunk(job({ seed: 1 }));
    const b = playChunk(job({ seed: 2 }));
    const m = mergeTallies([a, b]);
    expect(m.rounds).toBe(10_000);
    expect(m.net).toBeCloseTo(a.net + b.net);
    expect(m.drawdowns).toEqual([...a.drawdowns, ...b.drawdowns]);
  });
});

describe('playChunk', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    expect(playChunk(job())).toEqual(playChunk(job()));
    expect(playChunk(job({ seed: 8 })).net).not.toBe(playChunk(job()).net);
  });

  it('records one drawdown per completed session', () => {
    expect(playChunk(job({ rounds: 5_500 })).drawdowns).toHaveLength(5);
  });

  it('flat bets exactly one unit; the ramp bets more on average', () => {
    expect(playChunk(job({ strategy: 'flat' })).wagered).toBe(5_000);
    expect(playChunk(job({ strategy: 'ramp' })).wagered).toBeGreaterThan(5_000);
  });

  it('marks a session ruined once it loses the bankroll', () => {
    const tiny = playChunk(job({ strategy: 'flat', bankroll: 1, rounds: 10_000 }));
    expect(tiny.ruinedSessions).toBe(10);
  });
});

describe('simulate', () => {
  it('splits rounds into independently seeded chunks', () => {
    const jobs = planJobs({ rules: DEFAULT_RULES, strategy: 'flat', rounds: 1_000, seed: 3, sessionLength: 100, bankroll: 10, chunks: 3 });
    expect(jobs.map((j) => j.rounds)).toEqual([334, 334, 332]);
    expect(new Set(jobs.map((j) => j.seed)).size).toBe(3);
    expect(jobs.at(1)!.seed).toBe(chunkSeed(3, 1));
  });

  it('gives the same result in one thread and across worker threads', async () => {
    const config = { rules: DEFAULT_RULES, strategy: 'counter' as const, rounds: 40_000, seed: 11, sessionLength: 1_000, chunks: 8 };
    const inline = await simulate(config, { workers: 0 });
    const pooled = await simulate(config, { workers: 3 });
    expect(pooled.tally).toEqual(inline.tally);
    expect(pooled.stats).toEqual(inline.stats);
  }, 60_000);
});

describe('rule comparison', () => {
  it('tolerance is three standard errors, never tighter than 0.05 points', () => {
    expect(tolerance(0.01)).toBe(0.05);
    expect(tolerance(0.1)).toBeCloseTo(0.3);
  });

  it('checks the flat-bet run against every published figure except the cut-card-affected ones', async () => {
    const rows = await compareRules({ strategy: 'flat', rounds: 2_000, seed: 1, workers: 0 });
    expect(rows.map((r) => r.name)).toEqual(['Default table', ...RULE_EFFECTS.map((e) => e.name)]);
    expect(rows.filter((r) => !r.checked).map((r) => r.name)).toEqual(['2 decks', '1 deck']);
    for (const r of rows.filter((r) => r.checked)) expect(typeof r.pass).toBe('boolean');
    const report = formatComparison(rows, 'flat', 2_000, 1);
    expect(report).toContain('| Blackjack pays 6:5 |');
    expect(report).toContain('not checked: published figure has no cut card');
  }, 60_000);

  it('reports EV, SD, N0 and risk of ruin for the counting strategy without checks', async () => {
    const rows = await compareRules({ strategy: 'counter', rounds: 2_000, seed: 1, workers: 0 });
    expect(rows.every((r) => r.pass === null && r.publishedPct === null)).toBe(true);
    expect(formatComparison(rows, 'counter', 2_000, 1)).toContain('Risk of ruin, 1,000 units');
  }, 60_000);
});
