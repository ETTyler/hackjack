/** The A/B variables: one flat record per side, a "linked" flag per variable, and presets. */
import { DEFAULT_RULES, type Rules } from '@bj/engine';
import { DEFAULT_SETTINGS, LIMITS, STRATEGY_INFO, findModel, type SimSettings, type StrategyName } from '../../../lib/sim';

export interface Vars {
  decks: number;
  h17: boolean;
  das: boolean;
  resplit: Rules['resplit'];
  resplitAces: boolean;
  hitSplitAces: boolean;
  surrender: Rules['surrender'];
  payout: 1.5 | 1.2;
  penetration: number;
  rounds: number;
  seed: number;
  bankroll: number;
  sessionLength: number;
  workers: number;
  fitRounds: number;
}

export type VarKey = keyof Vars;
export type Side = 'A' | 'B';
export type Linked = Record<VarKey, boolean>;

export const RULE_KEYS: VarKey[] = ['decks', 'h17', 'das', 'resplit', 'resplitAces', 'hitSplitAces', 'surrender', 'payout', 'penetration'];
export const RUN_KEYS: VarKey[] = ['rounds', 'seed', 'bankroll', 'sessionLength', 'workers', 'fitRounds'];
export const ALL_KEYS: VarKey[] = [...RULE_KEYS, ...RUN_KEYS];

export const VAR_LABEL: Record<VarKey, string> = {
  decks: 'Decks',
  h17: 'Dealer soft 17',
  das: 'Double after split',
  resplit: 'Resplit limit',
  resplitAces: 'Resplit aces',
  hitSplitAces: 'Hit split aces',
  surrender: 'Surrender',
  payout: 'Blackjack pays',
  penetration: 'Penetration',
  rounds: 'Rounds per strategy',
  seed: 'Seed',
  bankroll: 'Bankroll (units)',
  sessionLength: 'Session length (rounds)',
  workers: 'Workers',
  fitRounds: 'Edge-model fit rounds',
};

export const VAR_HINT: Partial<Record<VarKey, string>> = {
  penetration: 'Share of the shoe dealt before the cut card',
  rounds: 'Simulated rounds for each chosen strategy',
  seed: 'Same seed on both sides keeps the comparison free of seed noise',
  bankroll: 'For risk of ruin and session ruin',
  sessionLength: 'For drawdown and session ruin',
  workers: 'Web Workers; changes speed only, never the numbers',
  fitRounds: 'Only used if perfect play has no edge model for the rules',
};

export function defaultVars(workers = DEFAULT_SETTINGS.workers): Vars {
  const r = DEFAULT_RULES;
  return {
    decks: r.decks,
    h17: r.dealerHitsSoft17,
    das: r.doubleAfterSplit,
    resplit: r.resplit,
    resplitAces: r.resplitAces,
    hitSplitAces: r.hitSplitAces,
    surrender: r.surrender,
    payout: r.blackjackPayout,
    penetration: r.penetration,
    rounds: DEFAULT_SETTINGS.rounds,
    seed: DEFAULT_SETTINGS.seed,
    bankroll: DEFAULT_SETTINGS.bankroll,
    sessionLength: DEFAULT_SETTINGS.sessionLength,
    workers,
    fitRounds: DEFAULT_SETTINGS.fitRounds,
  };
}

export const allLinked = (): Linked => Object.fromEntries(ALL_KEYS.map((k) => [k, true])) as Linked;

export function toRules(v: Vars): Rules {
  return {
    decks: v.decks,
    dealerHitsSoft17: v.h17,
    doubleAfterSplit: v.das,
    resplit: v.resplit,
    resplitAces: v.resplitAces,
    hitSplitAces: v.hitSplitAces,
    surrender: v.surrender,
    blackjackPayout: v.payout,
    penetration: v.penetration,
  };
}

export function toSettings(v: Vars, strategies: StrategyName[]): SimSettings {
  return {
    rules: toRules(v),
    strategies,
    rounds: v.rounds,
    seed: v.seed,
    bankroll: v.bankroll,
    sessionLength: v.sessionLength,
    workers: v.workers,
    fitRounds: v.fitRounds,
  };
}

/** Text for a value, for summaries and the Markdown report. */
export function formatVar(k: VarKey, v: Vars): string {
  const x = v[k];
  switch (k) {
    case 'h17':
      return x ? 'H17' : 'S17';
    case 'das':
    case 'resplitAces':
    case 'hitSplitAces':
      return x ? 'yes' : 'no';
    case 'resplit':
      return x === 'none' ? 'no resplit' : x === 'four' ? 'to 4 hands' : 'unlimited';
    case 'surrender':
      return x === 'late' ? 'late' : 'none';
    case 'payout':
      return x === 1.5 ? '3:2' : '6:5';
    case 'penetration':
      return `${Math.round((x as number) * 100)}%`;
    default:
      return new Intl.NumberFormat('en-GB').format(x as number);
  }
}

export const differingKeys = (a: Vars, b: Vars) => ALL_KEYS.filter((k) => a[k] !== b[k]);

/** Rule-changing differences only (workers never change results). */
export const meaningfulDiffs = (a: Vars, b: Vars) => differingKeys(a, b).filter((k) => k !== 'workers');

export function clampVars(v: Vars, maxWorkers: number): Vars {
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
  return {
    ...v,
    penetration: clamp(v.penetration, LIMITS.penetration.min, LIMITS.penetration.max),
    rounds: Math.round(clamp(v.rounds, LIMITS.rounds.min, LIMITS.rounds.max)),
    seed: Math.round(clamp(v.seed, 0, 2 ** 31 - 1)),
    bankroll: Math.round(clamp(v.bankroll, LIMITS.bankroll.min, LIMITS.bankroll.max)),
    sessionLength: Math.round(clamp(v.sessionLength, LIMITS.sessionLength.min, LIMITS.sessionLength.max)),
    workers: Math.round(clamp(v.workers, 1, maxWorkers)),
    fitRounds: Math.round(clamp(v.fitRounds, LIMITS.fitRounds.min, LIMITS.fitRounds.max)),
  };
}

export interface Preset {
  id: string;
  label: string;
  note: string;
  key: VarKey;
  a: Vars[VarKey];
  b: Vars[VarKey];
}

export const PRESETS: Preset[] = [
  {
    id: 'pen',
    label: 'Penetration 75% vs 50%',
    note: 'Does deeper dealing help perfect play more? 8 decks S17 has bundled edge models at both depths.',
    key: 'penetration',
    a: 0.75,
    b: 0.5,
  },
  { id: 'payout', label: '3:2 vs 6:5', note: 'The cost of a 6:5 blackjack payout.', key: 'payout', a: 1.5, b: 1.2 },
  { id: 's17', label: 'S17 vs H17', note: 'Dealer stands vs hits soft 17.', key: 'h17', a: false, b: true },
  { id: 'decks', label: '8 vs 6 decks', note: 'Fewer decks, same depth.', key: 'decks', a: 8, b: 6 },
];

/** Rough single-worker speeds, only for estimates before a run has measured its own. */
export const FAST_RPS = 400_000;
export const SLOW_FACTOR = 40;

/** Rough seconds a side will take on this machine. */
export function estimateSeconds(v: Vars, strategies: StrategyName[]): number {
  const rps = FAST_RPS * Math.max(1, v.workers);
  const needsFit = strategies.includes('perfect') && !findModel(toRules(v));
  let s = needsFit ? v.fitRounds / rps : 0;
  for (const st of strategies) s += v.rounds / (STRATEGY_INFO[st].slow ? rps / SLOW_FACTOR : rps);
  return s;
}
