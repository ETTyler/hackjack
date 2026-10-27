import { rankValue, type Card, type Rank } from './cards';
import { evaluate, isNatural, isPair } from './hand';
import { maxHands, type Rules } from './rules';
import type { Action, DecisionContext } from './strategy/types';

/** Anything cards can be drawn from: a Shoe, or a stacked deck in tests. */
export interface CardSource {
  draw(): Card;
  /** Called as each round starts, so the source can tell discards from cards on the table. */
  beginRound?(): void;
}

/**
 * insurance: dealer shows an ace and the player must decide on insurance.
 * player: the active hand awaits an action.
 * settled: dealer has played and every bet is paid; see `result`.
 */
export type RoundPhase = 'insurance' | 'player' | 'settled';

export type HandStatus = 'playing' | 'stood' | 'busted' | 'surrendered';

export interface PlayerHand {
  cards: Card[];
  bet: number;
  doubled: boolean;
  fromSplit: boolean;
  /** Hand created by splitting aces; restricted by `hitSplitAces` and `resplitAces`. */
  splitAces: boolean;
  status: HandStatus;
}

export type HandOutcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface HandResult {
  outcome: HandOutcome;
  total: number;
  /** Total amount wagered on the hand, including any double. */
  bet: number;
  /** Chips won (+) or lost (-), excluding the returned stake. */
  net: number;
}

export interface RoundResult {
  hands: HandResult[];
  insurance: { bet: number; net: number } | null;
  dealer: { total: number; blackjack: boolean; busted: boolean };
  /** Net across all hands and insurance. */
  net: number;
}

const ranksOf = (cards: readonly Card[]): Rank[] => cards.map((c) => c.rank);

/** Dealer draws below 17, and on soft 17 when the rules say H17. */
export function dealerShouldHit(ranks: readonly Rank[], rules: Rules): boolean {
  const { total, soft } = evaluate(ranks);
  return total < 17 || (total === 17 && soft && rules.dealerHitsSoft17);
}

/**
 * One round for a single player seat, American style: the dealer takes a hole card
 * and peeks for blackjack when showing an ace or ten, so a dealer natural only ever
 * takes the original bet.
 *
 * Deal order is player, dealer up, player, dealer hole. Split hands receive their
 * second card when they become the active hand. Hands reaching 21 stand automatically.
 */
export class Round {
  private readonly playerHands: PlayerHand[];
  private readonly dealer: Card[] = [];
  private readonly seen: Card[] = [];
  private holeRevealed = false;
  private active = 0;
  private currentPhase: RoundPhase = 'player';
  private insuranceBet = 0;
  private settled: RoundResult | null = null;

  constructor(
    private readonly source: CardSource,
    readonly rules: Rules,
    readonly bet: number,
  ) {
    if (!Number.isFinite(bet) || bet <= 0) throw new Error('bet must be a positive number');
    const hand: PlayerHand = { cards: [], bet, doubled: false, fromSplit: false, splitAces: false, status: 'playing' };
    this.playerHands = [hand];
    this.source.beginRound?.();

    this.dealTo(hand);
    this.dealDealer(true);
    this.dealTo(hand);
    this.dealDealer(false);

    if (this.dealerUp.rank === 'A') this.currentPhase = 'insurance';
    else this.peek();
  }

  get phase(): RoundPhase {
    return this.currentPhase;
  }

  get hands(): readonly Readonly<PlayerHand>[] {
    return this.playerHands;
  }

  get activeHandIndex(): number {
    return this.active;
  }

  get dealerUp(): Card {
    return this.dealer[0]!;
  }

  /** Dealer cards visible to the player: just the upcard until the hole card is turned. */
  get dealerCards(): readonly Card[] {
    return this.holeRevealed ? this.dealer : this.dealer.slice(0, 1);
  }

  /** Every card the player has seen, in the order it became visible. Feed these to a RunningCount. */
  get visibleCards(): readonly Card[] {
    return this.seen;
  }

  get insurance(): number {
    return this.insuranceBet;
  }

  get result(): RoundResult {
    if (!this.settled) throw new Error('Round is not settled');
    return this.settled;
  }

  /** Decide insurance (even money when holding a natural). Costs half the original bet, pays 2:1. */
  insure(take: boolean): void {
    if (this.currentPhase !== 'insurance') throw new Error('Insurance is not on offer');
    if (take) this.insuranceBet = this.bet / 2;
    this.currentPhase = 'player';
    this.peek();
  }

  availableActions(): Action[] {
    if (this.currentPhase !== 'player') return [];
    const hand = this.current();
    const actions: Action[] = this.isLocked(hand) ? ['stand'] : ['hit', 'stand'];
    if (this.canDouble(hand)) actions.push('double');
    if (this.canSplit(hand)) actions.push('split');
    if (this.canSurrender(hand)) actions.push('surrender');
    return actions;
  }

  /** Inputs for `recommend` describing the active hand. */
  decisionContext(): DecisionContext {
    if (this.currentPhase !== 'player') throw new Error('No hand awaiting a decision');
    const hand = this.current();
    return {
      cards: ranksOf(hand.cards),
      dealerUp: this.dealerUp.rank,
      rules: this.rules,
      canDouble: this.canDouble(hand),
      canSplit: this.canSplit(hand),
      canSurrender: this.canSurrender(hand),
    };
  }

