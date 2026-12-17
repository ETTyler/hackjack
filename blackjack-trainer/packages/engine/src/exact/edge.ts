import { compositionSize, fullComposition, type Composition } from './composition';

/**
 * A linear estimate of the player's edge from the exact cards left: the effects-of-removal model.
 * Each card value has a weight, the change in edge when one card of that value per deck is missing
 * beyond its share. Weights are fitted by regression on simulated rounds (see packages/sim, calibrate),
 * so they match the exact rules played.
 */
export interface EdgeModel {
  decks: number;
  /** Edge, as a fraction of the bet, when every value is at its full-shoe share. */
  intercept: number;
  /** Edge change per card per deck missing, indexed A, 2–9, ten. One value is held at 0 as the reference. */
  weights: number[];
  /**
   * The Hi-Lo fit from the same rounds, edge ≈ tcIntercept + tcSlope × true count. It converts the estimate
   * into an equivalent true count, so the same bet ramp can be used with either method.
   */
  tcIntercept: number;
  tcSlope: number;
  rounds: number;
}

/** Per value: cards missing beyond its full-shoe share, per deck still to come. Positive = depleted. */
export function compositionFeatures(unseen: Composition, decks: number): number[] {
  const full = fullComposition(decks);
  const fullSize = compositionSize(full);
  const size = Math.max(1, compositionSize(unseen));
  return full.map((f, i) => 52 * (f / fullSize - unseen[i]! / size));
}

export function estimateEdge(model: EdgeModel, unseen: Composition): number {
  const x = compositionFeatures(unseen, model.decks);
  return x.reduce((edge, xi, i) => edge + model.weights[i]! * xi, model.intercept);
}

/** The Hi-Lo true count that predicts the same edge, for feeding the usual bet ramp. */
export function equivalentTrueCount(model: EdgeModel, unseen: Composition): number {
  return (estimateEdge(model, unseen) - model.tcIntercept) / model.tcSlope;
}
