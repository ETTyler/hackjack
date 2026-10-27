import { describe, expect, it } from 'vitest';
import { chipTier, sumChips, toChips } from '../lib/chips';

describe('toChips', () => {
  it('uses the fewest chips, largest first', () => {
    expect(toChips(40)).toEqual([25, 10, 5]);
    expect(toChips(120)).toEqual([100, 10, 10]);
    expect(toChips(15)).toEqual([10, 5]);
    expect(toChips(12)).toEqual([10, 1, 1]);
  });

  it('always adds back up to the amount', () => {
    for (let n = 0; n <= 500; n++) expect(sumChips(toChips(n))).toBe(n);
  });

  it('returns no chips for nothing or less', () => {
    expect(toChips(0)).toEqual([]);
    expect(toChips(-5)).toEqual([]);
  });
});

describe('chipTier', () => {
  it('colours a total by the largest denomination it reaches', () => {
    expect([1, 5, 9, 10, 24, 25, 49, 50, 99, 100, 499, 500, 999, 1000, 5000].map(chipTier)).toEqual([
      1, 5, 5, 10, 10, 25, 25, 50, 50, 100, 100, 500, 500, 1000, 1000,
    ]);
  });
});
