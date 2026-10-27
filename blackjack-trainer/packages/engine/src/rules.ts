export type ResplitRule = 'none' | 'four' | 'unlimited';
export type SurrenderRule = 'none' | 'late';

export interface Rules {
  decks: number;
  /** true = dealer hits soft 17 (H17), false = stands (S17). */
  dealerHitsSoft17: boolean;
  doubleAfterSplit: boolean;
  /** none = one split only, four = up to 4 hands, unlimited = no cap. */
  resplit: ResplitRule;
  /** Whether a split ace that receives another ace may be split again (still capped by `resplit`). */
  resplitAces: boolean;
  /** Whether split aces may be hit or doubled; when false each gets exactly one card. */
  hitSplitAces: boolean;
  surrender: SurrenderRule;
  /** Payout multiplier for a natural: 1.5 = 3:2, 1.2 = 6:5. */
  blackjackPayout: 1.5 | 1.2;
  /** Fraction of the shoe dealt before the cut card, 0–1. */
  penetration: number;
}

export const DEFAULT_RULES: Rules = {
  decks: 8,
  dealerHitsSoft17: false,
  doubleAfterSplit: true,
  resplit: 'four',
  resplitAces: false,
  hitSplitAces: false,
  surrender: 'none',
  blackjackPayout: 1.5,
  penetration: 0.75,
};

/** Maximum number of hands a player may hold after splitting. */
export function maxHands(rules: Rules): number {
  switch (rules.resplit) {
    case 'none':
      return 2;
    case 'four':
      return 4;
    case 'unlimited':
      return Number.POSITIVE_INFINITY;
  }
}
