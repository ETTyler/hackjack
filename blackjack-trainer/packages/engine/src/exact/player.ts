import { isPair } from '../hand';
import type { Action, DecisionContext, Recommendation } from '../strategy/types';
import { compositionKey, compositionSize, indexPoints, rankIndex, withoutCard, type Composition } from './composition';
import { dealerOutcomes } from './dealer';

/** Expected result of each available move, in original bets (+1 = win one bet, −0.5 = surrender). */
export type MoveValues = Partial<Record<Action, number>>;

const best = (points: number, ace: boolean) => (ace && points + 10 <= 21 ? points + 10 : points);

/**
 * Exact expected value of each move from the cards the player has not seen (`unseen`, hole card included).
 *
 * Two standard simplifications keep it fast enough for simulation, as in most published analysers:
 * - the dealer's outcome odds are worked out once from `unseen`, not again after each card the player draws;
 * - a split is valued as two independent hands, each played to its best, with no further resplits.
 * Cards the player may draw are taken from everything unseen, including the dealer's hole card.
 */
export function moveValues(ctx: DecisionContext, unseen: Composition): MoveValues {
  const { rules } = ctx;
  const dealer = dealerOutcomes(ctx.dealerUp, unseen, rules, true);
  const dealerBust = dealer[5];

  // Result of standing on `total` against the dealer's final hands.
  const standValue = (total: number): number => {
    if (total > 21) return -1;
    let ev = dealerBust;
    for (let d = 17; d <= 21; d++) {
      const p = dealer[d - 17]!;
      if (total > d) ev += p;
      else if (total < d) ev -= p;
    }
    return ev;
  };

  const memo = new Map<string, number>();
  // Best of standing and hitting from a hand of `points` (aces as 1), drawing from `comp`.
  const play = (points: number, ace: boolean, comp: Composition): number => {
    const total = best(points, ace);
    if (points > 21) return -1;
    if (total === 21) return standValue(21);
    const key = `${points}|${ace ? 1 : 0}|${compositionKey(comp)}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const value = Math.max(standValue(total), hitValue(points, ace, comp));
    memo.set(key, value);
    return value;
  };
  const hitValue = (points: number, ace: boolean, comp: Composition): number => {
    const size = compositionSize(comp);
    let ev = 0;
    for (let i = 0; i < 10; i++) {
      const n = comp[i]!;
      if (n > 0) ev += (n / size) * play(points + indexPoints(i), ace || i === 0, withoutCard(comp, i));
    }
    return ev;
  };
  const doubleValue = (points: number, ace: boolean, comp: Composition): number => {
    const size = compositionSize(comp);
    let ev = 0;
    for (let i = 0; i < 10; i++) {
      const n = comp[i]!;
      if (n > 0) ev += (n / size) * 2 * standValue(best(points + indexPoints(i), ace || i === 0));
    }
    return ev;
  };

  let points = 0;
  let ace = false;
  for (const r of ctx.cards) {
    const i = rankIndex(r);
    points += indexPoints(i);
    ace ||= i === 0;
  }

  const values: MoveValues = {
    stand: standValue(best(points, ace)),
    hit: hitValue(points, ace, unseen),
  };
  if (ctx.canDouble) values.double = doubleValue(points, ace, unseen);
  if (ctx.canSurrender && rules.surrender === 'late') values.surrender = -0.5;

  if (ctx.canSplit && isPair(ctx.cards)) {
    const c = rankIndex(ctx.cards[0]!);
    const size = compositionSize(unseen);
    let hand = 0;
    for (let i = 0; i < 10; i++) {
      const n = unseen[i]!;
      if (n === 0) continue;
      const comp = withoutCard(unseen, i);
      const p = indexPoints(c) + indexPoints(i);
      const a = c === 0 || i === 0;
      let v: number;
      if (c === 0 && !rules.hitSplitAces) v = standValue(best(p, a)); // one card each on split aces
      else {
        v = Math.max(standValue(best(p, a)), hitValue(p, a, comp));
        if (rules.doubleAfterSplit) v = Math.max(v, doubleValue(p, a, comp));
      }
      hand += (n / size) * v;
    }
    values.split = 2 * hand;
  }
  return values;
}

/** The move with the highest exact expected value. */
export function exactRecommend(ctx: DecisionContext, unseen: Composition): Recommendation {
  const values = moveValues(ctx, unseen);
  let action: Action = 'stand';
  for (const [a, v] of Object.entries(values) as [Action, number][]) if (v > values[action]!) action = a;
  const others = (Object.entries(values) as [Action, number][])
    .filter(([a]) => a !== action)
    .map(([a, v]) => `${a} ${v.toFixed(3)}`)
    .join(', ');
  return { action, source: 'exact', reason: `exact: ${action} ${values[action]!.toFixed(3)} (${others})` };
}

/** Insurance pays 2:1, so it is worth taking when more than a third of the unseen cards are tens. */
export function exactInsurance(unseen: Composition): boolean {
  return unseen[9]! / compositionSize(unseen) > 1 / 3;
}
