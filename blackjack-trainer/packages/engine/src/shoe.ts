import { RANKS, SUITS, type Card } from './cards';
import { shuffle, type Rng } from './rng';

export class Shoe {
  private cards: Card[] = [];
  private position = 0;
  private cutIndex = 0;
  private roundStart = 0;
  private reshuffles = 0;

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
    this.roundStart = 0;
    this.cutIndex = Math.floor(this.cards.length * this.penetration);
  }

  /** Marks the start of a round: cards dealt before it are discards, reshuffled if the shoe runs out mid-round. */
  beginRound(): void {
    this.roundStart = this.position;
  }

  draw(): Card {
    if (this.position >= this.cards.length) this.reshuffleDiscards();
    const card = this.cards[this.position];
    if (!card) throw new Error('Shoe is empty');
    this.position++;
    return card;
  }

  /**
   * Out of cards mid-round (possible with few decks and deep penetration): shuffle the discards and keep
   * dealing, as a dealer would. The cards on the table stay out, and the shoe is fully shuffled after the round.
   */
  private reshuffleDiscards(): void {
    const discards = this.cards.slice(0, this.roundStart);
    if (discards.length === 0) return;
    const onTable = this.cards.slice(this.roundStart, this.position);
    this.cards = [...onTable, ...shuffle(discards, this.rng)];
    this.position = onTable.length;
    this.roundStart = 0;
    this.cutIndex = this.position;
    this.reshuffles++;
  }

  /** How many times the discards were reshuffled mid-round. A counter must reset the count when this changes. */
  get midRoundReshuffles(): number {
    return this.reshuffles;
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