  act(action: Action): void {
    if (!this.availableActions().includes(action)) {
      throw new Error(`${action} is not available (${this.currentPhase})`);
    }
    const hand = this.current();
    switch (action) {
      case 'hit':
        this.dealTo(hand);
        break;
      case 'stand':
        hand.status = 'stood';
        break;
      case 'double':
        hand.bet *= 2;
        hand.doubled = true;
        this.dealTo(hand);
        hand.status = evaluate(ranksOf(hand.cards)).total > 21 ? 'busted' : 'stood';
        break;
      case 'split': {
        const moved = hand.cards.pop()!;
        const aces = moved.rank === 'A';
        hand.fromSplit = true;
        hand.splitAces = aces;
        this.playerHands.splice(this.active + 1, 0, {
          cards: [moved],
          bet: hand.bet,
          doubled: false,
          fromSplit: true,
          splitAces: aces,
          status: 'playing',
        });
        break;
      }
      case 'surrender':
        hand.status = 'surrendered';
        break;
    }
    this.advance();
  }

  private current(): PlayerHand {
    return this.playerHands[this.active]!;
  }

  /** Split aces without hitSplitAces: the only choices are stand or (if allowed) resplit. */
  private isLocked(hand: PlayerHand): boolean {
    return hand.splitAces && !this.rules.hitSplitAces;
  }

  private canDouble(hand: PlayerHand): boolean {
    return (
      hand.cards.length === 2 && !this.isLocked(hand) && (!hand.fromSplit || this.rules.doubleAfterSplit)
    );
  }

  private canSplit(hand: PlayerHand): boolean {
    return (
      hand.cards.length === 2 &&
      isPair(ranksOf(hand.cards)) &&
      this.playerHands.length < maxHands(this.rules) &&
      (!hand.splitAces || this.rules.resplitAces)
    );
  }

  /** Late surrender: first decision on the original two cards only. */
  private canSurrender(hand: PlayerHand): boolean {
    return this.rules.surrender === 'late' && !hand.fromSplit && hand.cards.length === 2;
  }

  private isBlackjack(hand: PlayerHand): boolean {
    return !hand.fromSplit && isNatural(ranksOf(hand.cards));
  }

  private dealTo(hand: PlayerHand): void {
    const card = this.source.draw();
    hand.cards.push(card);
    this.seen.push(card);
  }

  private dealDealer(faceUp: boolean): void {
    const card = this.source.draw();
    this.dealer.push(card);
    if (faceUp) this.seen.push(card);
  }

  private revealHole(): void {
    if (this.holeRevealed) return;
    this.holeRevealed = true;
    this.seen.push(this.dealer[1]!);
  }

  private peek(): void {
    if (rankValue(this.dealerUp.rank) >= 10 && isNatural(ranksOf(this.dealer))) {
      this.finish();
      return;
    }
    this.advance();
  }

  /** Move to the next hand needing a decision, dealing split hands their second card; finish when none remain. */
  private advance(): void {
    while (this.active < this.playerHands.length) {
      const hand = this.current();
      if (hand.status === 'playing') {
        if (hand.cards.length < 2) this.dealTo(hand);
        const { total } = evaluate(ranksOf(hand.cards));
        if (total > 21) hand.status = 'busted';
        else if (total === 21) hand.status = 'stood';
        else if (this.isLocked(hand) && !this.canSplit(hand)) hand.status = 'stood';
        if (hand.status === 'playing') return;
      }
      this.active++;
    }
    this.finish();
  }

  private finish(): void {
    this.revealHole();
    const dealerBlackjack = isNatural(ranksOf(this.dealer));
    const needsDealer = this.playerHands.some((h) => h.status === 'stood' && !this.isBlackjack(h));
    if (!dealerBlackjack && needsDealer) {
      while (dealerShouldHit(ranksOf(this.dealer), this.rules)) {
        const card = this.source.draw();
        this.dealer.push(card);
        this.seen.push(card);
      }
    }
    this.settled = this.settle(dealerBlackjack);
    this.currentPhase = 'settled';
  }

  private settle(dealerBlackjack: boolean): RoundResult {
    const dealerTotal = evaluate(ranksOf(this.dealer)).total;
    const dealerBusted = dealerTotal > 21;

    const hands = this.playerHands.map((hand): HandResult => {
      const total = evaluate(ranksOf(hand.cards)).total;
      const r = (outcome: HandOutcome, net: number): HandResult => ({ outcome, total, bet: hand.bet, net });
      const natural = this.isBlackjack(hand);
      if (hand.status === 'surrendered') return r('surrender', -hand.bet / 2);
      if (dealerBlackjack) return natural ? r('push', 0) : r('lose', -hand.bet);
      if (natural) return r('blackjack', hand.bet * this.rules.blackjackPayout);
      if (total > 21) return r('bust', -hand.bet);
      if (dealerBusted || total > dealerTotal) return r('win', hand.bet);
      if (total === dealerTotal) return r('push', 0);
      return r('lose', -hand.bet);
    });

    const insurance =
      this.insuranceBet > 0
        ? { bet: this.insuranceBet, net: dealerBlackjack ? this.insuranceBet * 2 : -this.insuranceBet }
        : null;

    const net = hands.reduce((sum, h) => sum + h.net, 0) + (insurance?.net ?? 0);
    return {
      hands,
      insurance,
      dealer: { total: dealerTotal, blackjack: dealerBlackjack, busted: dealerBusted },
      net,
    };
  }
}
