'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatInt, parseCount } from '../../../lib/sim';
import css from './option1.module.css';

/** A labelled row in the settings sidebar. */
export function Field({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className={css.field}>
      <div className={css.fieldHead}>
        <label className={css.fieldLabel} htmlFor={htmlFor}>
          {label}
        </label>
        {hint != null && <span className={css.fieldHint}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** A count input that accepts "500k", "10M", "1,000,000"; commits on blur or Enter, clamped to [min, max]. */
export function CountInput({
  label,
  value,
  min,
  max,
  onChange,
  presets,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  presets?: number[];
  hint?: ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState(formatInt(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatInt(value));
  }, [value, focused]);
  const parsed = parseCount(text);
  const invalid = parsed == null || parsed < min || parsed > max;
  const commit = () => {
    const p = parseCount(text);
    if (p != null) onChange(Math.min(max, Math.max(min, p)));
    setText(formatInt(p != null ? Math.min(max, Math.max(min, p)) : value));
  };
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <input
        id={id}
        className={`${css.input} ${invalid ? css.inputInvalid : ''}`}
        inputMode="numeric"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
        aria-invalid={invalid}
        title={`${formatInt(min)} – ${formatInt(max)}; accepts 500k, 10M`}
      />
      {presets && (
        <div className={css.chips}>
          {presets.map((p) => (
            <button key={p} type="button" className={`${css.chip} ${p === value ? css.chipOn : ''}`} onClick={() => onChange(p)}>
              {p >= 1e6 ? `${p / 1e6}M` : `${p / 1e3}k`}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  hint?: ReactNode;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className={css.segmented} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={`${css.segment} ${o.value === value ? css.segmentOn : ''}`}
            onClick={() => onChange(o.value)}
            title={o.title}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className={css.toggleRow} title={hint}>
      <span className={css.toggleText}>
        {label}
        {hint && <span className={css.toggleHint}>{hint}</span>}
      </span>
      <input type="checkbox" className={css.switch} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={css.section}>
      <div className={css.sectionHead}>
        <h2>{title}</h2>
        {aside}
      </div>
      <div className={css.sectionBody}>{children}</div>
    </section>
  );
}
