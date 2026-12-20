/**
 * The command line of the mission-control console: SimSettings ⇄ `--flag value` text, plus the equivalent
 * `npm run …` commands for the CLI in packages/sim.
 */
import { DEFAULT_SETTINGS, LIMITS, STRATEGY_ORDER, findModel, parseCount, type SimSettings, type StrategyName } from '../../../lib/sim';

export const MAX_WORKERS = 16;

/** 1000000 → "1M", 250000 → "250k", 1234 → "1234": short, but always exact. */
export function shortCount(n: number): string {
  if (n >= 1e9 && n % 1e9 === 0) return `${n / 1e9}B`;
  if (n >= 1e6 && n % 1e5 === 0) return `${n / 1e6}M`;
  if (n >= 1e3 && n % 1e3 === 0) return `${n / 1e3}k`;
  return String(n);
}

/** The CLI's own count parser takes k and M only. */
function cliCount(n: number): string {
  if (n >= 1e6 && n % 1e5 === 0) return `${n / 1e6}M`;
  if (n >= 1e3 && n % 1e3 === 0) return `${n / 1e3}k`;
  return String(n);
}

const payoutText = (p: 1.5 | 1.2) => (p === 1.5 ? '3:2' : '6:5');

/** Settings → canonical flag text. Boolean rules appear only when on, as on the CLI. */
export function toFlags(s: SimSettings): string {
  const r = s.rules;
  const strategies = STRATEGY_ORDER.filter((x) => s.strategies.includes(x));
  const parts = [
    `--strategy ${strategies.join(',') || '<none>'}`,
    `--rounds ${shortCount(s.rounds)}`,
    `--decks ${r.decks}`,
    `--penetration ${r.penetration.toFixed(2)}`,
    r.dealerHitsSoft17 ? '--h17' : '--s17',
    r.doubleAfterSplit ? '--das' : '--no-das',
    `--resplit ${r.resplit}`,
    ...(r.resplitAces ? ['--rsa'] : []),
    ...(r.hitSplitAces ? ['--hsa'] : []),
    ...(r.surrender === 'late' ? ['--surrender'] : []),
    `--payout ${payoutText(r.blackjackPayout)}`,
    `--seed ${s.seed}`,
    `--bankroll ${shortCount(s.bankroll)}`,
    `--session ${shortCount(s.sessionLength)}`,
    `--workers ${s.workers}`,
    `--fit-rounds ${shortCount(s.fitRounds)}`,
  ];
  return parts.join(' ');
}

export interface FlagHelp {
  flag: string;
  arg?: string;
  help: string;
}

export const FLAG_HELP: FlagHelp[] = [
  { flag: '--strategy', arg: 'a,b,…', help: `any of ${STRATEGY_ORDER.join(', ')}` },
  { flag: '--rounds', arg: 'N', help: 'rounds per strategy (500k, 10M, 1e6)' },
  { flag: '--decks', arg: 'N', help: LIMITS.decks.join(' | ') },
  { flag: '--penetration', arg: 'F', help: `share of the shoe dealt, ${LIMITS.penetration.min}–${LIMITS.penetration.max}` },
  { flag: '--s17 | --h17', help: 'dealer stands / hits soft 17' },
  { flag: '--das | --no-das', help: 'double after split' },
  { flag: '--resplit', arg: 'none|four|unlimited', help: 'resplit limit (--no-resplit = none)' },
  { flag: '--rsa', help: 'resplit aces' },
  { flag: '--hsa', help: 'hit split aces' },
  { flag: '--surrender', help: 'late surrender' },
  { flag: '--payout', arg: '3:2|6:5', help: 'blackjack payout (--6to5 also works)' },
  { flag: '--seed', arg: 'N', help: 'random seed: same seed, same result' },
  { flag: '--bankroll', arg: 'N', help: 'units, for risk of ruin and session ruin' },
  { flag: '--session', arg: 'N', help: 'rounds per session, for drawdown' },
  { flag: '--workers', arg: 'N', help: `Web Workers, 1–${MAX_WORKERS}` },
  { flag: '--fit-rounds', arg: 'N', help: 'rounds to fit an edge model if perfect play needs one' },
];

export type ParseResult = { ok: true; settings: SimSettings } | { ok: false; error: string };

/**
 * Flag text → settings. Like a real command line, a flag left out takes its default (boolean rules: off).
 * `$`, `sim` and `npm run …` prefixes are ignored, so a pasted command works.
 */
