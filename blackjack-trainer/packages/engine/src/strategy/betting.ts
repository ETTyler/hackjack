export interface RampStep {
  /** Applies when floor(true count) >= this value. */
  minTrueCount: number;
  units: number;
}

/** Starting Hi-Lo ramp from the project plan: 1–12 unit spread. Tune from simulation. */
export const DEFAULT_RAMP: readonly RampStep[] = [
  { minTrueCount: Number.NEGATIVE_INFINITY, units: 1 },
  { minTrueCount: 2, units: 2 },
  { minTrueCount: 3, units: 4 },
  { minTrueCount: 4, units: 8 },
  { minTrueCount: 5, units: 12 },
];

export function betUnits(trueCount: number, ramp: readonly RampStep[] = DEFAULT_RAMP): number {
  const tc = Math.floor(trueCount);
  let units = ramp[0]?.units ?? 1;
  for (const step of ramp) if (tc >= step.minTrueCount) units = step.units;
  return units;
}
