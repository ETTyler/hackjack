/** Number formatting shared by the simulator pages. */

const intFmt = new Intl.NumberFormat('en-GB');

/** 1234567 → "1,234,567". */
export const formatInt = (n: number) => intFmt.format(Math.round(n));

/** 1234567 → "1.2M", 25000 → "25k". */
export function formatCompact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `${+(n / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return String(Math.round(n));
}

/** Signed with a true minus sign: 0.375 → "+0.375", -0.4 → "−0.400". */
export function formatSigned(n: number, digits = 3): string {
  const s = Math.abs(n).toFixed(digits);
  if (Number(s) === 0) return s;
  return `${n < 0 ? '−' : '+'}${s}`;
}

/** Seconds → "42s", "3m 05s", "1h 02m". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** Parses "10M", "500k", "1e6", "1,000,000" → number, or null. */
export function parseCount(text: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?(?:e\d+)?)\s*([kKmMbB]?)\s*$/.exec(text.replace(/,/g, ''));
  if (!m) return null;
  const scale = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1;
  return Math.round(Number(m[1]) * scale);
}
