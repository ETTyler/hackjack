'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import css from './option8.module.css';

/**
 * An inline, editable word in the configuration sentence. Clicking it opens a small popover beneath it;
 * Escape or a click elsewhere closes it.
 */
export function Token({
  label,
  title,
  disabled,
  children,
  variant,
  swatch,
}: {
  label: ReactNode;
  title: string;
  disabled?: boolean | undefined;
  /** Popover content; receives a close function. */
  children: (close: () => void) => ReactNode;
  variant?: 'add' | undefined;
  swatch?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const id = useId();
  const pop = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  // Keep the popover inside the viewport: slide it left when it would overflow on the right.
  useLayoutEffect(() => {
    if (!open || !pop.current || window.innerWidth <= 640) {
      setShift(0);
      return;
    }
    const r = pop.current.getBoundingClientRect();
    const over = r.right - shift - (window.innerWidth - 16);
    setShift(over > 0 ? over : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  return (
    <span className={css.tokenWrap} ref={wrap}>
      <button
        type="button"
        className={`${css.token} ${variant === 'add' ? css.tokenAdd : ''} ${open ? css.tokenOpen : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={title}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {swatch && <span className={css.swatch} style={{ background: swatch }} aria-hidden />}
        {label}
      </button>
      {open && (
        <span
          className={css.popover}
          role="dialog"
          aria-label={title}
          id={id}
          ref={pop}
          style={shift ? { transform: `translateX(${-shift}px)` } : undefined}
        >
          {children(() => setOpen(false))}
        </span>
      )}
    </span>
  );
}

export interface Choice<T> {
  value: T;
  label: string;
  hint?: string | undefined;
}

/** A token whose popover is a short list of choices. */
export function ChoiceToken<T extends string | number | boolean>({
  value,
  options,
  onChange,
  title,
  disabled,
}: {
  value: T;
  options: Choice<T>[];
  onChange: (v: T) => void;
  title: string;
  disabled?: boolean | undefined;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <Token label={current?.label ?? String(value)} title={title} disabled={disabled}>
      {(close) => (
        <span className={css.choiceList}>
          <span className={css.popTitle}>{title}</span>
          {options.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              className={`${css.choice} ${o.value === value ? css.choiceOn : ''}`}
              autoFocus={o.value === value}
              onClick={() => {
                onChange(o.value);
                close();
              }}
            >
              <span className={css.check} aria-hidden>
                {o.value === value ? '✓' : ''}
              </span>
              <span>
                <span className={css.choiceLabel}>{o.label}</span>
                {o.hint && <span className={css.choiceHint}>{o.hint}</span>}
              </span>
            </button>
          ))}
        </span>
      )}
    </Token>
  );
}

/** A token whose popover is a text field with presets, for counts and other numbers. */
export function NumberToken({
  value,
  display,
  parse,
  format,
  min,
  max,
  presets,
  onChange,
  title,
  hint,
  disabled,
  slider,
}: {
  value: number;
  display: string;
  parse: (text: string) => number | null;
  format: (v: number) => string;
  min: number;
  max: number;
  presets?: { value: number; label: string }[] | undefined;
  onChange: (v: number) => void;
  title: string;
  hint?: string | undefined;
  disabled?: boolean | undefined;
  slider?: { step: number } | undefined;
}) {
  return (
    <Token label={display} title={title} disabled={disabled}>
      {(close) => (
        <NumberEditor
          value={value}
          parse={parse}
          format={format}
          min={min}
          max={max}
          presets={presets}
          title={title}
          hint={hint}
          slider={slider}
          onCommit={(v) => {
            onChange(v);
            close();
          }}
          onLive={slider ? onChange : undefined}
        />
      )}
    </Token>
  );
}

function NumberEditor({
  value,
  parse,
  format,
  min,
  max,
  presets,
  title,
  hint,
  slider,
  onCommit,
  onLive,
}: {
  value: number;
  parse: (text: string) => number | null;
  format: (v: number) => string;
  min: number;
  max: number;
  presets?: { value: number; label: string }[] | undefined;
  title: string;
  hint?: string | undefined;
  slider?: { step: number } | undefined;
  onCommit: (v: number) => void;
  onLive?: ((v: number) => void) | undefined;
}) {
  const [text, setText] = useState(format(value));
  const parsed = parse(text);
  const error =
    parsed === null ? 'Not a number' : parsed < min ? `At least ${format(min)}` : parsed > max ? `At most ${format(max)}` : null;
  const commit = () => {
    if (!error && parsed !== null) onCommit(parsed);
  };
  return (
    <span className={css.editor}>
      <span className={css.popTitle}>{title}</span>
      <span className={css.editorRow}>
        <input
          className={css.editorInput}
          value={text}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          aria-invalid={!!error}
          aria-label={title}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
        />
        <button type="button" className={css.editorOk} onClick={commit} disabled={!!error}>
          Set
        </button>
      </span>
      {slider && (
        <input
          type="range"
          className={css.slider}
          min={min}
          max={max}
          step={slider.step}
          value={parsed !== null && !error ? parsed : value}
          aria-label={`${title} slider`}
          onChange={(e) => {
            const v = Number(e.target.value);
            setText(format(v));
            onLive?.(v);
          }}
        />
      )}
      {presets && (
        <span className={css.presets}>
          {presets.map((p) => (
            <button
              key={p.value}
              type="button"
              className={`${css.preset} ${p.value === value ? css.presetOn : ''}`}
              onClick={() => onCommit(p.value)}
            >
              {p.label}
            </button>
          ))}
        </span>
      )}
      <span className={error ? css.editorError : css.editorHint}>{error ?? hint ?? `${format(min)} to ${format(max)}`}</span>
    </span>
  );
}
