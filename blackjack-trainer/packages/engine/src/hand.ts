import { rankValue, type Rank } from './cards';

export interface HandTotal {
  total: number;
  /** true when an ace is still counted as 11. */
  soft: boolean;
}

export function evaluate(ranks: readonly Rank[]): HandTotal {
  let total = 0;
  let aces = 0;
  for (const r of ranks) {
    total += rankValue(r);
    if (r === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export function isBust(ranks: readonly Rank[]): boolean {
  return evaluate(ranks).total > 21;
}

/** Two-card 21. Callers must exclude split hands, which never count as blackjack. */
export function isNatural(ranks: readonly Rank[]): boolean {
  return ranks.length === 2 && evaluate(ranks).total === 21;
}

/** Two cards of equal blackjack value (any two ten-value cards count as a pair). */
export function isPair(ranks: readonly Rank[]): boolean {
  const [a, b] = ranks;
  return ranks.length === 2 && a !== undefined && b !== undefined && rankValue(a) === rankValue(b);
}
