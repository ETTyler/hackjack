'use client';

import {
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  formatCompact,
  formatDuration,
  formatInt,
  type SessionState,
  type SimSettings,
  type Stats,
  type StoredModel,
  type StrategyName,
} from '../../../lib/sim';
import { ROUGH_RATE, hasSessions, pct, se, units } from './util';
import s from './casino.module.css';

interface Props {
  settings: SimSettings;
  state: SessionState;
  model: StoredModel | null;
  locked: boolean;
  focused: StrategyName | null;
  onToggle: (id: StrategyName) => void;
  onFocus: (id: StrategyName) => void;
}

/** Six seats around the table, one per strategy. The spot seats or unseats it; the nameplate shows it in the gauges. */
export function Seats({ settings, state, model, locked, focused, onToggle, onFocus }: Props) {
  return (
    <div className={s.seats}>
      {STRATEGY_ORDER.map((id, i) => {
        const step = state.steps.find((x) => x.kind === 'strategy' && x.strategy === id);
        const seated = locked || state.status === 'running' ? !!step : settings.strategies.includes(id);
        return (
          <Seat
            key={id}
            id={id}
            index={i}
            seated={seated}
            inRun={!!step}
            status={step?.status}
            stats={step?.result?.stats ?? step?.progress?.stats}
            fraction={step?.status === 'done' ? 1 : (step?.progress?.fraction ?? 0)}
            settings={settings}
            model={id === 'perfect' ? model : null}
            locked={locked}
            focused={focused === id}
            onToggle={() => onToggle(id)}
            onFocus={() => onFocus(id)}
          />
        );
      })}
    </div>
  );
}

interface SeatProps {
  id: StrategyName;
  index: number;
  seated: boolean;
  inRun: boolean;
  status?: string | undefined;
  stats?: Stats | undefined;
  fraction: number;
  settings: SimSettings;
  model: StoredModel | null;
  locked: boolean;
  focused: boolean;
  onToggle: () => void;
  onFocus: () => void;
}

