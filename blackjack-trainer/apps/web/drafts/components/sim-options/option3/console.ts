/** Pure helpers for the console: CLI-style text tables, time estimates and the event log. */
import {
  STRATEGY_INFO,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  type RunResult,
  type SessionState,
  type SimSettings,
  type Stats,
  type StepState,
} from '../../../lib/sim';

/** Rough single-worker speeds, for a pre-run estimate only (README: 300k–1M r/s counting, ~40× slower exact). */
const COUNT_RATE = 400_000;
const SLOW_FACTOR = 40;

const rateOf = (step: StepState) => step.result ? step.result.stats.rounds / Math.max(1e-6, step.result.seconds) : step.progress?.roundsPerSecond ?? 0;
const isSlow = (step: StepState) => step.kind === 'strategy' && STRATEGY_INFO[step.strategy].slow;

/**
 * Seconds left for the whole session: the running step's own ETA plus, for each queued step, its rounds at the
 * speed already measured for that kind of strategy (counting or exact), or derived from the other kind × 40.
 */
export function sessionEta(state: SessionState): number | null {
  if (state.status !== 'running') return null;
  const measured = { fast: 0, slow: 0 };
  for (const s of state.steps) {
    const r = rateOf(s);
    if (r > 0 && (s.status === 'done' || (s.progress && s.progress.seconds > 1))) measured[isSlow(s) ? 'slow' : 'fast'] = r;
  }
  const fast = measured.fast || measured.slow * SLOW_FACTOR;
  const slow = measured.slow || measured.fast / SLOW_FACTOR;
  let total = 0;
  for (const s of state.steps) {
    if (s.status === 'running') {
      if (s.progress?.etaSeconds == null) return null;
      total += s.progress.etaSeconds;
    } else if (s.status === 'queued') {
      const r = isSlow(s) ? slow : fast;
      if (!r) return null;
      total += s.rounds / r;
    }
  }
  return total;
}

/** A pre-run guess at how long the settings will take at typical speeds. */
export function roughEstimate(settings: SimSettings, steps: StepState[]): number {
  const w = Math.max(1, settings.workers);
  return steps.reduce((t, s) => t + s.rounds / ((isSlow(s) ? COUNT_RATE / SLOW_FACTOR : COUNT_RATE) * w), 0);
}

/** `[██████░░░░]` progress bar text. */
export function bar(fraction: number, width: number): { done: string; left: string } {
  const n = Math.max(0, Math.min(width, Math.round(fraction * width)));
  return { done: '█'.repeat(n), left: '░'.repeat(width - n) };
}

const n0Text = (s: Stats) => (s.n0 === null ? 'no edge' : formatInt(s.n0));

