import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  FAB_4,
  ILLUSTRIOUS_18,
  INSURANCE_INDEX,
  deviationIndex,
  recommend,
  shouldTakeInsurance,
  type Action,
  type Rank,
} from '../src';
import { ctx } from './helpers';

/**
 * Hi-Lo index plays as published in the Wizard of Odds Hi-Lo guide, sections "Illustrious 18" and
 * "Fab 4 Surrenders" (wizardofodds.com/games/blackjack/card-counting/high-low/), written out
 * independently of src/strategy/deviations.ts. The guide's indices come from a six-deck S17 game.
 *
 * Rule from the guide: at or above the index take the listed play; below it, hit. The one exception is
 * 10,10, where "below" means the basic strategy play for a hard 20 (stand).
 */
interface PublishedPlay {
  name: string;
  cards: Rank[];
  dealerUp: Rank;
  index: number;
  atOrAbove: Action;
  below: Action;
}

const ILLUSTRIOUS_18_PUBLISHED: PublishedPlay[] = [
  // 1. Insurance at +3 is tested separately below.
  { name: '16 vs 10', cards: ['T', '6'], dealerUp: 'T', index: 0, atOrAbove: 'stand', below: 'hit' },
  { name: '15 vs 10', cards: ['T', '5'], dealerUp: 'T', index: 4, atOrAbove: 'stand', below: 'hit' },
  { name: '10,10 vs 5', cards: ['T', 'T'], dealerUp: '5', index: 5, atOrAbove: 'split', below: 'stand' },
  { name: '10,10 vs 6', cards: ['T', 'T'], dealerUp: '6', index: 4, atOrAbove: 'split', below: 'stand' },
  { name: '10 vs 10', cards: ['6', '4'], dealerUp: 'T', index: 4, atOrAbove: 'double', below: 'hit' },
  { name: '12 vs 3', cards: ['T', '2'], dealerUp: '3', index: 2, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 2', cards: ['T', '2'], dealerUp: '2', index: 3, atOrAbove: 'stand', below: 'hit' },
  { name: '11 vs A', cards: ['6', '5'], dealerUp: 'A', index: 1, atOrAbove: 'double', below: 'hit' },
  { name: '9 vs 2', cards: ['5', '4'], dealerUp: '2', index: 1, atOrAbove: 'double', below: 'hit' },
  { name: '10 vs A', cards: ['6', '4'], dealerUp: 'A', index: 4, atOrAbove: 'double', below: 'hit' },
  { name: '9 vs 7', cards: ['5', '4'], dealerUp: '7', index: 3, atOrAbove: 'double', below: 'hit' },
  { name: '16 vs 9', cards: ['T', '6'], dealerUp: '9', index: 5, atOrAbove: 'stand', below: 'hit' },
  { name: '13 vs 2', cards: ['T', '3'], dealerUp: '2', index: -1, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 4', cards: ['T', '2'], dealerUp: '4', index: 0, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 5', cards: ['T', '2'], dealerUp: '5', index: -2, atOrAbove: 'stand', below: 'hit' },
  { name: '12 vs 6', cards: ['T', '2'], dealerUp: '6', index: -1, atOrAbove: 'stand', below: 'hit' },
  { name: '13 vs 3', cards: ['T', '3'], dealerUp: '3', index: -2, atOrAbove: 'stand', below: 'hit' },
];

const FAB_4_PUBLISHED: PublishedPlay[] = [
  { name: '14 vs 10', cards: ['T', '4'], dealerUp: 'T', index: 3, atOrAbove: 'surrender', below: 'hit' },
  { name: '15 vs 10', cards: ['T', '5'], dealerUp: 'T', index: 0, atOrAbove: 'surrender', below: 'hit' },
  { name: '15 vs 9', cards: ['T', '5'], dealerUp: '9', index: 2, atOrAbove: 'surrender', below: 'hit' },
  { name: '15 vs A', cards: ['T', '5'], dealerUp: 'A', index: 1, atOrAbove: 'surrender', below: 'hit' },
];

/**
 * H17 indices (six-deck, dealer hits soft 17) from Blackjack Trainer's H17 deviation chart
 * (blackjacktrainer.fyi/charts/deviations, after Schlesinger), every row written out. blackjackstrategy.io's
 * own H17 tables agree on every changed index; the one disagreement between them is 16 vs 9 (+5 here, +6 there).
 * Insurance stays at +3.
 */
const H17_INDEX: Record<string, number> = {
  '16 vs 10': 0, '15 vs 10': 4, '10,10 vs 5': 5, '10,10 vs 6': 4, '10 vs 10': 4, '12 vs 3': 2, '12 vs 2': 3,
  '11 vs A': -1, '9 vs 2': 1, '10 vs A': 3, '9 vs 7': 3, '16 vs 9': 5, '13 vs 2': -1, '12 vs 4': 0,
  '12 vs 5': -2, '12 vs 6': -3, '13 vs 3': -2,
};
const H17_FAB_4_INDEX: Record<string, number> = { '14 vs 10': 3, '15 vs 9': 2, '15 vs 10': 0, '15 vs A': -1 };

const byName = <T extends { name: string }>(list: readonly T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));

