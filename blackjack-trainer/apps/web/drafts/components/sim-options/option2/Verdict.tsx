'use client';

import { STRATEGY_COLOR, formatCompact, formatSigned, sessionMarkdown, type SessionState } from '../../../lib/sim';
import { BarsWithError } from './charts';
import { StatTiles } from './RunScreen';
import { LEVEL_WORDS, compareStats, formatMetric, formatMetricPlain, metricSe, metricValue, roundsToSeparate, zText } from './helpers';
import s from './wizard.module.css';

export function Verdict({ state, onSetup }: { state: SessionState; onSetup: () => void }) {
  const done = state.steps.filter((x) => x.kind === 'strategy' && x.result);
  const rows = done.map((x) => ({ step: x, stats: x.result!.stats }));
  const flat = rows.find((r) => r.step.strategy === 'flat');
  const best = rows.reduce<(typeof rows)[number] | undefined>((b, r) => (!b || r.stats.edgePct > b.stats.edgePct ? r : b), undefined);
  if (!best) return <div className={s.stepBody}><p className={s.muted}>No finished results yet.</p><button type="button" className={s.ghostBtn} onClick={onSetup}>Back to setup</button></div>;
  const base = flat && flat !== best ? flat : rows.find((r) => r !== best);
  const gap = base ? compareStats(best.stats, base.stats, 'ev') : null;
  const need = gap && gap.level !== 'clear' ? roundsToSeparate(best.stats.rounds, gap.z) : null;

  return (
    <div className={s.stepBody}>
      <header className={s.stepIntro}>
        <h1>The verdict</h1>
        <p>
          {best.step.label} did best at {formatMetric(best.stats.evPer100, 'ev')} per 100 hands ({formatSigned(best.stats.edgePct, 3)}% edge).
          {gap && base && (
            <>
              {' '}Against {base.step.label} that is a gap of {formatMetricPlain(gap.gap, 'ev')} — {LEVEL_WORDS[gap.level]} ({zText(gap.z)}).
              {need ? ` About ${formatCompact(need)} rounds per strategy would separate them clearly.` : ''}
            </>
          )}
        </p>
      </header>
      <section className={s.card}>
        <div className={s.cardHead}><h2>Player edge by strategy (±1 SE)</h2></div>
        <BarsWithError
          data={rows.map((r) => ({ id: r.step.id, label: r.step.label, color: STRATEGY_COLOR[r.step.strategy], value: metricValue(r.stats, 'edge'), se: metricSe(r.stats, 'edge') }))}
          format={(v) => `${formatSigned(v, 3)}%`}
          zeroLabel="Break-even 0"
          seLabel="1 SE"
        />
      </section>
      {rows.map((r) => (
        <section key={r.step.id} className={s.card}>
          <div className={s.cardHead}><h2>{r.step.label}</h2></div>
          <StatTiles stats={r.stats} />
        </section>
      ))}
      <div className={s.runActions}>
        <button type="button" className={s.ghostBtn} onClick={onSetup}>Back to setup</button>
        <button type="button" className={s.primaryBtn} onClick={() => void navigator.clipboard?.writeText(sessionMarkdown(state, 'Simulation results'))}>Copy Markdown</button>
      </div>
    </div>
  );
}
