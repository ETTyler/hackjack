import type { Rank } from '../cards';
import type { Rules } from '../rules';
import { compositionKey, compositionSize, indexPoints, rankIndex, withoutCard, type Composition } from './composition';

/**
 * Probabilities of the dealer's final hand: [17, 18, 19, 20, 21, bust, blackjack].
 * Blackjack is 0 when the dealer has already checked for it.
 */
export type DealerOutcomes = [number, number, number, number, number, number, number];

const best = (points: number, ace: boolean) => (ace && points + 10 <= 21 ? points + 10 : points);

/**
 * Exact odds of each dealer final hand, drawing without replacement from `unseen` (which includes the hole card).
 * With `peeked`, the dealer has checked for blackjack and does not have it, so an ace upcard cannot have a
 * ten underneath and a ten upcard cannot have an ace.
 */
export function dealerOutcomes(up: Rank, unseen: Composition, rules: Rules, peeked = true): DealerOutcomes {
  const memo = new Map<string, number[]>();
  const u = rankIndex(up);

  // Drawing to a finished hand from `comp`, holding `points` (aces as 1) with an ace if `ace`.
  const draw = (points: number, ace: boolean, comp: Composition): number[] => {
    const total = best(points, ace);
    const soft = ace && points + 10 <= 21;
    if (total > 21) return [0, 0, 0, 0, 0, 1, 0];
    if (total > 17 || (total === 17 && !(soft && rules.dealerHitsSoft17))) {
      const out = [0, 0, 0, 0, 0, 0, 0];
      out[total - 17] = 1;
      return out;
    }
    const key = `${points}|${ace ? 1 : 0}|${compositionKey(comp)}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const size = compositionSize(comp);
    const out = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 10; i++) {
      const n = comp[i]!;
      if (n === 0) continue;
      const next = draw(points + indexPoints(i), ace || i === 0, withoutCard(comp, i));
      for (let k = 0; k < 7; k++) out[k]! += (n / size) * next[k]!;
    }
    memo.set(key, out);
    return out;
  };

  // The hole card, conditioned on the peek.
  const excluded = peeked ? (u === 0 ? 9 : u === 9 ? 0 : -1) : -1;
  const pool = compositionSize(unseen) - (excluded >= 0 ? unseen[excluded]! : 0);
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 10; i++) {
    const n = unseen[i]!;
    if (n === 0 || i === excluded) continue;
    const points = indexPoints(u) + indexPoints(i);
    const ace = u === 0 || i === 0;
    const result = best(points, ace) === 21 ? [0, 0, 0, 0, 0, 0, 1] : draw(points, ace, withoutCard(unseen, i));
    for (let k = 0; k < 7; k++) out[k]! += (n / pool) * result[k]!;
  }
  return out as DealerOutcomes;
}
