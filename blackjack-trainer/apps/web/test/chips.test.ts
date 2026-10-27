import { describe, expect, it } from 'vitest';
import { sumChips, toChips } from '../lib/chips';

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
