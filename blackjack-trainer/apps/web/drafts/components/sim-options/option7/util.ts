import { useEffect, useRef, useState } from 'react';
import { formatCompact, formatSigned, type Stats } from '../../../lib/sim';

/** "+0.412%" with a true minus sign. */
export const pct = (n: number, digits = 3) => `${formatSigned(n, digits)}%`;

/** "± 0.051" for one standard error. */
export const se = (n: number, digits = 3) => `± ${n.toFixed(digits)}`;

/** Units with sign: "+1.23 u". */
export const units = (n: number, digits = 2) => `${formatSigned(n, digits)} u`;

/** Probability style percentage: "<0.1%", "3.2%", "100%". */
export function prob(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n <= 0) return '0%';
  if (n < 0.1) return '<0.1%';
  if (n >= 99.95) return '100%';
  return `${n < 10 ? n.toFixed(1) : n.toFixed(0)}%`;
}

export const n0Text = (s: Stats) => (s.n0 == null ? '— (EV ≤ 0)' : formatCompact(s.n0));

/** Whether drawdown and session ruin figures exist (at least one completed session). */
export const hasSessions = (s: Stats) => s.sessions > 0;

/** Rough rounds a second per worker, from lib/sim/README: counting ~300k–1M, exact strategies ~40× slower. */
export const ROUGH_RATE = { fast: 500_000, slow: 12_500 };

/** Average cards a round uses (player + dealer, including draws, splits): used only for the "≈ shoes" figure. */
export const CARDS_PER_ROUND = 5.4;

export function roundsPerShoe(decks: number, penetration: number): number {
  return Math.max(1, (decks * 52 * penetration) / CARDS_PER_ROUND);
}

/** Clean, symmetric-ish ticks over [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** Width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>(initial = 600): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