function Seat({ id, index, seated, inRun, status, stats, fraction, settings, model, locked, focused, onToggle, onFocus }: SeatProps) {
  const info = STRATEGY_INFO[id];
  const color = STRATEGY_COLOR[id];
  const live = status === 'running';
  const roughSeconds = settings.rounds / ((info.slow ? ROUGH_RATE.slow : ROUGH_RATE.fast) * Math.max(1, settings.workers));
  const statusText = !seated
    ? 'Empty seat'
    : live
      ? `Dealing · ${Math.round(fraction * 100)}%`
      : status === 'done'
        ? 'Settled'
        : status === 'stopped'
          ? `Stopped at ${Math.round(fraction * 100)}%`
          : status === 'error'
            ? 'Error'
            : status === 'queued'
              ? 'Waiting'
              : 'Seated';

  return (
    <div
      className={`${s.seat} ${seated ? s.seatOn : ''} ${live ? s.seatLive : ''} ${focused ? s.seatFocused : ''}`}
      style={{ ['--seat' as string]: color, ['--arc' as string]: `${[0, 26, 40, 40, 26, 0][index]}px` }}
    >
      <button
        type="button"
        className={s.spot}
        onClick={onToggle}
        disabled={locked}
        aria-pressed={seated}
        aria-label={seated ? `Unseat ${info.name}` : `Seat ${info.name}`}
        title={locked ? 'Seats are locked while dealing' : seated ? 'Click to leave the seat' : 'Click to sit down'}
      >
        {seated ? <ChipStack color={color} stats={stats} bankroll={settings.bankroll} /> : <span className={s.spotEmpty}>Sit<br />here</span>}
      </button>

      <button type="button" className={s.nameplate} onClick={onFocus} disabled={!stats} aria-pressed={focused} title={stats ? 'Show this seat in the gauges' : undefined}>
        <span className={s.nameRow}>
          <span className={s.keyDot} style={{ background: color }} aria-hidden />
          <span className={s.seatName}>{info.name}</span>
        </span>
        <span className={s.seatStatus}>
          {statusText}
          {focused && stats ? ' · in gauges' : ''}
        </span>
      </button>

      <div className={s.seatTrack} aria-hidden>
        <div className={s.seatFill} style={{ width: `${(inRun ? fraction : 0) * 100}%` }} />
      </div>

      <dl className={s.seatFigures}>
        <div>
          <dt>Edge</dt>
          <dd>
            {stats ? (
              <>
                <span className={s.fig}>{pct(stats.edgePct, 2)}</span> <span className={s.figSe}>{se(stats.edgeSePct, 2)}</span>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>EV / 100</dt>
          <dd>{stats ? <span className={s.fig}>{units(stats.evPer100)}</span> : '—'}</dd>
        </div>
      </dl>

      <p className={s.seatDesc}>{info.description}</p>
      <p className={s.seatMeta}>
        <span>Play: {info.play}</span>
        <span>Bet: {info.bet}</span>
      </p>
      <div className={s.badges}>
        {info.slow && <span className={s.badgeSlow} title="Exact strategies work out every decision from the cards left, about 40 times slower than counting">≈40× slower</span>}
        {id === 'perfect' && seated && (
          <span className={s.badge} title={model ? `Edge model for these rules (${model.source === 'bundled' ? 'ships with the app' : 'fitted in this browser'})` : 'No edge model for these rules yet'}>
            {model ? `Edge model: ${model.source === 'bundled' ? 'bundled' : 'this browser'}` : `Fits model first (${formatCompact(settings.fitRounds)})`}
          </span>
        )}
        {seated && !inRun && !locked && <span className={s.badgeQuiet}>rough time ≈ {roughSeconds < 1 ? '<1s' : formatDuration(roughSeconds)}</span>}
        {stats && <span className={s.badgeQuiet}>{formatInt(stats.rounds)} rounds</span>}
      </div>
    </div>
  );
}

/**
 * Bankroll as a stack of ten chips, each a tenth of the bankroll. Chips the 95th-percentile session drawdown would
 * take are drawn as empty outlines, so the stack shows how much of the bankroll a bad session eats.
 */
function ChipStack({ color, stats, bankroll }: { color: string; stats?: Stats | undefined; bankroll: number }) {
  const N = 10;
  const known = stats && hasSessions(stats);
  const share = known ? Math.min(1, stats.drawdownP95 / Math.max(1, stats.bankroll || bankroll)) : 0;
  const lost = Math.round(share * N);
  const label = known
    ? `95th-percentile drawdown ${Math.round(share * 100)}% of the ${formatCompact(stats.bankroll)}-unit bankroll`
    : `Bankroll ${formatCompact(bankroll)} units`;
  return (
    <span className={s.stackWrap}>
      <svg viewBox="0 0 64 74" className={s.stackSvg} role="img" aria-label={label}>
        <title>{label}</title>
        {Array.from({ length: N }, (_, i) => {
          const y = 62 - i * 5;
          const ghost = i >= N - lost;
          return (
            <g key={i}>
              {ghost ? (
                <ellipse cx="32" cy={y} rx="22" ry="7" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" strokeDasharray="3 2" />
              ) : (
                <>
                  <path d={`M10 ${y} v3 a22 7 0 0 0 44 0 v-3`} fill="#1a1a1a" opacity="0.55" />
                  <ellipse cx="32" cy={y} rx="22" ry="7" fill={color} />
                  <ellipse cx="32" cy={y} rx="22" ry="7" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 6" opacity="0.85" />
                  <ellipse cx="32" cy={y} rx="13" ry="4" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.8" />
                </>
              )}
            </g>
          );
        })}
      </svg>
      <span className={s.stackLabel}>{known ? `P95 drawdown ${Math.round(share * 100)}%` : `${formatCompact(bankroll)} u bankroll`}</span>
    </span>
  );
}
