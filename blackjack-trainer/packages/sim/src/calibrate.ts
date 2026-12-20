import { VALUE_LABELS, type EdgeModel, type Rules } from '@bj/engine';
import { REFERENCE_VALUE } from './play';
import type { FitSums } from './tally';

/** Solve A x = b by Gaussian elimination with partial pivoting; A is n×n, row-major. */
export function solve(a: readonly number[], b: readonly number[]): number[] {
  const n = b.length;
  const m = Array.from({ length: n }, (_, i) => [...a.slice(i * n, i * n + n), b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    const p = m[col]![col]!;
    if (Math.abs(p) < 1e-12) throw new Error('Singular system: not enough variety in the calibration rounds');
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]! / p;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

export interface FittedModel {
  model: EdgeModel;
  /** Standard error of each weight, indexed like the weights (the reference value has none). */
  weightErrors: (number | null)[];
}

/**
 * Fit the edge model from calibration sums: least squares of round result on the composition features,
 * then shift the weights so a full deck's worth of them sums to zero, as published effects of removal do.
 * The shift changes no prediction, because the features always sum to zero.
 */
export function fitEdgeModel(fit: FitSums, decks: number, resultVariance: number): FittedModel {
  const beta = solve(fit.xtx, fit.xty);
  const weights: number[] = [];
  for (let i = 0, k = 1; i < 10; i++) weights.push(i === REFERENCE_VALUE ? 0 : beta[k++]!);
  const perDeck = VALUE_LABELS.map((v) => (v === 'T' ? 16 : 4));
  const shift = weights.reduce((s, w, i) => s + w * perDeck[i]!, 0) / 52;
  const shifted = weights.map((w) => w - shift);

  // Standard errors from the diagonal of (XᵀX)⁻¹, scaled by the result variance.
  const d = fit.xty.length;
  const errors: (number | null)[] = [];
  for (let i = 0, k = 1; i < 10; i++) {
    if (i === REFERENCE_VALUE) {
      errors.push(null);
      continue;
    }
    const unit = new Array<number>(d).fill(0);
    unit[k] = 1;
    errors.push(Math.sqrt(resultVariance * solve(fit.xtx, unit)[k]!));
    k++;
  }

  const { sx, sxx, sy, sxy } = fit.tc;
  const n = fit.n;
  const tcSlope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const tcIntercept = (sy - tcSlope * sx) / n;
  return {
    model: { decks, intercept: beta[0]!, weights: shifted, tcIntercept, tcSlope, rounds: n },
    weightErrors: errors,
  };
}

/** Edge models are fitted per rule set; this is the file name (without folder) the CLI saves one under. */
export function edgeModelName(r: Rules): string {
  return `edge-model-${r.decks}d-${r.dealerHitsSoft17 ? 'h17' : 's17'}${r.doubleAfterSplit ? '' : '-nodas'}${r.surrender === 'late' ? '-ls' : ''}${r.resplitAces ? '-rsa' : ''}${r.resplit === 'none' ? '-noresplit' : ''}${r.blackjackPayout === 1.2 ? '-6to5' : ''}-pen${Math.round(r.penetration * 100)}.json`;
}