describe('index plays match the Wizard of Odds Hi-Lo guide', () => {
  it('the engine lists exactly the published Illustrious 18 indices', () => {
    expect(byName(ILLUSTRIOUS_18).map((d) => [d.name, d.index, d.atOrAbove, d.below])).toEqual(
      byName(ILLUSTRIOUS_18_PUBLISHED).map((p) => [p.name, p.index, p.atOrAbove, p.below]),
    );
  });

  it('the engine lists exactly the published Fab 4 indices', () => {
    expect(byName(FAB_4).map((d) => [d.name, d.index])).toEqual(byName(FAB_4_PUBLISHED).map((p) => [p.name, p.index]));
  });

  it('takes insurance at +3 and above', () => {
    expect(INSURANCE_INDEX).toBe(3);
    expect(shouldTakeInsurance(3)).toBe(true);
    expect(shouldTakeInsurance(2.99)).toBe(false);
  });

  describe('Illustrious 18: the play switches exactly at the index (S17, no surrender)', () => {
    for (const p of ILLUSTRIOUS_18_PUBLISHED) {
      it(p.name, () => {
        const hand = ctx(p.cards, p.dealerUp);
        expect(recommend(hand, p.index).action).toBe(p.atOrAbove);
        expect(recommend(hand, p.index + 3).action).toBe(p.atOrAbove);
        expect(recommend(hand, p.index - 0.01).action).toBe(p.below);
        expect(recommend(hand, p.index - 3).action).toBe(p.below);
      });
    }
  });

  describe('Fab 4: surrender switches exactly at the index (S17, late surrender)', () => {
    for (const p of FAB_4_PUBLISHED) {
      it(p.name, () => {
        const hand = ctx(p.cards, p.dealerUp, { rules: { surrender: 'late' } });
        expect(recommend(hand, p.index).action).toBe(p.atOrAbove);
        expect(recommend(hand, p.index + 3).action).toBe(p.atOrAbove);
        expect(recommend(hand, p.index - 0.01).action).toBe(p.below);
      });
    }
  });

  it('labels index plays as deviations only when they differ from basic strategy', () => {
    const hand = ctx(['T', '6'], 'T');
    expect(recommend(hand, 1)).toMatchObject({ action: 'stand', source: 'deviation' });
    expect(recommend(hand, -1)).toMatchObject({ action: 'hit', source: 'basic' });
  });
});

describe('H17 index plays match the published H17 chart', () => {
  const h17 = { ...DEFAULT_RULES, dealerHitsSoft17: true };

  it('uses the H17 index for every Illustrious 18 and Fab 4 play', () => {
    expect(byName(ILLUSTRIOUS_18).map((d) => [d.name, deviationIndex(d, h17)])).toEqual(
      Object.entries(H17_INDEX).sort(([a], [b]) => a.localeCompare(b)),
    );
    expect(byName(FAB_4).map((d) => [d.name, deviationIndex(d, h17)])).toEqual(
      Object.entries(H17_FAB_4_INDEX).sort(([a], [b]) => a.localeCompare(b)),
    );
  });

  describe('Illustrious 18: the play switches exactly at the H17 index', () => {
    for (const p of ILLUSTRIOUS_18_PUBLISHED) {
      const index = H17_INDEX[p.name]!;
      it(`${p.name} at ${index}`, () => {
        const hand = ctx(p.cards, p.dealerUp, { rules: { dealerHitsSoft17: true } });
        expect(recommend(hand, index).action).toBe(p.atOrAbove);
        expect(recommend(hand, index - 0.01).action).toBe(p.below);
      });
    }
  });

  describe('Fab 4: surrender switches exactly at the H17 index', () => {
    for (const p of FAB_4_PUBLISHED) {
      const index = H17_FAB_4_INDEX[p.name]!;
      it(`${p.name} at ${index}`, () => {
        const hand = ctx(p.cards, p.dealerUp, { rules: { dealerHitsSoft17: true, surrender: 'late' } });
        expect(recommend(hand, index).action).toBe(p.atOrAbove);
        expect(recommend(hand, index - 0.01).action).toBe(p.below);
      });
    }
  });

  it('doubles 11 vs A at a neutral count under H17 (regression: S17 index said hit)', () => {
    const hand = ctx(['6', '5'], 'A', { rules: { dealerHitsSoft17: true } });
    expect(recommend(hand).action).toBe('double');
    expect(recommend(hand, 0)).toMatchObject({ action: 'double', source: 'basic' });
    expect(recommend(hand, -1).action).toBe('double');
    expect(recommend(hand, -1.5)).toMatchObject({ action: 'hit', source: 'deviation' });
    // S17 is unchanged: hit below +1.
    expect(recommend(ctx(['6', '5'], 'A'), 0).action).toBe('hit');
  });
});
