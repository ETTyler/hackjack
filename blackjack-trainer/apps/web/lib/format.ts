import { evaluate, type Action, type Card, type HandOutcome, type Rank, type Recommendation, type Rules } from '@bj/engine';

export const SUIT_SYMBOL = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
export const rankLabel = (rank: Rank) => (rank === 'T' ? '10' : rank);
export const cardLabel = (card: Card) => `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`;

export const ACTION_LABEL: Record<Action, string> = {
  hit: 'Hit',
  stand: 'Stand',
  double: 'Double',
  split: 'Split',
  surrender: 'Surrender',
};

export const ACTION_KEY: Record<Action, string> = { hit: 'h', stand: 's', double: 'd', split: 'p', surrender: 'r' };
export const ACTIONS: readonly Action[] = ['hit', 'stand', 'double', 'split', 'surrender'];

export const OUTCOME_LABEL: Record<HandOutcome, string> = {
  blackjack: 'Blackjack',
  win: 'Win',
  push: 'Push',
  lose: 'Lose',
  bust: 'Bust',
  surrender: 'Surrendered',
};

/** "basic strategy: hit soft 14 vs 9" → "soft 14 vs 9"; deviations keep their count detail. */
export function explain(reason: string): string {
  return reason.replace(/^(basic strategy|deviation): \w+ /, '');
}

export const isDeviation = (rec: Recommendation) => rec.source === 'deviation';

/** How a graded choice reads: "Hit", "Take insurance", "Bet 40". */
export function gradeLabel(grade: { kind: 'move' | 'insurance' | 'bet' }, choice: string): string {
  if (grade.kind === 'bet') return `Bet ${choice}`;
  if (choice in ACTION_LABEL) return ACTION_LABEL[choice as Action];
  return choice === 'insurance' ? 'Take insurance' : 'No insurance';
}

export function totalLabel(cards: readonly Card[], natural = false): string {
  if (cards.length === 0) return '';
  if (natural) return 'Blackjack';
  const { total, soft } = evaluate(cards.map((c) => c.rank));
  if (total > 21) return `${total} · bust`;
  return soft && total < 21 ? `Soft ${total}` : String(total);
}

export function tableLine(r: Rules): string {
  return [
    `${r.decks} deck${r.decks === 1 ? '' : 's'}`,
    `Blackjack pays ${r.blackjackPayout === 1.5 ? '3 to 2' : '6 to 5'}`,
    `Dealer ${r.dealerHitsSoft17 ? 'hits' : 'stands on'} soft 17`,
    'Insurance pays 2 to 1',
  ].join(' · ');
}

export const chips = (n: number) => n.toLocaleString('en-US');
export const money = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${chips(Math.abs(n))}`;
