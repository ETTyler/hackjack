/**
 * Monte Carlo simulator.
 *
 *   npm run sim -- [--strategy flat|ramp|counter] [--rounds 10M] [--seed N] [rule flags]
 *   npm run compare -- [--strategy …] [--rounds …] [--out report.md]
 *   npm run validate -- [--rounds …]      flat-bet comparison checked against published figures; exits 1 on a miss
 *   npm run calibrate -- [--rounds 20M] [rule flags]   fit the exact-composition edge model for these rules
 *   npm run perfect -- [--rounds 10M] [rule flags]     Hi-Lo against perfect information, side by side
 *
 * Rule flags: --decks N, --h17, --no-das, --surrender, --rsa, --no-resplit, --6to5, --penetration 0.75
 * Run flags:  --workers N (0 = this thread), --bankroll N (units), --session N (rounds)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RULES, type EdgeModel, type Rules } from '@bj/engine';
import { fitEdgeModel } from './calibrate';
import { compareRules } from './compare';
import { STRATEGIES, type StrategyName } from './play';
import { formatComparison, formatEdgeModel, formatRun, formatStrategies } from './report';
import { simulate } from './run';

const [command = 'run', ...args] = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const value = (flag: string): string | undefined => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

/** Accepts 1000000, 1e6, 500k, 10M. */
function count(text: string | undefined, fallback: number): number {
  if (text === undefined) return fallback;
  const m = /^(\d+(?:\.\d+)?(?:e\d+)?)([kKmM]?)$/.exec(text);
  if (!m) throw new Error(`not a count: ${text}`);
  const scale = { '': 1, k: 1e3, K: 1e3, m: 1e6, M: 1e6 }[m[2] ?? ''] ?? 1;
  return Math.round(Number(m[1]) * scale);
}

const strategy = (value('--strategy') ?? 'counter') as StrategyName;
if (!STRATEGIES.includes(strategy)) throw new Error(`--strategy must be one of ${STRATEGIES.join(', ')}`);
const seed = count(value('--seed'), 2026);
const workers = value('--workers') === undefined ? {} : { workers: count(value('--workers'), 0) };

const rulesFromFlags = (): Rules => ({
  ...DEFAULT_RULES,
  decks: count(value('--decks'), DEFAULT_RULES.decks),
  penetration: Number(value('--penetration') ?? DEFAULT_RULES.penetration),
  dealerHitsSoft17: has('--h17'),
  doubleAfterSplit: !has('--no-das'),
  surrender: has('--surrender') ? 'late' : 'none',
  resplitAces: has('--rsa'),
  resplit: has('--no-resplit') ? 'none' : DEFAULT_RULES.resplit,
  blackjackPayout: has('--6to5') ? 1.2 : 1.5,
});

const REPORTS = resolve(dirname(fileURLToPath(import.meta.url)), '../reports');
/** Edge models are fitted per rule set; this names the file for one. */
const modelPath = (r: Rules) =>
  resolve(
    REPORTS,
    `edge-model-${r.decks}d-${r.dealerHitsSoft17 ? 'h17' : 's17'}${r.doubleAfterSplit ? '' : '-nodas'}${r.surrender === 'late' ? '-ls' : ''}${r.resplitAces ? '-rsa' : ''}${r.resplit === 'none' ? '-noresplit' : ''}${r.blackjackPayout === 1.2 ? '-6to5' : ''}-pen${Math.round(r.penetration * 100)}.json`,
  );

async function main(): Promise<void> {
  if (command === 'calibrate') {
    const rules = rulesFromFlags();
    const rounds = count(value('--rounds'), 20_000_000);
    const result = await simulate({ rules, strategy: 'flat', rounds, seed, calibrate: true }, workers);
    const t = result.tally;
    const mean = t.net / t.rounds;
    const fitted = fitEdgeModel(t.fit!, rules.decks, t.sumSquares / t.rounds - mean * mean);
    mkdirSync(REPORTS, { recursive: true });
    writeFileSync(modelPath(rules), `${JSON.stringify({ rules, ...fitted }, null, 2)}\n`);
    console.log(formatEdgeModel(fitted, rules));
    console.error(`\nSaved ${modelPath(rules)} (${result.seconds.toFixed(0)}s)`);
    return;
  }

  if (command === 'perfect') {
    const rules = rulesFromFlags();
    const file = modelPath(rules);
    if (!existsSync(file)) throw new Error(`No edge model for these rules: run calibrate with the same flags first (${file})`);
    const edgeModel = (JSON.parse(readFileSync(file, 'utf8')) as { model: EdgeModel }).model;
    const rounds = count(value('--rounds'), 10_000_000);
    const results = [];
    for (const strategy of ['flat', 'counter', 'exact-flat', 'exact-play', 'perfect'] as const) {
      const r = await simulate({ rules, strategy, rounds, seed, edgeModel }, workers);
      process.stderr.write(`  done: ${strategy} (${r.seconds.toFixed(0)}s)\n`);
      results.push(r);
    }
    const report = formatStrategies(results, 'Hi-Lo against perfect information');
    console.log(report);
    const out = value('--out');
    if (out) writeFileSync(out, `${report}\n`);
    return;
  }

  if (command === 'run') {
    const rules = rulesFromFlags();
    const result = await simulate(
      {
        rules,
        strategy,
        seed,
        rounds: count(value('--rounds'), 10_000_000),
        sessionLength: count(value('--session'), 10_000),
        bankroll: count(value('--bankroll'), 1_000),
      },
      workers,
    );
    console.log(formatRun(result));
    return;
  }

  if (command === 'compare') {
    const rounds = count(value('--rounds'), 50_000_000);
    const rows = await compareRules({
      strategy,
      rounds,
      seed,
      ...workers,
      onRow: (row) => process.stderr.write(`  done: ${row.name}\n`),
    });
    const report = formatComparison(rows, strategy, rounds, seed);
    console.log(report);
    const out = value('--out');
    if (out) writeFileSync(out, `${report}\n`);
    if (has('--check')) {
      const failed = rows.filter((r) => r.pass === false);
      if (failed.length) {
        console.error(`\n${failed.length} check(s) failed: ${failed.map((r) => r.name).join(', ')}`);
        process.exit(1);
      }
      console.error(`\nAll ${rows.filter((r) => r.pass).length} checks passed.`);
    }
    return;
  }

  throw new Error(`unknown command "${command}" (use run, compare, calibrate or perfect)`);
}

await main();
