import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  basicStrategy,
  exactInsurance,
  exactRecommend,
  fullComposition,
  moveValues,
  rankIndex,
  withoutCard,
  type Composition,
  type Rank,
  type Rules,
} from '../src';

const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T'];

function unseenAfter(cards: Rank[], decks = 8, base: Composition = fullComposition(decks)): Composition {
  return cards.reduce((c, r) => withoutCard(c, rankIndex(r)), base);
}
const ctx = (cards: Rank[], dealerUp: Rank, rules: Rules = DEFAULT_RULES, canSurrender = false) => ({
  cards,
  dealerUp,
  rules,
  canDouble: true,
  canSplit: true,
  canSurrender,
});

describe('exact strategy from the cards left', () => {
  it('agrees with basic strategy on a fresh 8-deck shoe, except on near-ties', () => {
    let disagree = 0;
    for (const rules of [DEFAULT_RULES, { ...DEFAULT_RULES, dealerHitsSoft17: true }]) {
      for (let a = 0; a < 10; a++) {
        for (let b = a; b < 10; b++) {
          for (const up of RANKS) {
            const cards = [RANKS[a]!, RANKS[b]!];
            if (cards.includes('A') && cards.includes('T')) continue; // blackjack: no decision
            const c = ctx(cards, up, rules);
            const unseen = unseenAfter([...cards, up]);
            const exact = exactRecommend(c, unseen).action;
            const basic = basicStrategy(c).action;
            if (exact !== basic) {
              disagree++;
              const v = moveValues(c, unseen);
              expect(v[exact]! - v[basic]!).toBeLessThan(0.002); // basic is never far behind
            }
          }
        }
      }
    }
    expect(disagree).toBeLessThanOrEqual(5); // of 1,080 decisions
  });

  it('stands on 16 against a 10 when the shoe is rich in tens, hits when it is poor in them', () => {
    let tenRich = unseenAfter(['T', '6', 'T'], 2);
    let tenPoor = unseenAfter(['T', '6', 'T'], 2);
    for (const r of ['2', '3', '4', '5', '6'] as Rank[]) for (let k = 0; k < 5; k++) tenRich = withoutCard(tenRich, rankIndex(r));
    for (let k = 0; k < 15; k++) tenPoor = withoutCard(tenPoor, 9);
    expect(exactRecommend(ctx(['T', '6'], 'T'), tenRich).action).toBe('stand');
    expect(exactRecommend(ctx(['T', '6'], 'T'), tenPoor).action).toBe('hit');
  });

  it('values surrender at exactly half a bet, and offers split only for pairs', () => {
    const late = { ...DEFAULT_RULES, surrender: 'late' as const };
    const v = moveValues(ctx(['T', '6'], 'T', late, true), unseenAfter(['T', '6', 'T']));
    expect(v.surrender).toBe(-0.5);
    expect(v.split).toBeUndefined();
    expect(moveValues(ctx(['8', '8'], '6'), unseenAfter(['8', '8', '6'])).split).toBeGreaterThan(0);
  });

  it('gives split aces one card each unless hitting split aces is allowed', () => {
    const unseen = unseenAfter(['A', 'A', '6']);
    const one = moveValues(ctx(['A', 'A'], '6'), unseen).split!;
    const hit = moveValues(ctx(['A', 'A'], '6', { ...DEFAULT_RULES, hitSplitAces: true }), unseen).split!;
    expect(hit).toBeGreaterThan(one);
  });

  it('takes insurance only when more than a third of the unseen cards are tens', () => {
    const fresh = fullComposition(8);
    expect(exactInsurance(fresh)).toBe(false); // 128 of 416
    let rich = fresh;
    for (let k = 0; k < 40; k++) rich = withoutCard(rich, rankIndex('5'));
    expect(exactInsurance(rich)).toBe(true); // 128 of 376
  });
});