/** Pads cells into an aligned monospace table, with a rule under the header, as a terminal would print it. */
function textTable(head: string[], rows: string[][], right: boolean[]): string {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => (right[i] ? c.padStart(widths[i]!) : c.padEnd(widths[i]!))).join('  ').trimEnd();
  return [line(head), widths.map((w) => '─'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}

/** The `npm run perfect` report table, as the CLI prints it, plus a second table of the risk figures. */
export function reportTables(results: RunResult[]): { main: string; risk: string } {
  const label = (r: RunResult) => STRATEGY_INFO[r.config.strategy].name;
  const main = textTable(
    ['Strategy', 'Edge %', 'Avg bet', 'EV/100 u', 'SD/100 u', 'N0 rounds'],
    results.map((r) => {
      const s = r.stats;
      return [label(r), `${formatSigned(s.edgePct)} ± ${s.edgeSePct.toFixed(3)}`, s.avgBet.toFixed(2), formatSigned(s.evPer100, 2), s.sdPer100.toFixed(1), n0Text(s)];
    }),
    [false, true, true, true, true, true],
  );
  const risk = textTable(
    ['Strategy', 'RoR %', 'Sess ruin %', 'DD median u', 'DD p95 u', 'Sessions', 'Time', 'Rounds/s'],
    results.map((r) => {
      const s = r.stats;
      return [
        label(r),
        s.riskOfRuinPct.toFixed(2),
        s.sessionRuinPct.toFixed(2),
        formatInt(s.drawdownMedian),
        formatInt(s.drawdownP95),
        formatInt(s.sessions),
        formatDuration(r.seconds),
        formatCompact(s.rounds / Math.max(1e-6, r.seconds)),
      ];
    }),
    [false, true, true, true, true, true, true, true],
  );
  return { main, risk };
}

export type LogKind = 'info' | 'cmd' | 'step' | 'prog' | 'done' | 'model' | 'warn' | 'err';

export interface LogEntry {
  id: number;
  at: number;
  kind: LogKind;
  text: string;
}

/** One-line summary of a result, for the log. */
export function statLine(s: Stats): string {
  return `edge ${formatSigned(s.edgePct)}% ± ${s.edgeSePct.toFixed(3)} · EV/100 ${formatSigned(s.evPer100, 2)}u · SD/100 ${s.sdPer100.toFixed(1)} · avg bet ${s.avgBet.toFixed(2)} · N0 ${n0Text(s)} · RoR ${s.riskOfRuinPct.toFixed(1)}%`;
}

/**
 * Log lines for the change from `prev` to `next`: steps starting, 10% milestones, steps finishing with their
 * numbers, the edge model being fitted, and the session ending. `deciles` remembers milestones already logged.
 */
export function diffEvents(prev: SessionState, next: SessionState, deciles: Map<string, number>): { kind: LogKind; text: string }[] {
  const out: { kind: LogKind; text: string }[] = [];
  if (prev === next) return out;
  const sameRun = prev.startedAt === next.startedAt;
  const total = next.steps.length;

  next.steps.forEach((st, i) => {
    const before = sameRun ? (prev.steps[i]?.status ?? 'queued') : 'queued';
    const key = `${next.startedAt}:${st.id}`;
    const tag = `[${i + 1}/${total}] ${st.kind === 'calibrate' ? 'calibrate' : st.strategy}`;
    if (before === 'queued' && st.status !== 'queued') {
      const slow = st.kind === 'strategy' && STRATEGY_INFO[st.strategy].slow ? ' · exact strategy, ~40× slower' : '';
      out.push({
        kind: 'step',
        text:
          st.kind === 'calibrate'
            ? `${tag} started: fitting edge model on ${formatCompact(st.rounds)} flat-bet rounds (no model for these rules yet)`
            : `${tag} started: ${STRATEGY_INFO[st.strategy].name} · ${formatCompact(st.rounds)} rounds${slow}`,
      });
    }
    const p = st.progress;
    if (p && st.status === 'running') {
      const d = Math.floor(p.fraction * 10);
      if (d >= 1 && d < 10 && d > (deciles.get(key) ?? 0)) {
        deciles.set(key, d);
        out.push({
          kind: 'prog',
          text: `${tag} ${String(d * 10).padStart(3)}% · chunk ${p.chunksDone}/${p.chunksTotal} · ${formatCompact(p.roundsPerSecond)} r/s · edge ${formatSigned(p.stats.edgePct)}% ± ${p.stats.edgeSePct.toFixed(3)} · ETA ${p.etaSeconds == null ? '…' : formatDuration(p.etaSeconds)}`,
        });
      }
    }
    if (before !== 'done' && st.status === 'done' && st.result) {
      const r = st.result;
      out.push({ kind: 'done', text: `${tag} done in ${formatDuration(r.seconds)} (${formatCompact(r.stats.rounds / Math.max(1e-6, r.seconds))} r/s): ${statLine(r.stats)}` });
      if (st.kind === 'calibrate' && next.model) {
        const m = next.model.model;
        out.push({
          kind: 'model',
          text: `edge model fitted and saved in this browser: off the top ${formatSigned(100 * m.intercept)}%, Hi-Lo fit ${formatSigned(100 * m.tcIntercept)}% + ${(100 * m.tcSlope).toFixed(3)}% × TC`,
        });
      }
    }
    if (before !== 'stopped' && st.status === 'stopped') {
      out.push({ kind: 'warn', text: `${tag} stopped at ${((p?.fraction ?? 0) * 100).toFixed(1)}% (${formatInt(p?.roundsDone ?? 0)} rounds); partial figures are not in the report` });
    }
    if (before !== 'error' && st.status === 'error') out.push({ kind: 'err', text: `${tag} failed: ${st.error ?? 'unknown error'}` });
  });

  if (prev.status === 'running' && next.status !== 'running' && sameRun) {
    const secs = next.startedAt && next.finishedAt ? (next.finishedAt - next.startedAt) / 1000 : 0;
    if (next.status === 'done') out.push({ kind: 'done', text: `session complete: ${total} step${total === 1 ? '' : 's'} in ${formatDuration(secs)}` });
    else if (next.status === 'stopped') out.push({ kind: 'warn', text: `session stopped after ${formatDuration(secs)}` });
    else if (next.status === 'error') out.push({ kind: 'err', text: `session failed: ${next.error ?? 'unknown error'}` });
  }
  return out;
}
