/**
 * Monte Carlo simulator.
 *
 *   npm run sim -- [--strategy flat|ramp|counter] [--rounds 10M] [--seed N] [rule flags]
 *   npm run compare -- [--strategy …] [--rounds …] [--out report.md]
 *   npm run validate -- [--rounds …]      flat-bet comparison checked against published figures; exits 1 on a miss
 *
 * Rule flags: --decks N, --h17, --no-das, --surrender, --rsa, --no-resplit, --6to5, --penetration 0.75
 * Run flags:  --workers N (0 = this thread), --bankroll N (units), --session N (rounds)
 */
import { writeFileSync } from 'node:fs';
import { DEFAULT_RULES, type Rules } from '@bj/engine';
import { compareRules } from './compare';
import { STRATEGIES, type StrategyName } from './play';
import { formatComparison, formatRun } from './report';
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

async function main(): Promise<void> {
  if (command === 'run') {
    const rules: Rules = {
      ...DEFAULT_RULES,
      decks: count(value('--decks'), DEFAULT_RULES.decks),
      penetration: Number(value('--penetration') ?? DEFAULT_RULES.penetration),
      dealerHitsSoft17: has('--h17'),
      doubleAfterSplit: !has('--no-das'),
      surrender: has('--surrender') ? 'late' : 'none',
      resplitAces: has('--rsa'),
      resplit: has('--no-resplit') ? 'none' : DEFAULT_RULES.resplit,
      blackjackPayout: has('--6to5') ? 1.2 : 1.5,
    };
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

  throw new Error(`unknown command "${command}" (use run or compare)`);
}

await main();
