import { describe, expect, it } from 'vitest';
import { HI_LO, RunningCount, Shoe, WONG_HALVES, createRng } from '../src';

describe('counting systems', () => {
  for (const system of [HI_LO, WONG_HALVES]) {
    it(`${system.name} is balanced over a full shoe`, () => {
      const shoe = new Shoe(8, 1, createRng(7));
      const count = new RunningCount(system);
      while (shoe.cardsRemaining > 0) count.observe(shoe.draw().rank);
      expect(count.value).toBeCloseTo(0, 10);
    });
  }
  it('converts running count to true count', () => {
    const count = new RunningCount();
    for (const r of ['2', '3', '4', '5', '6', '2'] as const) count.observe(r);
    expect(count.trueCount(2)).toBe(3);
  });
});
