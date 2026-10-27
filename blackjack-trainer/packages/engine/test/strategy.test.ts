import { describe, expect, it } from 'vitest';
import { basicStrategy, betUnits, recommend, shouldTakeInsurance } from '../src';
import { ctx } from './helpers';

const act = (c: Parameters<typeof basicStrategy>[0]) => basicStrategy(c).action;

describe('basic strategy (8 decks, S17, DAS, no surrender)', () => {
  it('hard totals', () => {
    expect(act(ctx(['T', '6'], 'T'))).toBe('hit');
    expect(act(ctx(['T', '3'], '2'))).toBe('stand');
    expect(act(ctx(['T', '2'], '3'))).toBe('hit');
    expect(act(ctx(['6', '5'], 'A'))).toBe('hit');
    expect(act(ctx(['6', '4'], '9'))).toBe('double');
    expect(act(ctx(['5', '4'], '2'))).toBe('hit');
  });
  it('soft totals', () => {
    expect(act(ctx(['A', '7'], '2'))).toBe('stand');
    expect(act(ctx(['A', '7'], '9'))).toBe('hit');
    expect(act(ctx(['A', '7'], '4'))).toBe('double');
    expect(act(ctx(['A', '7'], '4', { canDouble: false }))).toBe('stand');
    expect(act(ctx(['A', '2'], '4'))).toBe('hit');
  });
  it('pairs', () => {
    expect(act(ctx(['A', 'A'], 'T'))).toBe('split');
    expect(act(ctx(['9', '9'], '7'))).toBe('stand');
    expect(act(ctx(['4', '4'], '5'))).toBe('split');
    expect(act(ctx(['4', '4'], '5', { rules: { doubleAfterSplit: false } }))).toBe('hit');
    expect(act(ctx(['5', '5'], '6'))).toBe('double');
    expect(act(ctx(['8', '8'], '5', { canSplit: false }))).toBe('stand');
  });
  it('rule toggles: H17 and surrender', () => {
    expect(act(ctx(['A', '7'], '2', { rules: { dealerHitsSoft17: true } }))).toBe('double');
    expect(act(ctx(['6', '5'], 'A', { rules: { dealerHitsSoft17: true } }))).toBe('double');
    expect(act(ctx(['T', '6'], 'T', { rules: { surrender: 'late' } }))).toBe('surrender');
    expect(act(ctx(['8', '8'], 'T', { rules: { surrender: 'late' } }))).toBe('split');
  });
});

describe('count-based deviations', () => {
  it('16 vs 10 stands at true count 0 or higher', () => {
    expect(recommend(ctx(['T', '6'], 'T'), 0).action).toBe('stand');
    expect(recommend(ctx(['T', '6'], 'T'), -0.5).action).toBe('hit');
  });
  it('12 vs 4 hits below 0', () => {
    expect(recommend(ctx(['T', '2'], '4'), -1).action).toBe('hit');
    expect(recommend(ctx(['T', '2'], '4'), 1).source).toBe('basic');
  });
  it('splits tens vs 6 at +4', () => {
    expect(recommend(ctx(['K', 'Q'], '6'), 4).action).toBe('split');
    expect(recommend(ctx(['K', 'Q'], '6'), 3.9).action).toBe('stand');
  });
  it('skips double deviations when doubling is unavailable', () => {
    expect(recommend(ctx(['5', '3', '2'], 'T'), 6).action).toBe('hit');
  });
  it('Fab 4 surrender plays', () => {
    const rules = { surrender: 'late' as const };
    expect(recommend(ctx(['T', '4'], 'T', { rules }), 3).action).toBe('surrender');
    expect(recommend(ctx(['T', '5'], 'T', { rules }), -1).action).toBe('hit');
    expect(recommend(ctx(['T', '6'], 'T', { rules }), -3).action).toBe('surrender');
  });
  it('insurance at +3', () => {
    expect(shouldTakeInsurance(3)).toBe(true);
    expect(shouldTakeInsurance(2.9)).toBe(false);
  });
});

describe('bet ramp', () => {
  it('follows the 1–12 spread', () => {
    expect(betUnits(-2)).toBe(1);
    expect(betUnits(1.9)).toBe(1);
    expect(betUnits(2)).toBe(2);
    expect(betUnits(3.5)).toBe(4);
    expect(betUnits(4)).toBe(8);
    expect(betUnits(9)).toBe(12);
  });
});
