import {
  Round,
  RunningCount,
  Shoe,
  betUnits,
  createRng,
  recommend,
  shouldTakeInsurance,
  type Rules,
} from '@bj/engine';
import { emptyTally, type Tally } from './tally';

/**
 * flat: 1 unit every round, basic strategy, never insures (the house-edge control).
 * ramp: bet ramp from the true count, basic strategy, never insures.
 * counter: bet ramp plus Illustrious 18 / Fab 4 index plays and insurance at the index.
 */
export type StrategyName = 'flat' | 'ramp' | 'counter';
export const STRATEGIES: readonly StrategyName[] = ['flat', 'ramp', 'counter'];

export interface Job {
  rules: Rules;
  strategy: StrategyName;
  rounds: number;
  seed: number;
  /** Rounds per session for drawdown and risk-of-ruin tracking. */
  sessionLength: number;
  /** Bankroll in units; a session is ruined once its running result reaches -bankroll. */
  bankroll: number;
}

/** Play `job.rounds` rounds from one seeded shoe and tally the results. Pure: no I/O, no globals. */
export function playChunk(job: Job): Tally {
  const { rules, strategy } = job;
  const shoe = new Shoe(rules.decks, rules.penetration, createRng(job.seed));
  const count = new RunningCount();
  const trueCount = () => count.trueCount(shoe.estimateDecksRemaining());
  const tally = emptyTally();

  let result = 0;
  let peak = 0;
  let drawdown = 0;
  let ruined = false;
  let played = 0;

  for (let i = 0; i < job.rounds; i++) {
    if (shoe.needsShuffle) {
      shoe.shuffle();
      count.reset();
    }
    const units = strategy === 'flat' ? 1 : betUnits(trueCount());
    const reshuffles = shoe.midRoundReshuffles;
    const round = new Round(shoe, rules, units);
    let counted = 0;
    const sync = () => {
      const seen = round.visibleCards;
      for (; counted < seen.length; counted++) count.observe(seen[counted]!.rank);
    };
    sync();

    if (round.phase === 'insurance') {
      round.insure(strategy === 'counter' && shouldTakeInsurance(trueCount()));
      sync();
    }
    while (round.phase === 'player') {
      const tc = strategy === 'counter' ? trueCount() : undefined;
      round.act(recommend(round.decisionContext(), tc).action);
      sync();
    }

    // Discards went back into play mid-round: the count no longer describes the cards left.
    if (shoe.midRoundReshuffles !== reshuffles) count.reset();

    const net = round.result.net;
    tally.rounds++;
    tally.wagered += units;
    tally.net += net;
    tally.sumSquares += net * net;

    result += net;
    if (result > peak) peak = result;
    if (peak - result > drawdown) drawdown = peak - result;
    if (result <= -job.bankroll) ruined = true;
    if (++played === job.sessionLength) {
      tally.drawdowns.push(drawdown);
      if (ruined) tally.ruinedSessions++;
      result = peak = drawdown = played = 0;
      ruined = false;
    }
  }
  return tally;
}