export function parseFlags(text: string): ParseResult {
  const tokens = text
    .replace(/\\\n/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  // Drop a leading prompt or command name: "$ sim", "npm run perfect --".
  while (tokens.length && !tokens[0]!.startsWith('--')) tokens.shift();
  if (tokens[0] === '--') tokens.shift();

  const d = DEFAULT_SETTINGS;
  const s: SimSettings = {
    ...d,
    rules: { ...d.rules, dealerHitsSoft17: false, doubleAfterSplit: true, resplitAces: false, hitSplitAces: false, surrender: 'none', blackjackPayout: 1.5 },
    strategies: [...d.strategies],
  };
  const seen = new Set<string>();

  const fail = (error: string): ParseResult => ({ ok: false, error });
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i]!;
    let flag = raw;
    let inline: string | undefined;
    const eq = raw.indexOf('=');
    if (raw.startsWith('--') && eq > 0) {
      flag = raw.slice(0, eq);
      inline = raw.slice(eq + 1);
    }
    if (!flag.startsWith('--')) return fail(`unexpected "${raw}": every value needs a --flag before it`);
    const arg = (): string | null => {
      if (inline !== undefined) return inline;
      const v = tokens[i + 1];
      if (v === undefined || v.startsWith('--')) return null;
      i++;
      return v;
    };
    const need = (what: string) => fail(`${flag} needs ${what}`);
    const countArg = (min: number, max: number, what: string): number | string => {
      const v = arg();
      if (v === null) return `${flag} needs ${what}`;
      const n = parseCount(v);
      if (n === null) return `${flag}: "${v}" is not a count (try 500k or 10M)`;
      if (n < min || n > max) return `${flag} must be ${shortCount(min)}–${shortCount(max)} (got ${shortCount(n)})`;
      return n;
    };
    seen.add(flag);
    switch (flag) {
      case '--strategy':
      case '--strategies': {
        const v = arg();
        if (v === null) return need('a list, e.g. counter,perfect');
        const names = v.split(',').map((x) => x.trim()).filter(Boolean);
        const bad = names.find((n) => !STRATEGY_ORDER.includes(n as StrategyName));
        if (bad) return fail(`unknown strategy "${bad}" (${STRATEGY_ORDER.join(', ')})`);
        if (!names.length) return need('at least one strategy');
        s.strategies = [...new Set(names as StrategyName[])];
        break;
      }
      case '--rounds': {
        const n = countArg(LIMITS.rounds.min, LIMITS.rounds.max, 'a count');
        if (typeof n === 'string') return fail(n);
        s.rounds = n;
        break;
      }
      case '--decks': {
        const v = arg();
        if (v === null) return need('a number');
        const n = Number(v);
        if (!(LIMITS.decks as readonly number[]).includes(n)) return fail(`--decks must be one of ${LIMITS.decks.join(', ')}`);
        s.rules.decks = n;
        break;
      }
      case '--penetration':
      case '--pen': {
        const v = arg();
        if (v === null) return need('a fraction, e.g. 0.75');
        let n = Number(v.replace(/%$/, ''));
        if (v.endsWith('%') || n > 1) n /= 100;
        if (!Number.isFinite(n) || n < LIMITS.penetration.min || n > LIMITS.penetration.max) {
          return fail(`--penetration must be ${LIMITS.penetration.min}–${LIMITS.penetration.max}`);
        }
        s.rules.penetration = Math.round(n * 100) / 100;
        break;
      }
      case '--h17':
        s.rules.dealerHitsSoft17 = true;
        break;
      case '--s17':
        s.rules.dealerHitsSoft17 = false;
        break;
      case '--das':
        s.rules.doubleAfterSplit = true;
        break;
      case '--no-das':
        s.rules.doubleAfterSplit = false;
        break;
      case '--resplit': {
        const v = arg();
        if (v !== 'none' && v !== 'four' && v !== 'unlimited') return fail('--resplit must be none, four or unlimited');
        s.rules.resplit = v;
        break;
      }
      case '--no-resplit':
        s.rules.resplit = 'none';
        break;
      case '--rsa':
        s.rules.resplitAces = true;
        break;
      case '--hsa':
        s.rules.hitSplitAces = true;
        break;
      case '--surrender':
      case '--ls':
        s.rules.surrender = 'late';
        break;
      case '--payout': {
        const v = arg();
        if (v === '3:2' || v === '1.5') s.rules.blackjackPayout = 1.5;
        else if (v === '6:5' || v === '1.2') s.rules.blackjackPayout = 1.2;
        else return fail('--payout must be 3:2 or 6:5');
        break;
      }
      case '--6to5':
        s.rules.blackjackPayout = 1.2;
        break;
      case '--3to2':
        s.rules.blackjackPayout = 1.5;
        break;
      case '--seed': {
        const v = arg();
        if (v === null || !/^\d+$/.test(v)) return need('a whole number');
        s.seed = Number(v);
        break;
      }
      case '--bankroll': {
        const n = countArg(LIMITS.bankroll.min, LIMITS.bankroll.max, 'units');
        if (typeof n === 'string') return fail(n);
        s.bankroll = n;
        break;
      }
      case '--session': {
        const n = countArg(LIMITS.sessionLength.min, LIMITS.sessionLength.max, 'rounds');
        if (typeof n === 'string') return fail(n);
        s.sessionLength = n;
        break;
      }
      case '--workers': {
        const n = countArg(1, MAX_WORKERS, 'a number');
        if (typeof n === 'string') return fail(n);
        s.workers = n;
        break;
      }
      case '--fit-rounds': {
        const n = countArg(LIMITS.fitRounds.min, LIMITS.fitRounds.max, 'a count');
        if (typeof n === 'string') return fail(n);
        s.fitRounds = n;
        break;
      }
      default:
        return fail(`unknown flag ${flag} (type --help or see the flag list)`);
    }
  }
  if (seen.has('--h17') && seen.has('--s17')) return fail('--h17 and --s17 contradict each other');
  if (seen.has('--das') && seen.has('--no-das')) return fail('--das and --no-das contradict each other');
  return { ok: true, settings: s };
}

