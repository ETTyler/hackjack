'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatInt, parseCount } from '../../../lib/sim';
import s from './wizard.module.css';

export function Segmented<T extends string | number | boolean>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? s.segOn : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`${s.switch} ${checked ? s.switchOn : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className={s.switchKnob} />
      <span className={s.switchText}>{checked ? 'Yes' : 'No'}</span>
    </button>
  );
}

/**
 * A count field accepting "500k", "10M", "1e6" or "1,000,000". Keeps the typed text while editing and reports
 * a parsed value (or null when it can't be read or is out of range).
 */
export function CountInput({
  value,
  onChange,
  min,
  max,
  label,
  suffix,
  presets,
  hint,
  onValid,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  label: string;
  suffix?: string;
  presets?: number[];
  hint?: ReactNode;
  /** Told whether the typed text is currently acceptable, so the wizard can block Start. */
  onValid?: (ok: boolean) => void;
}) {
  const id = useId();
  const [text, setText] = useState(formatInt(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatInt(value));
  }, [value, focused]);
  const parsed = parseCount(text);
  const error =
    parsed === null ? 'Enter a number such as 500k, 10M or 1,000,000.' : parsed < min ? `At least ${formatInt(min)}.` : parsed > max ? `At most ${formatInt(max)}.` : null;
  const ok = !error;
  useEffect(() => {
    onValid?.(ok);
    // Unmounted fields show the last valid value again when they come back.
    return () => onValid?.(true);
  }, [ok, onValid]);
  return (
    <div className={s.field}>
      <label htmlFor={id} className={s.fieldLabel}>
        {label}
      </label>
      <div className={s.inputRow}>
        <input
          id={id}
          className={`${s.input} ${error ? s.inputBad : ''}`}
          inputMode="text"
          value={text}
          aria-invalid={!!error}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (!error && parsed !== null) setText(formatInt(parsed));
          }}
          onChange={(e) => {
            setText(e.target.value);
            const v = parseCount(e.target.value);
            if (v !== null && v >= min && v <= max) onChange(v);
          }}
        />
        {suffix && <span className={s.suffix}>{suffix}</span>}
      </div>
      {presets && (
        <div className={s.chips}>
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              className={`${s.chip} ${p === value ? s.chipOn : ''}`}
              onClick={() => {
                onChange(p);
                setText(formatInt(p));
              }}
            >
              {formatCompactLabel(p)}
            </button>
          ))}
        </div>
      )}
      {error ? <p className={s.fieldError}>{error}</p> : hint ? <p className={s.fieldHint}>{hint}</p> : null}
    </div>
  );
}

function formatCompactLabel(n: number): string {
  if (n >= 1e9) return `${n / 1e9}B`;
  if (n >= 1e6) return `${n / 1e6}M`;
  if (n >= 1e3) return `${n / 1e3}k`;
  return String(n);
}

/** Whether a count field would accept this value: used to block Start when a field is out of range. */
export function inRange(v: number, min: number, max: number) {
  return Number.isFinite(v) && v >= min && v <= max;
}
