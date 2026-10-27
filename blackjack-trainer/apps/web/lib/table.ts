import {
  HI_LO,
  Round,
  RunningCount,
  Shoe,
  betUnits,
  createRng,
  recommend,
  shouldTakeInsurance,
  type Action,
  type Recommendation,
  type RoundResult,
  type Rules,
} from '@bj/engine';

/** One betting unit, in play chips. */
export const UNIT = 10;
export const BUY_IN = 1000;

/** Decks left rounded to the nearest half deck, as a player reads the discard tray. */
export function estimateDecks(cards: number, step = 0.5): number {
  return Math.max(step, Math.round(cards / 52 / step) * step);
}

export interface Grade {
  kind: 'move' | 'insurance' | 'bet';
  chosen: string;
  best: string;
  correct: boolean;
  reason: string;
  /** Whether the right answer came from the count (a deviation, the insurance index, a raised bet). */
  fromCount: boolean;
}

export interface SessionStats {
  rounds: number;
  net: number;
  decisions: number;
  correctDecisions: number;
  countChecks: number;
  correctCounts: number;
}

export const emptyStats = (): SessionStats => ({
  rounds: 0,
  net: 0,
  decisions: 0,
  correctDecisions: 0,
  countChecks: 0,
  correctCounts: 0,
});

/**
 * A play-chips table for one player: the shoe, the count, the current round, bankroll and session stats.
 * The UI reveals each round's cards one at a time, so every count reading takes `revealed`: how many of
 * the round's visible cards the player has seen so far.
 */
export class Table {
  private shoe: Shoe;
  /** Count of every card seen in finished rounds of this shoe. */
  private shoeCount = new RunningCount(HI_LO);
  private reshufflesAtDeal = 0;
  round: Round | null = null;
  /** True once the current round's result is paid and its cards are in the count. */
  finished = true;
  /** True when the cut card came out after the last round and a new shoe is in play. */
  justShuffled = false;
  bankroll = BUY_IN;
  stats: SessionStats = emptyStats();

  constructor(
    readonly rules: Rules,
    readonly seed: number,
  ) {
    this.shoe = new Shoe(rules.decks, rules.penetration, createRng(seed));
  }

  /** Same bankroll and stats on a fresh shoe with new rules. */
  withRules(rules: Rules, seed: number): Table {
    const next = new Table(rules, seed);
    next.bankroll = this.bankroll;
    next.stats = { ...this.stats };
    return next;
  }

  get inRound(): boolean {
    return !this.finished;
  }

  /** Running count including the first `revealed` cards of the current round. */
  runningCount(revealed = Number.POSITIVE_INFINITY): number {
    let rc = this.shoeCount.value;
    if (this.round && !this.finished) {
      for (const card of this.round.visibleCards.slice(0, revealed)) rc += HI_LO.tag(card.rank);
    }
    return rc;
  }

  /** Decks left as the player would estimate them: dealt-but-unseen cards still count as in the shoe. */
  decksLeft(revealed = Number.POSITIVE_INFINITY): number {
    const unseen = this.round && !this.finished ? Math.max(0, this.round.visibleCards.length - revealed) : 0;
    return estimateDecks(this.shoe.cardsRemaining + unseen);
  }

  trueCount(revealed = Number.POSITIVE_INFINITY): number {
    return this.runningCount(revealed) / this.decksLeft(revealed);
  }

  get cardsRemaining(): number {
    return this.shoe.cardsRemaining;
  }

  get shoeSize(): number {
    return this.shoe.size;
  }

  betSuggestion(): { units: number; amount: number; trueCount: number } {
    const trueCount = this.trueCount();
    const units = betUnits(trueCount);
    return { units, amount: units * UNIT, trueCount };
  }

  deal(bet: number): Round {
    if (this.inRound) throw new Error('Finish the current round first');
    this.reshufflesAtDeal = this.shoe.midRoundReshuffles;
    this.justShuffled = false;
    this.round = new Round(this.shoe, this.rules, bet);
    this.finished = false;
    return this.round;
  }

  /** Grade a bet against the ramp. */
  gradeBet(bet: number): Grade {
    const s = this.betSuggestion();
    return {
      kind: 'bet',
      chosen: String(bet),
      best: String(s.amount),
      correct: bet === s.amount,
      reason: `ramp: ${s.units} unit${s.units === 1 ? '' : 's'} at true count ${signed(s.trueCount, 1)}`,
      fromCount: s.units > 1,
    };
  }

  recommendation(): Recommendation {
    if (!this.round || this.round.phase !== 'player') throw new Error('No decision pending');
    return recommend(this.round.decisionContext(), this.trueCount());
  }

  insuranceAdvice(): { take: boolean; trueCount: number } {
    const trueCount = this.trueCount();
    return { take: shouldTakeInsurance(trueCount), trueCount };
  }

  act(action: Action): Grade {
    const rec = this.recommendation();
    this.round!.act(action);
    return this.record({
      kind: 'move',
      chosen: action,
      best: rec.action,
      correct: action === rec.action,
      reason: rec.reason,
      fromCount: rec.source === 'deviation',
    });
  }

  insure(take: boolean): Grade {
    if (!this.round || this.round.phase !== 'insurance') throw new Error('Insurance is not on offer');
    const advice = this.insuranceAdvice();
    this.round.insure(take);
    return this.record({
      kind: 'insurance',
      chosen: take ? 'insurance' : 'no insurance',
      best: advice.take ? 'insurance' : 'no insurance',
      correct: take === advice.take,
      reason: `take insurance only at true count +3 or higher; now ${signed(advice.trueCount, 1)}`,
      fromCount: advice.take,
    });
  }

  /** Pay the settled round and fold its cards into the count; shuffle if the cut card came out. */
  finish(): RoundResult | null {
    const round = this.round;
    if (!round || this.finished || round.phase !== 'settled') return null;
    if (this.shoe.midRoundReshuffles !== this.reshufflesAtDeal) {
      // Discards went back into the shoe mid-round, so the count no longer describes what is left.
      this.shoeCount.reset();
    } else {
      for (const card of round.visibleCards) this.shoeCount.observe(card.rank);
    }
    const { result } = round;
    this.bankroll += result.net;
    this.stats.rounds++;
    this.stats.net += result.net;
    this.finished = true;
    if (this.shoe.needsShuffle) {
      this.shoe.shuffle();
      this.shoeCount.reset();
      this.justShuffled = true;
    }
    return result;
  }

  /** Between rounds: compare the player's running count with the true running count. */
  checkCount(answer: number): { correct: boolean; actual: number } {
    const actual = this.runningCount();
    const correct = answer === actual;
    this.stats.countChecks++;
    if (correct) this.stats.correctCounts++;
    return { correct, actual };
  }

  rebuy(): void {
    this.bankroll += BUY_IN;
  }

  private record(grade: Grade): Grade {
    this.stats.decisions++;
    if (grade.correct) this.stats.correctDecisions++;
    return grade;
  }
}

export function signed(n: number, digits = 0): string {
  const text = Math.abs(n).toFixed(digits);
  if (Number(text) === 0) return digits ? (0).toFixed(digits) : '0';
  return `${n > 0 ? '+' : '−'}${text}`;
}
