import { describe, expect, it } from 'vitest';
import { createRng, recommend, shouldTakeInsurance } from '@bj/engine';
import { drillDeck, flashcard, gradeTrueCount, runningCountOf, trueCountQuestion } from '../lib/drills';

describe('count-down drill', () => {
  it('deals a full shuffled deck that counts to zero', () => {
    const deck = drillDeck(1);
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => `${c.rank}${c.suit}`)).size).toBe(52);
    expect(runningCountOf(deck)).toBe(0);
    expect(drillDeck(1)).toEqual(deck);
    expect(drillDeck(2)).not.toEqual(deck);
  });

  it('can stop short of the full deck', () => {
    expect(drillDeck(1, 20)).toHaveLength(20);
  });
});

describe('true-count drill', () => {
  it('asks for half-deck estimates and true counts in a realistic range', () => {
    const rng = createRng(4);
    for (let i = 0; i < 500; i++) {
      const q = trueCountQuestion(rng);
      expect(q.decksLeft * 2).toBe(Math.round(q.decksLeft * 2));
      expect(q.decksLeft).toBeGreaterThanOrEqual(0.5);
      expect(q.decksLeft).toBeLessThanOrEqual(7.5);
      expect(q.trueCount).toBeGreaterThan(-5.1);
      expect(q.trueCount).toBeLessThan(9.1);
      expect(q.trueCount).toBeCloseTo(q.runningCount / q.decksLeft);
      expect(Math.abs(q.runningCount)).toBeLessThanOrEqual(((q.totalDecks - q.decksLeft) * 52) / 4);
    }
  });

  it('accepts answers within half a point', () => {
    const q = { runningCount: 9, decksLeft: 3.5, totalDecks: 8, trueCount: 9 / 3.5 };
    expect(gradeTrueCount(2.5, q)).toBe(true);
    expect(gradeTrueCount(3, q)).toBe(true);
    expect(gradeTrueCount(2, q)).toBe(false);
  });
});

describe('deviation flashcards', () => {
  it('always offers the right answer, and the answer is the engine recommendation', () => {
    const rng = createRng(8);
    const kinds = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      for (const h17 of [false, true]) {
        const card = flashcard(rng, h17);
        kinds.add(card.kind);
        expect(card.options).toContain(card.answer);
        expect(Math.abs(card.trueCount - card.index)).toBeLessThanOrEqual(2);
        if (card.kind === 'insurance') {
          expect(card.answer === 'take insurance').toBe(shouldTakeInsurance(card.trueCount));
        } else {
          const ctx = {
            cards: card.cards,
            dealerUp: card.dealerUp,
            rules: card.rules,
            canDouble: true,
            canSplit: card.kind === 'play',
            canSurrender: card.kind === 'surrender',
          };
          expect(recommend(ctx, card.trueCount).action).toBe(card.answer);
        }
      }
    }
    expect(kinds).toEqual(new Set(['play', 'surrender', 'insurance']));
  });

  it('uses the H17 index when the dealer hits soft 17', () => {
    const rng = createRng(3);
    for (let i = 0; i < 2000; i++) {
      const card = flashcard(rng, true);
      if (card.name === '11 vs A') {
        expect(card.index).toBe(-1);
        return;
      }
    }
    throw new Error('11 vs A never drawn');
  });
});
