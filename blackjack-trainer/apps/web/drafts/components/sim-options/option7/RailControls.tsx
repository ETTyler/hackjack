'use client';

import { useEffect, useState } from 'react';
import { LIMITS, formatCompact, formatInt, parseCount, type SimSettings, type StoredModel } from '../../../lib/sim';
import s from './casino.module.css';

interface Props {
  settings: SimSettings;
  locked: boolean;
  suggestedWorkers: number;
  model: StoredModel | null;
  onChange: (patch: Partial<SimSettings>) => void;
}

/** The padded table rail: run settings (rounds, seed, bankroll, session length, workers, edge-model fit). */
export function RailControls({ settings, locked, suggestedWorkers, model, onChange }: Props) {
  const perfectNeedsFit = settings.strategies.includes('perfect') && !model;
  const maxWorkers = Math.max(1, suggestedWorkers + 1);
  return (
    <div className={s.railControls}>
      <div className={s.railTitle}>Run settings</div>
      <div className={s.railGrid}>
        <CountField
          label="Rounds per seat"
          value={settings.rounds}
          min={LIMITS.rounds.min}
          max={LIMITS.rounds.max}
          presets={[100_000, 1_000_000, 10_000_000, 100_000_000]}
          locked={locked}
          help="Each seated strategy plays this many rounds. Exact strategies run about 40× slower."
          onCommit={(rounds) => onChange({ rounds })}
        />
        <CountField
          label="Seed"
          value={settings.seed}
          min={0}
          max={2 ** 31 - 1}
          locked={locked}
          compact={false}
          help="Same seed and settings give the same numbers as the command line."
          onCommit={(seed) => onChange({ seed })}
        />
        <CountField
          label="Bankroll (units)"
          value={settings.bankroll}
          min={LIMITS.bankroll.min}
          max={LIMITS.bankroll.max}
          presets={[200, 1_000, 5_000]}
          locked={locked}
          help="For risk of ruin, session ruin and the chip stacks."
          onCommit={(bankroll) => onChange({ bankroll })}
        />
        <CountField
          label="Session length (rounds)"
          value={settings.sessionLength}
          min={LIMITS.sessionLength.min}
          max={LIMITS.sessionLength.max}
          presets={[1_000, 10_000, 100_000]}
          locked={locked}
          help="Rounds per session, for drawdowns and session ruin."
          onCommit={(sessionLength) => onChange({ sessionLength })}
        />
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="o7-workers">
            Workers
          </label>
          <div className={s.workerRow}>
            <input
              id="o7-workers"
              type="range"
              min={1}
              max={maxWorkers}
              value={Math.min(settings.workers, maxWorkers)}
              disabled={locked}
              onChange={(e) => onChange({ workers: Number(e.target.value) })}
            />
            <span className={s.workerVal}>{settings.workers}</span>
          </div>
          <span className={s.fieldHelp}>Suggested for this machine: {suggestedWorkers} (cores − 1).</span>
        </div>
        <CountField
          label="Edge-model fit rounds"
          value={settings.fitRounds}
          min={LIMITS.fitRounds.min}
          max={LIMITS.fitRounds.max}
          presets={[5_000_000, 20_000_000, 100_000_000]}
          locked={locked}
          help={
            perfectNeedsFit
              ? 'Used now: perfect play has no edge model for these rules, so one is fitted first.'
              : 'Only used when perfect play needs a model for new rules (8 decks S17 at 75% and 50% ship with the app).'
          }
          dim={!perfectNeedsFit}
          onCommit={(fitRounds) => onChange({ fitRounds })}
        />
      </div>
    </div>
  );
}

interface CountProps {
  label: string;
  value: number;
  min: number;
  max: number;
  presets?: number[];
  locked: boolean;
  help: string;
  compact?: boolean;
  dim?: boolean;
  onCommit: (v: number) => void;
}

/** A count input that accepts "10M", "500k" or "1,000,000", with chip presets. */
function CountField({ label, value, min, max, presets, locked, help, compact = true, dim, onCommit }: CountProps) {
  const show = (v: number) => (compact && v >= 10_000 ? formatCompact(v) : String(v));
  const [text, setText] = useState(show(value));
  const [error, setError] = useState<string | null>(null);
  const id = `o7-${label.replace(/\W+/g, '-').toLowerCase()}`;

  useEffect(() => {
    setText(show(value));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = () => {
    const v = parseCount(text);
    if (v == null) return setError('Enter a number like 500k or 2M');
    if (v < min || v > max) return setError(`Between ${formatCompact(min)} and ${formatCompact(max)}`);
    setError(null);
    onCommit(v);
    setText(show(v));
  };

  return (
    <div className={`${s.field} ${dim ? s.fieldDim : ''}`}>
      <label className={s.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={`${s.input} ${error ? s.inputBad : ''}`}
        value={text}
        disabled={locked}
        inputMode="numeric"
        aria-invalid={!!error}
        aria-describedby={`${id}-help`}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      {presets && (
        <div className={s.presetRow}>
          {presets.map((p) => (
            <button key={p} type="button" className={`${s.miniChip} ${s.miniChipDark} ${p === value ? s.miniChipOn : ''}`} disabled={locked} onClick={() => onCommit(p)}>
              {formatCompact(p)}
            </button>
          ))}
        </div>
      )}
      <span id={`${id}-help`} className={error ? s.fieldError : s.fieldHelp}>
        {error ?? (compact ? `${formatInt(value)}. ${help}` : help)}
      </span>
    </div>
  );
}
