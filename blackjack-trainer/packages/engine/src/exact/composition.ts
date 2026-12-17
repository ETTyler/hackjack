import type { Rank } from '../cards';

/**
 * How many cards of each value are left, indexed A, 2, 3, 4, 5, 6, 7, 8, 9, ten-value.
 * Index 9 holds every 10, J, Q and K.
 */
export type Composition = number[];

export const VALUE_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T'] as const;

export function rankIndex(rank: Rank): number {
  if (rank === 'A') return 0;
  if (rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K') return 9;
  return Number(rank) - 1;
}

/** Points a card adds to a hand, counting an ace as 1 (hands promote one ace to 11 when it fits). */
export const indexPoints = (i: number) => (i === 0 ? 1 : i === 9 ? 10 : i + 1);

export function fullComposition(decks: number): Composition {
  const c = new Array<number>(10).fill(4 * decks);
  c[9] = 16 * decks;
  return c;
}

export const compositionSize = (c: Composition) => c.reduce((s, n) => s + n, 0);
export const compositionKey = (c: Composition) => c.join(',');

export function withoutCard(c: Composition, i: number): Composition {
  const next = c.slice();
  next[i] = c[i]! - 1;
  return next;
}

/**
 * The cards a player has not seen: a full shoe minus every card turned face up since the shuffle.
 * The dealer's hole card stays in it until it is turned, because the player cannot see it.
 */
export class CompositionTracker {
  unseen: Composition;

  constructor(readonly decks: number) {
    this.unseen = fullComposition(decks);
  }

  observe(rank: Rank): void {
    const i = rankIndex(rank);
    if (this.unseen[i]! <= 0) throw new Error(`no ${VALUE_LABELS[i]} left to see`);
    this.unseen[i]!--;
  }

  reset(): void {
    this.unseen = fullComposition(this.decks);
  }
}
