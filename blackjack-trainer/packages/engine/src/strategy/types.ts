import type { Rank } from '../cards';
import type { Rules } from '../rules';

export type Action = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export interface DecisionContext {
  /** Player's cards for the hand being decided. */
  cards: readonly Rank[];
  dealerUp: Rank;
  rules: Rules;
  /** Whether the table state allows each option right now (e.g. two cards, hand limit, after split). */
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

export interface Recommendation {
  action: Action;
  /** basic: the strategy chart; deviation: a count index play; exact: computed from the exact cards left. */
  source: 'basic' | 'deviation' | 'exact';
  reason: string;
}
