import type { HistoryPoint } from '../../../lib/sim';

/** Clean tick values covering [lo, hi], about `count` of them. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/**
 * Y range for edge-convergence charts. The first reports of a run have huge standard errors, so the range is
 * taken from the later part of each history (the earlier part is clipped), and always includes 0 (break-even).
 */
export function edgeDomain(series: readonly HistoryPoint[][], withBand: boolean): [number, number] {
  let lo = 0;
  let hi = 0;
  for (const pts of series) {
    if (!pts.length) continue;
    const last = pts.at(-1)!.rounds;
    const from = pts.filter((p) => p.rounds >= last * 0.15);
    for (const p of from.length ? from : pts.slice(-1)) {
      const se = withBand ? p.edgeSePct : 0;
      lo = Math.min(lo, p.edgePct - se);
      hi = Math.max(hi, p.edgePct + se);
    }
  }
  const pad = Math.max(0.05, (hi - lo) * 0.12);
  return [lo - pad, hi + pad];
}

/** The history point closest to `rounds` (histories are sorted by rounds). */
export function nearest(pts: readonly HistoryPoint[], rounds: number): HistoryPoint | undefined {
  if (!pts.length) return undefined;
  let a = 0;
  let b = pts.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (pts[m]!.rounds < rounds) a = m;
    else b = m;
  }
  return Math.abs(pts[a]!.rounds - rounds) <= Math.abs(pts[b]!.rounds - rounds) ? pts[a] : pts[b];
}

export const pct = (v: number, digits = 3) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(digits)}%`;
