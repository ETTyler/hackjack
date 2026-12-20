import {
  CompositionTracker,
  Round,
  RunningCount,
  Shoe,
  betUnits,
  compositionFeatures,
  createRng,
  equivalentTrueCount,
  exactInsurance,
  exactRecommend,
  recommend,
  shouldTakeInsurance,
  type EdgeModel,
  type Rules,
} from '@bj/engine';
import { addToFit, emptyFit, emptyTally, type Tally } from './tally';

/**
 * flat: 1 unit every round, basic strategy, never insures (the house-edge control).
 * ramp: bet ramp from the true count, basic strategy, never insures.
 * counter: bet ramp plus Illustrious 18 / Fab 4 index plays and insurance at the index.
 * exact-flat: 1 unit, every decision and insurance computed from the exact cards left.
 * exact-play: the Hi-Lo bet ramp, with exact decisions and insurance.
 * perfect: bets from the exact-composition edge estimate (same ramp), with exact decisions and insurance.
 */
export type StrategyName = 'flat' | 'ramp' | 'counter' | 'exact-flat' | 'exact-play' | 'perfect';
export const STRATEGIES: readonly StrategyName[] = ['flat', 'ramp', 'counter', 'exact-flat', 'exact-play', 'perfect'];
const EXACT: readonly StrategyName[] = ['exact-flat', 'exact-play', 'perfect'];

/** The value held out of the edge fit as its reference (8s, whose effect on the edge is near zero). */
export const REFERENCE_VALUE = 7;

export interface Job {
  rules: Rules;
  strategy: StrategyName;
  rounds: number;
  seed: number;
  /** Rounds per session for drawdown and risk-of-ruin tracking. */
  sessionLength: number;
  /** Bankroll in units; a session is ruined once its running result reaches -bankroll. */
  bankroll: number;
  /** Needed by the perfect strategy: the fitted exact-composition edge model. */
  edgeModel?: EdgeModel;
  /** Collect sums for fitting the edge model (use with a flat bet). */
  calibrate?: boolean;
}

/**
 * Play `job.rounds` rounds from one seeded shoe and tally the results. Pure: no I/O, no globals.
 * `onProgress`, if given, receives the running tally every `every` rounds (the live object: copy it to keep it).
 */
export function playChunk(job: Job, onProgress?: (tally: Tally) => void, every = 10_000): Tally {
  const { rules, strategy } = job;
  const exact = EXACT.includes(strategy);
  if (strategy === 'perfect' && !job.edgeModel) throw new Error('The perfect strategy needs an edge model: run calibrate first');
  const shoe = new Shoe(rules.decks, rules.penetration, createRng(job.seed));
  const count = new RunningCount();
  const cards = new CompositionTracker(rules.decks);
  const trueCount = () => count.trueCount(shoe.estimateDecksRemaining());
  const tally = emptyTally();
  if (job.calibrate) tally.fit = emptyFit(10);

  let result = 0;
  let peak = 0;
  let drawdown = 0;
  let ruined = false;
  let played = 0;

  for (let i = 0; i < job.rounds; i++) {
    if (shoe.needsShuffle) {
      shoe.shuffle();
      count.reset();
      cards.reset();
    }
    const units =
      strategy === 'flat' || strategy === 'exact-flat'
        ? 1
        : strategy === 'perfect'
          ? betUnits(equivalentTrueCount(job.edgeModel!, cards.unseen))
          : betUnits(trueCount());
    const features = job.calibrate ? compositionFeatures(cards.unseen, rules.decks) : undefined;
    const tcBefore = job.calibrate ? trueCount() : 0;

    let reshuffles = shoe.midRoundReshuffles;
    const round = new Round(shoe, rules, units);
    let counted = 0;
    const sync = () => {
      if (shoe.midRoundReshuffles !== reshuffles) {
        // Discards went back into play mid-round: what was counted no longer describes the cards left.
        reshuffles = shoe.midRoundReshuffles;
        count.reset();
        cards.reset();
        counted = round.visibleCards.length;
        return;
      }
      const seen = round.visibleCards;
      for (; counted < seen.length; counted++) {
        count.observe(seen[counted]!.rank);
        cards.observe(seen[counted]!.rank);
      }
    };
    sync();

    if (round.phase === 'insurance') {
      const take = exact ? exactInsurance(cards.unseen) : strategy === 'counter' && shouldTakeInsurance(trueCount());
      round.insure(take);
      sync();
    }
    while (round.phase === 'player') {
      const ctx = round.decisionContext();
      const action = exact
        ? exactRecommend(ctx, cards.unseen).action
        : recommend(ctx, strategy === 'counter' ? trueCount() : undefined).action;
      round.act(action);
      sync();
    }
    sync();

    const net = round.result.net;
    tally.rounds++;
    tally.wagered += units;
    tally.net += net;
    tally.sumSquares += net * net;
    if (tally.fit && features) {
      addToFit(tally.fit, [1, ...features.filter((_, k) => k !== REFERENCE_VALUE)], tcBefore, net / units);
    }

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
    if (onProgress && (i + 1) % every === 0 && i + 1 < job.rounds) onProgress(tally);
  }
  return tally;
}
