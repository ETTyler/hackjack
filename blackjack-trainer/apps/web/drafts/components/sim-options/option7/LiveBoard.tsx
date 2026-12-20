'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, type SessionState, type Stats, type StrategyName } from '../../../lib/sim';
import { ConvergenceChart } from './ConvergenceChart';
import { hasSessions, n0Text, pct, prob, units } from './util';
import s from './casino.module.css';

interface Props {
  state: SessionState;
  focused: StrategyName | null;
  withData: StrategyName[];
  onFocus: (id: StrategyName) => void;
}

/** Live gauges for one seat (the running one by default) and the convergence chart for every seat. */
export function LiveBoard({ state, focused, withData, onFocus }: Props) {
  const step = focused ? state.steps.find((x) => x.kind === 'strategy' && x.strategy === focused) : undefined;
  const stats = step?.result?.stats ?? step?.progress?.stats;
  const live = step?.status === 'running';
  const calibrating = state.steps[state.current]?.kind === 'calibrate';

  return (
    <section className={s.board} aria-label="Live statistics">
      <div className={s.boardHead}>
        <h2 className={s.sectionTitle}>Live figures</h2>
        {withData.length > 0 && (
          <div className={s.seatTabs} role="tablist" aria-label="Seat shown in the gauges">
            {withData.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={focused === id} className={`${s.seatTab} ${focused === id ? s.seatTabOn : ''}`} onClick={() => onFocus(id)}>
                <span className={s.keyDot} style={{ background: STRATEGY_COLOR[id] }} aria-hidden />
                {STRATEGY_INFO[id].name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={s.boardGrid}>
        <div className={s.gaugeCol}>
          {stats && focused ? (
            <>
              <div className={s.gaugeCaption}>
                <span className={s.keyDot} style={{ background: STRATEGY_COLOR[focused] }} aria-hidden />
                <span>{STRATEGY_INFO[focused].name}</span>
                <span className={s.gaugeState}>{live ? 'live' : step?.status === 'done' ? 'final' : step?.status}</span>
              </div>
              <EdgeDial stats={stats} color={STRATEGY_COLOR[focused]} />
              <Meter label="Risk of ruin" sub={`long run, ${formatCompact(stats.bankroll)}-unit bankroll`} value={stats.riskOfRuinPct} />
              <Meter
                label="Session ruin"
                sub={hasSessions(stats) ? `${formatInt(stats.sessions)} sessions of ${formatCompact(stats.sessionLength)} rounds` : `needs a full session of ${formatCompact(stats.sessionLength)} rounds`}
                value={hasSessions(stats) ? stats.sessionRuinPct : null}
              />
              <StatTiles stats={stats} />
            </>
          ) : (
            <div className={s.emptyGauges}>
              {calibrating
                ? 'Fitting the edge model for perfect play. Seat figures appear when the first strategy starts.'
                : 'Gauges fill in as soon as the dealer starts. They follow the seat being dealt; pick another seat to inspect it.'}
            </div>
          )}
        </div>
        <ConvergenceChart state={state} focused={focused} />
      </div>
    </section>
  );
}

const RANGES = [0.5, 1, 2, 3, 5, 10, 20, 50, 100];

/** Semicircular dial from −R% to +R%: needle at the edge, a band for ±1 SE, a dashed tick at break-even. */
function EdgeDial({ stats, color }: { stats: Stats; color: string }) {
  const { edgePct: e, edgeSePct: sev } = stats;
  const need = (Math.abs(e) + sev) * 1.15;
  const R = RANGES.find((r) => r >= need) ?? 100;
  const cx = 130;
  const cy = 122;
  const r = 96;
  const clamp = (v: number) => Math.max(-R, Math.min(R, v));
  const ang = (v: number) => Math.PI * (1 - (clamp(v) + R) / (2 * R));
  const pt = (v: number, rad: number) => [cx + rad * Math.cos(ang(v)), cy - rad * Math.sin(ang(v))] as const;
  const arc = (a: number, b: number, rad: number) => {
    const [x1, y1] = pt(a, rad);
    const [x2, y2] = pt(b, rad);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${rad} ${rad} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const [nx, ny] = pt(e, r - 4);
  const [zx1, zy1] = pt(0, r - 16);
  const [zx2, zy2] = pt(0, r + 12);
  const off = Math.abs(e) > R;
  const sign = e > 0 ? 'player edge' : e < 0 ? 'house edge' : 'break-even';

  return (
    <figure className={s.dial}>
      <svg viewBox="0 0 260 150" role="img" aria-label={`Player edge ${pct(e)} plus or minus ${sev.toFixed(3)} (1 SE)`}>
        <path d={arc(-R, R, r)} stroke="rgba(255,255,255,0.09)" strokeWidth="14" fill="none" />
        {[-R / 2, R / 2].map((v) => {
          const [a1, b1] = pt(v, r - 8);
          const [a2, b2] = pt(v, r + 8);
          return <line key={v} x1={a1} y1={b1} x2={a2} y2={b2} stroke="rgba(255,255,255,0.22)" strokeWidth="1" />;
        })}
        <path d={arc(e - sev, e + sev, r)} stroke={color} strokeOpacity="0.6" strokeWidth="14" fill="none" />
        <line x1={zx1} y1={zy1} x2={zx2} y2={zy2} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 3" />
        <text x={cx} y={cy - r - 18} textAnchor="middle" className={s.dialTick}>
          0% break-even
        </text>
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--text)" strokeWidth="2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="5" fill="var(--text)" stroke="var(--panel)" strokeWidth="2" />
        <text x={cx - r} y={cy + 18} textAnchor="middle" className={s.dialTick}>
          −{R}%
        </text>
        <text x={cx + r} y={cy + 18} textAnchor="middle" className={s.dialTick}>
          +{R}%
        </text>
        <text x={cx - r + 34} y={cy - 6} textAnchor="middle" className={s.dialSide}>
          house
        </text>
        <text x={cx + r - 34} y={cy - 6} textAnchor="middle" className={s.dialSide}>
          player
        </text>
      </svg>
      <figcaption className={s.dialValue}>
        <span className={`${s.dialNumber} ${e > 0 ? s.goodText : e < 0 ? s.badText : ''}`}>{pct(e)}</span>
        <span className={s.dialSe}>
          ± {sev.toFixed(3)} (1 SE) · {sign}
          {off ? ' · off scale' : ''}
        </span>
      </figcaption>
    </figure>
  );
}

/** Horizontal meter, 0–100%. The fill carries severity, and a word says it too. */
function Meter({ label, sub, value }: { label: string; sub: string; value: number | null }) {
  const level = value == null ? 'none' : value <= 5 ? 'low' : value <= 25 ? 'moderate' : 'high';
  return (
    <div className={s.meter}>
      <div className={s.meterHead}>
        <span className={s.meterLabel}>{label}</span>
        <span className={s.meterValue}>
          {value == null ? '—' : prob(value)}
          {value != null && <span className={s.meterLevel}> {level}</span>}
        </span>
      </div>
      <div className={`${s.meterTrack} ${s[`meter_${level}`] ?? ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? 0}>
        <div className={s.meterFill} style={{ width: `${value == null ? 0 : Math.max(value > 0 ? 1.5 : 0, Math.min(100, value))}%` }} />
      </div>
      <span className={s.meterSub}>{sub}</span>
    </div>
  );
}

function StatTiles({ stats }: { stats: Stats }) {
  const sessions = hasSessions(stats);
  const tiles: [string, string, string?][] = [
    ['EV per 100 hands', units(stats.evPer100)],
    ['SD per 100 hands', `${stats.sdPer100.toFixed(1)} u`],
    ['N0 (rounds)', n0Text(stats), 'Rounds for expected win to equal one standard deviation'],
    ['Average bet', `${stats.avgBet.toFixed(2)} u`],
    ['Median drawdown', sessions ? `${stats.drawdownMedian.toFixed(0)} u` : '—', 'Largest peak-to-trough fall within a session, median'],
    ['95th pct drawdown', sessions ? `${stats.drawdownP95.toFixed(0)} u` : '—', 'Largest peak-to-trough fall within a session, 95th percentile'],
  ];
  return (
    <dl className={s.tiles}>
      {tiles.map(([label, value, title]) => (
        <div key={label} className={s.tile} title={title}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className={`${s.tile} ${s.tileWide}`}>
        <dt>Rounds counted</dt>
        <dd>{formatInt(stats.rounds)}</dd>
      </div>
    </dl>
  );
}
