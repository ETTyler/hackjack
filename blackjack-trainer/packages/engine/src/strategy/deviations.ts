import { rankValue } from '../cards';
import { evaluate, isPair } from '../hand';
import type { Rules } from '../rules';
import type { Action, DecisionContext } from './types';

/**
 * Hi-Lo index plays for multi-deck shoes.
 * At a true count >= index the player takes `atOrAbove`, otherwise `below`.
 *
 * `index` is the S17 index, verified against the Wizard of Odds Hi-Lo guide (six-deck S17).
 * `h17Index` is set only where the H17 index differs, from Blackjack Trainer's H17 deviation chart
 * (six-deck H17, after Schlesinger) and cross-checked against blackjackstrategy.io. See test/deviations.test.ts.
 */
export interface Deviation {
  name: string;
  hand: { kind: 'hard' | 'pair'; value: number };
  dealerUp: number; // 2–11, 11 = ace
  index: number;
  h17Index?: number;
  atOrAbove: Action;
  below: Action;
}

/** The index that applies under these rules: the H17 index when the dealer hits soft 17 and one is listed. */
export function deviationIndex(d: { index: number; h17Index?: number }, rules: Rules): number {
  return rules.dealerHitsSoft17 && d.h17Index !== undefined ? d.h17Index : d.index;
}

/** Illustrious 18 (insurance handled separately by shouldTakeInsurance). */
export const ILLUSTRIOUS_18: readonly Deviation[] = [
  { name: '16 vs 10', hand: { kind: 'hard', value: 16 }, dealerUp: 10, index: 0, atOrAbove: 'stand', below: 'hit' },
  { name: '15 vs 10', hand: { kind: 'hard', value: 15 }, dealerUp: 10, index: 4, atOrAbove: 'stand', below: 'hit' },
  { name: '10,10 vs 5', hand: { kind: 'pair', value: 10 }, dealerUp: 5, index: 5, atOrAbove: 'split', below: 'stand' },
  { name: '10,10 vs 6', hand: { kind: 'pair', value: 10 }, dealerUp: 6, index: 4, atOrAbove: 'split', below: 'stand' },
  { name: '10 vs 10', hand: { kind: 'hard', value: 10 }, dealerUp: 10, index: 4, atOrAbove: 'double', below: 'hit' },
  { name: '12 vs 3', hand: { kind: 'hard', value: 12 }, dealerUp: 3, index: 2, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 2', hand: { kind: 'hard', value: 12 }, dealerUp: 2, index: 3, atOrAbove: 'stand', below: 'hit' },
  { name: '11 vs A', hand: { kind: 'hard', value: 11 }, dealerUp: 11, index: 1, h17Index: -1, atOrAbove: 'double', below: 'hit' },
  { name: '9 vs 2', hand: { kind: 'hard', value: 9 }, dealerUp: 2, index: 1, atOrAbove: 'double', below: 'hit' },
  { name: '10 vs A', hand: { kind: 'hard', value: 10 }, dealerUp: 11, index: 4, h17Index: 3, atOrAbove: 'double', below: 'hit' },
  { name: '9 vs 7', hand: { kind: 'hard', value: 9 }, dealerUp: 7, index: 3, atOrAbove: 'double', below: 'hit' },
  { name: '16 vs 9', hand: { kind: 'hard', value: 16 }, dealerUp: 9, index: 5, atOrAbove: 'stand', below: 'hit' },
  { name: '13 vs 2', hand: { kind: 'hard', value: 13 }, dealerUp: 2, index: -1, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 4', hand: { kind: 'hard', value: 12 }, dealerUp: 4, index: 0, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 5', hand: { kind: 'hard', value: 12 }, dealerUp: 5, index: -2, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 6', hand: { kind: 'hard', value: 12 }, dealerUp: 6, index: -1, h17Index: -3, atOrAbove: 'stand', below: 'hit' },
  { name: '13 vs 3', hand: { kind: 'hard', value: 13 }, dealerUp: 3, index: -2, atOrAbove: 'stand', below: 'hit' },
];

/** Fab 4 late-surrender index plays: surrender at or above the index. */
export const FAB_4: readonly { name: string; total: number; dealerUp: number; index: number; h17Index?: number }[] = [
  { name: '14 vs 10', total: 14, dealerUp: 10, index: 3 },
  { name: '15 vs 10', total: 15, dealerUp: 10, index: 0 },
  { name: '15 vs 9', total: 15, dealerUp: 9, index: 2 },
  { name: '15 vs A', total: 15, dealerUp: 11, index: 1, h17Index: -1 },
];

export const INSURANCE_INDEX = 3;

export function shouldTakeInsurance(trueCount: number): boolean {
  return trueCount >= INSURANCE_INDEX;
}

/** The Fab 4 entry governing this hand's surrender decision, if any. */
export function findSurrenderDeviation(ctx: DecisionContext) {
  const { total, soft } = evaluate(ctx.cards);
  if (soft || ctx.cards.length !== 2) return undefined;
  const up = rankValue(ctx.dealerUp);
  return FAB_4.find((d) => d.total === total && d.dealerUp === up);
}

/** The Illustrious 18 entry matching this hand, if any, ignoring entries whose action isn't available. */
export function findPlayDeviation(ctx: DecisionContext): Deviation | undefined {
  const up = rankValue(ctx.dealerUp);
  const { total, soft } = evaluate(ctx.cards);
  const pair = isPair(ctx.cards) && ctx.canSplit;
  return ILLUSTRIOUS_18.find((d) => {
    if (d.dealerUp !== up) return false;
    const matches =
      d.hand.kind === 'pair' ? pair && rankValue(ctx.cards[0]!) === d.hand.value : !soft && total === d.hand.value;
    if (!matches) return false;
    if ((d.atOrAbove === 'double' || d.below === 'double') && !ctx.canDouble) return false;
    return true;
  });
}