/** The packages/sim CLI commands that reproduce these settings (it has no flags for unlimited resplits or hit split aces). */
export function npmCommands(s: SimSettings): string {
  const r = s.rules;
  const rule = [
    `--decks ${r.decks}`,
    `--penetration ${r.penetration.toFixed(2)}`,
    ...(r.dealerHitsSoft17 ? ['--h17'] : []),
    ...(r.doubleAfterSplit ? [] : ['--no-das']),
    ...(r.surrender === 'late' ? ['--surrender'] : []),
    ...(r.resplitAces ? ['--rsa'] : []),
    ...(r.resplit === 'none' ? ['--no-resplit'] : []),
    ...(r.blackjackPayout === 1.2 ? ['--6to5'] : []),
  ].join(' ');
  const common = `--seed ${s.seed} ${rule} --workers ${s.workers}`;
  const lines: string[] = [];
  const notes: string[] = [];
  if (r.resplit === 'unlimited') notes.push('# note: the CLI has no flag for unlimited resplits (it uses split to 4)');
  if (r.hitSplitAces) notes.push('# note: the CLI has no flag for hitting split aces');

  const chosen = STRATEGY_ORDER.filter((x) => s.strategies.includes(x));
  const perfectSet: StrategyName[] = ['flat', 'counter', 'exact-flat', 'exact-play', 'perfect'];
  const needsModel = chosen.includes('perfect');
  if (needsModel && !findModel(r)) lines.push(`npm run calibrate -- --rounds ${cliCount(s.fitRounds)} ${common}`);
  const isPerfectSet = chosen.length === perfectSet.length && perfectSet.every((x) => chosen.includes(x));
  const bankrollFlags = `--session ${cliCount(s.sessionLength)} --bankroll ${s.bankroll}`;
  if (isPerfectSet) {
    lines.push(`npm run perfect -- --rounds ${cliCount(s.rounds)} ${common}`);
    if (s.sessionLength !== 10_000 || s.bankroll !== 1_000) notes.push('# note: npm run perfect always uses --session 10k --bankroll 1000');
  } else {
    for (const x of chosen) {
      if (x === 'perfect') {
        lines.push(`npm run perfect -- --rounds ${cliCount(s.rounds)} ${common}   # perfect needs the edge model; this runs flat, counter, exact-flat, exact-play and perfect`);
      } else {
        lines.push(`npm run sim -- --strategy ${x} --rounds ${cliCount(s.rounds)} ${bankrollFlags} ${common}`);
      }
    }
  }
  return [...notes, ...lines].join('\n');
}
