import type { Rules } from '@bj/engine';

/**
 * Published effects of single rule changes on the player's return, in percentage points, measured
 * against the engine's default table (8 decks, S17, DAS, split to 4 hands, no surrender, 3:2).
 * Source: Wizard of Odds, "Blackjack Rule Variations", baseline "eight decks, dealer stands on soft 17,
 * double after split, split to four hands".
 */
export const RULE_EFFECTS_SOURCE = 'https://wizardofodds.com/games/blackjack/rule-variations/';

export interface RuleEffect {
  name: string;
  change: Partial<Rules>;
  /** Published change in player return, percentage points (+ favours the player). */
  effectPct: number;
  /** Whether the simulator is held to this figure. Off where the shoe's cut card skews the comparison. */
  checked: boolean;
  note?: string;
}

export const RULE_EFFECTS: readonly RuleEffect[] = [
  { name: 'Dealer hits soft 17', change: { dealerHitsSoft17: true }, effectPct: -0.22, checked: true },
  { name: 'No double after split', change: { doubleAfterSplit: false }, effectPct: -0.14, checked: true },
  { name: 'Late surrender', change: { surrender: 'late' }, effectPct: 0.07, checked: true },
  { name: 'Resplit aces', change: { resplitAces: true }, effectPct: 0.08, checked: true },
  { name: 'No resplitting', change: { resplit: 'none' }, effectPct: -0.1, checked: true },
  { name: 'Blackjack pays 6:5', change: { blackjackPayout: 1.2 }, effectPct: -1.39, checked: true },
  { name: '6 decks', change: { decks: 6 }, effectPct: 0.02, checked: true },
  { name: '4 decks', change: { decks: 4 }, effectPct: 0.06, checked: true },
  {
    name: '2 decks',
    change: { decks: 2 },
    effectPct: 0.19,
    checked: false,
    note: 'published figure has no cut card; with few decks the cut-card effect is large',
  },
  {
    name: '1 deck',
    change: { decks: 1 },
    effectPct: 0.48,
    checked: false,
    note: 'published figure has no cut card; with few decks the cut-card effect is large',
  },
];

/**
 * Approximate house edge of the default table under flat-bet basic strategy, in percent.
 * Derived, not quoted: Wizard of Odds ("Ask the Wizard: house edge") gives 0.50% for 8 decks, H17, DAS,
 * late surrender, resplit aces; removing H17 (+0.22), surrender (-0.07) and resplit aces (-0.08) with the
 * rule-variation figures above gives 0.43%. The tolerance allows for that derivation and the cut card.
 */
export const BASELINE_HOUSE_EDGE = {
  pct: 0.43,
  tolerancePct: 0.1,
  source: 'https://wizardofodds.com/ask-the-wizard/blackjack/house-edge/',
} as const;
