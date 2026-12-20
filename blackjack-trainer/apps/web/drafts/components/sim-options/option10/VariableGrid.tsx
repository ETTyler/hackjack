'use client';

import { useEffect, useState } from 'react';
import { LIMITS, formatInt, parseCount } from '../../../lib/sim';
import s from './ab.module.css';
import { RULE_KEYS, RUN_KEYS, VAR_HINT, VAR_LABEL, formatVar, type Linked, type Side, type VarKey, type Vars } from './vars';

interface Props {
  a: Vars;
  b: Vars;
  linked: Linked;
  disabled: boolean;
  maxWorkers: number;
  onChange: (side: Side, key: VarKey, value: Vars[VarKey]) => void;
  onToggleLink: (key: VarKey) => void;
}

/** One row per variable: A's control, a link toggle, B's control. Unlinked rows that differ are highlighted. */
export function VariableGrid(props: Props) {
  return (
    <div className={s.varGrid} role="table" aria-label="Simulation variables for A and B">
      <div className={s.varHead} role="row">
        <span role="columnheader">Variable</span>
        <span role="columnheader" className={s.colHeadA}>
          <SideBadge side="A" /> Config A
        </span>
        <span role="columnheader" className={s.linkHead}>
          Link
        </span>
        <span role="columnheader" className={s.colHeadB}>
          <SideBadge side="B" /> Config B
        </span>
      </div>
      <GroupLabel>Table rules</GroupLabel>
      {RULE_KEYS.map((k) => (
        <Row key={k} k={k} {...props} />
      ))}
      <GroupLabel>Run</GroupLabel>
      {RUN_KEYS.map((k) => (
        <Row key={k} k={k} {...props} />
      ))}
    </div>
  );
}

export function SideBadge({ side }: { side: Side }) {
  return <span className={side === 'A' ? s.badgeA : s.badgeB}>{side}</span>;
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.groupLabel} role="row">
      <span role="cell">{children}</span>
    </div>
  );
}

function Row({ k, a, b, linked, disabled, maxWorkers, onChange, onToggleLink }: Props & { k: VarKey }) {
  const isLinked = linked[k];
  const differs = a[k] !== b[k];
  const cls = [s.varRow, differs ? s.varRowDiff : '', !isLinked ? s.varRowUnlinked : ''].join(' ');
  return (
    <div className={cls} role="row">
      <div className={s.varLabel} role="rowheader">
        <span>{VAR_LABEL[k]}</span>
        {differs && <span className={s.diffTag}>differs</span>}
        {VAR_HINT[k] && <span className={s.varHint}>{VAR_HINT[k]}</span>}
      </div>
      <div className={s.varCell} role="cell">
        <Control k={k} side="A" v={a} disabled={disabled} maxWorkers={maxWorkers} onChange={onChange} />
      </div>
      <div className={s.linkCell} role="cell">
        <button
          type="button"
          className={isLinked ? s.linkBtnOn : s.linkBtnOff}
          onClick={() => onToggleLink(k)}
          disabled={disabled}
          aria-pressed={isLinked}
          title={isLinked ? `${VAR_LABEL[k]} is linked: editing either side changes both. Click to unlink.` : `Unlinked: A and B can differ. Click to link (B copies A).`}
          aria-label={isLinked ? `Unlink ${VAR_LABEL[k]}` : `Link ${VAR_LABEL[k]}`}
        >
          <LinkIcon on={isLinked} />
        </button>
      </div>
      <div className={s.varCell} role="cell">
        {isLinked ? (
          <span className={s.linkedValue} title="Linked to A">
            {formatVar(k, b)}
          </span>
        ) : (
          <Control k={k} side="B" v={b} disabled={disabled} maxWorkers={maxWorkers} onChange={onChange} />
        )}
      </div>
    </div>
  );
}

function LinkIcon({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      {on ? (
        <>
          <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
        </>
      ) : (
        <>
          <path d="M13.5 6.5l.5-.5a4 4 0 0 1 5.66 5.66l-1.5 1.5" />
          <path d="M10.5 17.5l-.5.5a4 4 0 0 1-5.66-5.66l1.5-1.5" />
          <path d="M4 4l16 16" />
        </>
      )}
    </svg>
  );
}

interface ControlProps {
  k: VarKey;
  side: Side;
  v: Vars;
  disabled: boolean;
  maxWorkers: number;
  onChange: Props['onChange'];
}

