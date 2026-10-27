import { DEFAULT_RULES, type Card, type CardSource, type Rank, type Rules, type DecisionContext } from '../src';

export function ctx(
  cards: Rank[],
  dealerUp: Rank,
  overrides: Partial<Omit<DecisionContext, 'cards' | 'dealerUp' | 'rules'>> & { rules?: Partial<Rules> } = {},
): DecisionContext {
  const { rules, ...rest } = overrides;
  return {
    cards,
    dealerUp,
    rules: { ...DEFAULT_RULES, ...rules },
    canDouble: cards.length === 2,
    canSplit: cards.length === 2,
    canSurrender: cards.length === 2,
    ...rest,
  };
}

/**
 * A stacked deck that deals the given ranks in order, then throws.
 * Round deal order: player, dealer up, player, dealer hole, then hits / split cards / dealer draws.
 */
export function stacked(...ranks: Rank[]): CardSource & { readonly remaining: number } {
  let i = 0;
  return {
    draw(): Card {
      const rank = ranks[i++];
      if (rank === undefined) throw new Error('stacked deck exhausted');
      return { rank, suit: 's' };
    },
    get remaining() {
      return ranks.length - i;
    },
  };
}

export function rules(overrides: Partial<Rules> = {}): Rules {
  return { ...DEFAULT_RULES, ...overrides };
}
