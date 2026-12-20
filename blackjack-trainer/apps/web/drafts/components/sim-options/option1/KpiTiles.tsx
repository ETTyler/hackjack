'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, formatSigned, type Stats, type StepState, type StrategyName } from '../../../lib/sim';
import { edgeWord, fmtPctPlain, fmtUnits, pct } from './util';
import css from './option1.module.css';

interface Props {
  /** Strategy steps that have stats (live or final). */
  steps: StepState[];
  focus: StrategyName | null;
  onFocus: (s: StrategyName) => void;
  runningId: StrategyName | null;
}

function Tile({ label, value, sub, tone, title }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | undefined; title?: string | undefined }) {
  return (
    <div className={css.tile} title={title}>
      <div className={css.tileLabel}>{label}</div>
      <div className={`${css.tileValue} ${tone ? css[tone] : ''}`}>{value}</div>
      {sub && <div className={css.tileSub}>{sub}</div>}
    </div>
  );
}

function tiles(s: Stats) {
  const lo = s.edgePct - 1.96 * s.edgeSePct;
  const hi = s.edgePct + 1.96 * s.edgeSePct;
  const significant = lo > 0 || hi < 0;
  const edgeTone = significant ? (s.edgePct > 0 ? 'good' : 'bad') : undefined;
  return (
    <>
      <div className={`${css.tile} ${css.tileHero}`}>
        <div className={css.tileLabel}>Edge ± 1 SE</div>
        <div className={css.tileValue}>
          <span className={edgeTone ? css[edgeTone] : ''}>{pct(s.edgePct)}</span>
          <span className={css.tilePm}> ± {s.edgeSePct.toFixed(3)}</span>
        </div>
        <div className={css.tileSub}>
          {edgeWord(s.edgePct)} · 95% CI {formatSigned(lo)} to {formatSigned(hi)}
          {significant ? '' : ' (spans 0)'}
        </div>
      </div>
      <Tile label="EV per 100 hands" value={`${formatSigned(s.evPer100, 2)} u`} sub="units won per 100 rounds" tone={s.evPer100 > 0 ? 'good' : s.evPer100 < 0 ? 'bad' : undefined} />
      <Tile label="SD per 100 hands" value={`${fmtUnits(s.sdPer100, 1)} u`} sub="swing per 100 rounds" />
      <Tile
        label="N0"
        value={s.n0 == null ? '—' : formatCompact(s.n0)}
        sub={s.n0 == null ? 'no positive EV' : 'rounds until EV = 1 SD'}
        title={s.n0 == null ? undefined : `${formatInt(s.n0)} rounds`}
      />
      <Tile label="Risk of ruin" value={fmtPctPlain(s.riskOfRuinPct)} sub={`${formatInt(s.bankroll)}-unit bankroll`} />
      <Tile label="Average bet" value={`${s.avgBet.toFixed(2)} u`} sub="initial bet per round" />
      {s.sessions > 0 ? (
        <>
          <Tile label="Session ruin" value={fmtPctPlain(s.sessionRuinPct)} sub={`${formatInt(s.sessions)} sessions of ${formatCompact(s.sessionLength)}`} />
          <Tile label="Drawdown median" value={`${fmtUnits(s.drawdownMedian, 0)} u`} sub="worst dip per session" />
          <Tile label="Drawdown 95th pct" value={`${fmtUnits(s.drawdownP95, 0)} u`} sub="1 session in 20 is worse" />
        </>
      ) : (
        <>
          <Tile label="Session ruin" value="—" sub="no full session yet" />
          <Tile label="Drawdown median" value="—" sub="needs full sessions" />
          <Tile label="Drawdown 95th pct" value="—" sub="needs full sessions" />
        </>
      )}
      <Tile label="Rounds played" value={formatCompact(s.rounds)} sub={formatInt(s.rounds)} />
    </>
  );
}

export function KpiTiles({ steps, focus, onFocus, runningId }: Props) {
  const step = steps.find((s) => s.strategy === focus) ?? steps[steps.length - 1];
  const stats = step?.result?.stats ?? step?.progress?.stats;
  return (
    <section className={css.kpis} aria-label="Key figures">
      <div className={css.cardHead}>
        <h2>Key figures</h2>
        <div className={css.focusTabs} role="tablist" aria-label="Strategy shown">
          {steps.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s === step}
              className={`${css.focusTab} ${s === step ? css.focusTabOn : ''}`}
              onClick={() => onFocus(s.strategy)}
            >
              <span className={css.colorKey} style={{ background: STRATEGY_COLOR[s.strategy] }} aria-hidden="true" />
              {STRATEGY_INFO[s.strategy].name}
              {s.strategy === runningId && <span className={css.liveTag}>live</span>}
            </button>
          ))}
        </div>
      </div>
      {stats && stats.rounds > 0 ? (
        <div className={css.tileGrid}>{tiles(stats)}</div>
      ) : (
        <div className={css.empty}>Figures for the running strategy appear here, updating live as rounds are played.</div>
      )}
    </section>
  );
}
