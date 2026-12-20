'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { parseCount } from '../../../lib/sim';
import { shortCount } from './flags';
import styles from './mission.module.css';

/** One config row: the flag it edits, its control, and a short note. */
export function Row({ flag, children, note, htmlFor }: { flag: string; children: ReactNode; note?: ReactNode; htmlFor?: string }) {
  return (
    <div className={styles.row}>
      <label className={styles.rowFlag} htmlFor={htmlFor}>
        {flag}
      </label>
      <div className={styles.rowCtl}>{children}</div>
      {note && <div className={styles.rowNote}>{note}</div>}
    </div>
  );
}

/** A count typed as 500k / 10M / 1,000,000, kept in sync when the value changes elsewhere (the command line). */
export function CountInput({
  id,
  value,
  min,
  max,
  onChange,
  label,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const [draft, setDraft] = useState(shortCount(value));
  useEffect(() => {
    setDraft((d) => (parseCount(d) === value ? d : shortCount(value)));
  }, [value]);
  const n = parseCount(draft);
  const bad = n === null || n < min || n > max;
  return (
    <input
      id={id}
      className={`${styles.input} ${bad ? styles.inputBad : ''}`}
      value={draft}
      inputMode="text"
      spellCheck={false}
      aria-label={label}
      aria-invalid={bad}
      title={`${shortCount(min)}–${shortCount(max)}; accepts 500k, 10M, 1e6`}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = parseCount(e.target.value);
        if (v !== null && v >= min && v <= max) onChange(v);
      }}
      onBlur={() => setDraft(shortCount(value))}
    />
  );
}

/** A plain on/off rule. */
export function Toggle({ id, checked, onChange, on, off }: { id: string; checked: boolean; onChange: (v: boolean) => void; on: string; off: string }) {
  return (
    <label className={styles.toggle} htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={styles.toggleBox} aria-hidden="true">
        {checked ? '[x]' : '[ ]'}
      </span>
      <span>{checked ? on : off}</span>
    </label>
  );
}
