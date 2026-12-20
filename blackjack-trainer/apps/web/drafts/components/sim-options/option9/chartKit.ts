'use client';

import { useEffect, useRef, useState } from 'react';

/** Width of a container element, tracked with a ResizeObserver. */
export function useWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Clean tick values covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0];
  if (hi === lo) {
    hi = lo + 1;
    lo = lo - 1;
  }
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toFixed(10)));
  if (ticks[ticks.length - 1]! < hi) ticks.push(Number((ticks[ticks.length - 1]! + step).toFixed(10)));
  return ticks;
}

export const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) =>
  d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** Short tick label: 1200 → "1.2k", −0.5 → "−0.5". */
export function tickLabel(v: number, prefix = ''): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  let s: string;
  if (a >= 1e6) s = `${+(a / 1e6).toFixed(1)}M`;
  else if (a >= 1e4) s = `${+(a / 1e3).toFixed(0)}k`;
  else if (a >= 1e3) s = `${+(a / 1e3).toFixed(1)}k`;
  else if (a >= 10 || a === 0) s = `${+a.toFixed(0)}`;
  else s = `${+a.toFixed(2)}`;
  return `${sign}${prefix}${s}`;
}
