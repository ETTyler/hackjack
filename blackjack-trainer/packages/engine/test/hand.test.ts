import { describe, expect, it } from 'vitest';
import { evaluate, isNatural, isPair } from '../src';

describe('hand evaluation', () => {
  it('counts soft and hard totals', () => {
    expect(evaluate(['A', '6'])).toEqual({ total: 17, soft: true });
    expect(evaluate(['A', '6', 'T'])).toEqual({ total: 17, soft: false });
    expect(evaluate(['A', 'A', '9'])).toEqual({ total: 21, soft: true });
    expect(evaluate(['K', 'Q', '5'])).toEqual({ total: 25, soft: false });
  });
  it('detects naturals and pairs', () => {
    expect(isNatural(['A', 'K'])).toBe(true);
    expect(isNatural(['7', '7', '7'])).toBe(false);
    expect(isPair(['J', 'Q'])).toBe(true);
    expect(isPair(['9', '8'])).toBe(false);
  });
});