function Control({ k, side, v, disabled, maxWorkers, onChange }: ControlProps) {
  const label = `${VAR_LABEL[k]}, config ${side}`;
  const set = (value: Vars[VarKey]) => onChange(side, k, value);
  switch (k) {
    case 'decks':
      return (
        <select className={s.select} aria-label={label} value={v.decks} disabled={disabled} onChange={(e) => set(Number(e.target.value))}>
          {LIMITS.decks.map((d) => (
            <option key={d} value={d}>
              {d} deck{d === 1 ? '' : 's'}
            </option>
          ))}
        </select>
      );
    case 'h17':
      return <Seg label={label} disabled={disabled} value={v.h17} options={[[false, 'S17'], [true, 'H17']]} onChange={set} />;
    case 'das':
    case 'resplitAces':
    case 'hitSplitAces':
      return <Seg label={label} disabled={disabled} value={v[k]} options={[[false, 'No'], [true, 'Yes']]} onChange={set} />;
    case 'resplit':
      return (
        <Seg
          label={label}
          disabled={disabled}
          value={v.resplit}
          options={[
            ['none', 'None'],
            ['four', '4 hands'],
            ['unlimited', 'No cap'],
          ]}
          onChange={set}
        />
      );
    case 'surrender':
      return <Seg label={label} disabled={disabled} value={v.surrender} options={[['none', 'None'], ['late', 'Late']]} onChange={set} />;
    case 'payout':
      return <Seg label={label} disabled={disabled} value={v.payout} options={[[1.5, '3:2'], [1.2, '6:5']]} onChange={set} />;
    case 'penetration':
      return <PenetrationInput label={label} disabled={disabled} value={v.penetration} onChange={set} />;
    case 'workers':
      return (
        <NumberInput label={label} disabled={disabled} value={v.workers} min={1} max={maxWorkers} onChange={set} suffix={`of ${maxWorkers}`} />
      );
    case 'seed':
      return <NumberInput label={label} disabled={disabled} value={v.seed} min={0} max={2 ** 31 - 1} onChange={set} />;
    default:
      return <CountInput label={label} disabled={disabled} value={v[k] as number} onChange={set} />;
  }
}

function Seg<T extends string | number | boolean>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  disabled: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <div className={s.seg} role="radiogroup" aria-label={label}>
      {options.map(([val, text]) => (
        <button
          key={String(val)}
          type="button"
          role="radio"
          aria-checked={val === value}
          className={val === value ? s.segOn : s.segBtn}
          disabled={disabled}
          onClick={() => onChange(val)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function PenetrationInput({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  const pct = Math.round(value * 100);
  const { min, max } = LIMITS.penetration;
  return (
    <div className={s.penWrap}>
      <input
        type="range"
        className={s.range}
        aria-label={label}
        min={min * 100}
        max={max * 100}
        step={5}
        value={pct}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
      <NumberInput label={`${label}, percent`} value={pct} min={min * 100} max={max * 100} disabled={disabled} onChange={(n) => onChange(n / 100)} suffix="%" small />
    </div>
  );
}

function NumberInput({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
  suffix,
  small,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (v: number) => void;
  suffix?: string;
  small?: boolean;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Number(draft);
    if (!Number.isFinite(n) || draft.trim() === '') return setDraft(String(value));
    const c = Math.round(Math.min(max, Math.max(min, n)));
    setDraft(String(c));
    if (c !== value) onChange(c);
  };
  return (
    <span className={s.numWrap}>
      <input
        className={small ? s.numSmall : s.num}
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      {suffix && <span className={s.suffix}>{suffix}</span>}
    </span>
  );
}

/** Text input that takes "500k", "10M", "1e6" or "1,000,000". */
function CountInput({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState(formatInt(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(formatInt(value));
    setBad(false);
  }, [value]);
  const commit = () => {
    const n = parseCount(draft);
    if (n === null || n <= 0) {
      setBad(true);
      return;
    }
    setBad(false);
    if (n !== value) onChange(n);
    else setDraft(formatInt(value));
  };
  return (
    <input
      className={bad ? s.numBad : s.num}
      type="text"
      inputMode="numeric"
      aria-label={label}
      aria-invalid={bad}
      title='Accepts 500k, 10M, 1e6 or 1,000,000'
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}
