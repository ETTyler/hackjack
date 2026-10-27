import { describe, expect, it } from 'vitest';
import { RANKS, Shoe, createRng } from '../src';

describe('Shoe', () => {
  it('builds 8 decks with 32 of each rank', () => {
    const shoe = new Shoe(8, 0.75, createRng(1));
    expect(shoe.size).toBe(416);
    const counts = new Map<string, number>();
    while (shoe.cardsRemaining > 0) {
      const c = shoe.draw();
      counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    }
    for (const r of RANKS) expect(counts.get(r)).toBe(32);
    expect(() => shoe.draw()).toThrow();
  });
  it('is reproducible from a seed', () => {
    const a = new Shoe(6, 0.75, createRng(42));
    const b = new Shoe(6, 0.75, createRng(42));
    for (let i = 0; i < 50; i++) expect(a.draw()).toEqual(b.draw());
  });
  it('flags the cut card at the set penetration', () => {
    const shoe = new Shoe(1, 0.5, createRng(3));
    for (let i = 0; i < 25; i++) shoe.draw();
    expect(shoe.needsShuffle).toBe(false);
    shoe.draw();
    expect(shoe.needsShuffle).toBe(true);
  });
  it('estimates decks remaining to the nearest half deck', () => {
    const shoe = new Shoe(8, 0.75, createRng(5));
    for (let i = 0; i < 100; i++) shoe.draw(); // 316 left ≈ 6.08 decks
    expect(shoe.estimateDecksRemaining()).toBe(6);
  });
});
