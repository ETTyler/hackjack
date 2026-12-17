import { describe, expect, it } from 'vitest';
import { compositionFeatures, equivalentTrueCount, estimateEdge, fullComposition, rankIndex, withoutCard, type EdgeModel } from '../src';

const model: EdgeModel = {
  decks: 2,
  intercept: -0.005,
  weights: [-0.006, 0.004, 0.004, 0.006, 0.007, 0.005, 0.003, 0, -0.002, -0.005],
  tcIntercept: -0.005,
  tcSlope: 0.005,
  rounds: 1,
};

describe('exact-composition edge model', () => {
  it('has no features on a fresh shoe, so the estimate is the off-the-top edge', () => {
    expect(compositionFeatures(fullComposition(2), 2).every((f) => Math.abs(f) < 1e-12)).toBe(true);
    expect(estimateEdge(model, fullComposition(2))).toBeCloseTo(-0.005, 12);
    expect(equivalentTrueCount(model, fullComposition(2))).toBeCloseTo(0, 12);
  });

  it('features always sum to zero and mark depleted values positive', () => {
    let c = fullComposition(2);
    for (let k = 0; k < 6; k++) c = withoutCard(c, rankIndex('5'));
    const f = compositionFeatures(c, 2);
    expect(f.reduce((s, x) => s + x, 0)).toBeCloseTo(0, 12);
    expect(f[rankIndex('5')]).toBeGreaterThan(0);
    expect(f[rankIndex('T')]).toBeLessThan(0);
  });

  it('raises the edge when fives are gone and lowers it when tens are gone', () => {
    let noFives = fullComposition(2);
    let noTens = fullComposition(2);
    for (let k = 0; k < 6; k++) noFives = withoutCard(noFives, rankIndex('5'));
    for (let k = 0; k < 20; k++) noTens = withoutCard(noTens, rankIndex('T'));
    expect(estimateEdge(model, noFives)).toBeGreaterThan(model.intercept);
    expect(estimateEdge(model, noTens)).toBeLessThan(model.intercept);
  });
});
