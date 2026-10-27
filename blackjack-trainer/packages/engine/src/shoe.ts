import { RANKS, SUITS, type Card } from './cards';
import { shuffle, type Rng } from './rng';

export class Shoe {
  private cards: Card[] = [];
  private position = 0;
  private cutIndex = 0;

  constructor(
    readonly decks: number,
    readonly penetration: number,
    private readonly rng: Rng,
  ) {
    if (decks < 1 || !Number.isInteger(decks)) throw new Error('decks must be a positive integer');
    if (penetration <= 0 || penetration > 1) throw new Error('penetration must be in (0, 1]');
    this.shuffle();
  }

  shuffle(): void {
    const cards: Card[] = [];
    for (let d = 0; d < this.decks; d++) {
      for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit });
    }
    this.cards = shuffle(cards, this.rng);
    this.position = 0;
    this.cutIndex = Math.floor(this.cards.length * this.penetration);
  }

  draw(): Card {
    const card = this.cards[this.position];
    if (!card) throw new Error('Shoe is empty');
    this.position++;
    return card;
  }

  get size(): number {
    return this.cards.length;
  }

  get cardsDealt(): number {
    return this.position;
  }

  get cardsRemaining(): number {
    return this.cards.length - this.position;
  }

  /** Exact decks remaining, used by the engine and for grading. */
  get decksRemaining(): number {
    return this.cardsRemaining / 52;
  }

  /** Decks remaining rounded to the nearest step, as a human estimates it from the discard tray. */
  estimateDecksRemaining(step = 0.5): number {
    return Math.max(step, Math.round(this.decksRemaining / step) * step);
  }

  /** True once the cut card has been reached; finish the round, then shuffle. */
  get needsShuffle(): boolean {
    return this.position >= this.cutIndex;
  }
}
