'use client';

import { useEffect, useState } from 'react';
import {
  LIMITS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  findModel,
  formatCompact,
  formatDuration,
  formatInt,
  parseCount,
  type SimSettings,
  type StrategyName,
} from '../../../lib/sim';
import { estimateSeconds, hours, type Plan } from './derive';
import s from './lens.module.css';

export type Rules = SimSettings['rules'];

export interface Form {
  rules: Rules;
  strategies: StrategyName[];
  rounds: number;
  seed: number;
  sessionLength: number;
  workers: number;
  fitRounds: number;
}

interface Props {
  form: Form;
  setForm: (f: Form) => void;
  plan: Plan;
  maxWorkers: number;
  disabled: boolean;
  mounted: boolean;
}

/** A count input that accepts "500k", "10M", "1,000,000"; commits on blur or Enter. */
function CountInput({ value, onChange, min, max, disabled, id }: { value: number; onChange: (n: number) => void; min: number; max: number; disabled?: boolean; id: string }) {
  const [text, setText] = useState(formatCompact(value));
  const [bad, setBad] = useState(false);
  useEffect(() => setText(formatCompact(value)), [value]);
  const commit = () => {
    const n = parseCount(text);
    if (n == null || n < min || n > max) {
      setBad(true);
      return;
    }
    setBad(false);
    onChange(n);
    setText(formatCompact(n));
  };
  return (
    <input
      id={id}
      className={`${s.input} ${bad ? s.inputBad : ''}`}
      value={text}
      disabled={disabled}
      inputMode="numeric"
      aria-invalid={bad}
      title={`${formatInt(min)} to ${formatInt(max)}; accepts 500k, 10M`}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

function Seg<T extends string | number | boolean>({ value, options, onChange, disabled, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean; label: string }) {
  return (
    <div className={s.seg} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          className={o.v === value ? s.segOn : ''}
          disabled={disabled}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className={s.row}>
      <label className={s.rowLabel} htmlFor={htmlFor}>
        {label}
        {hint && <span className={s.rowHint}>{hint}</span>}
      </label>
      <div className={s.rowControl}>{children}</div>
    </div>
  );
}

export function SettingsPanel({ form, setForm, plan, maxWorkers, disabled, mounted }: Props) {
  const r = form.rules;
  const setRules = (patch: Partial<Rules>) => setForm({ ...form, rules: { ...r, ...patch } });
  const toggle = (st: StrategyName) =>
    setForm({ ...form, strategies: form.strategies.includes(st) ? form.strategies.filter((x) => x !== st) : [...form.strategies, st] });

  const model = mounted ? findModel(r) : undefined;
  const needsFit = form.strategies.includes('perfect') && mounted && !model;
  const est = estimateSeconds(form.strategies, form.rounds, form.workers, needsFit ? form.fitRounds : 0);
  const anySlow = form.strategies.some((x) => STRATEGY_INFO[x].slow);
  const pen = Math.round(r.penetration * 100);

  return (
    <div className={s.sideInner}>
      <section className={s.group}>
        <h2>Strategies</h2>
        <p className={s.groupNote}>Each runs on the same rules and seed, one after another. Exact strategies work every decision out from the cards left and run about 40× slower.</p>
        <ul className={s.stratList}>
          {STRATEGY_ORDER.map((st) => {
            const info = STRATEGY_INFO[st];
            const on = form.strategies.includes(st);
            return (
              <li key={st}>
                <label className={`${s.strat} ${on ? s.stratOn : ''}`}>
                  <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(st)} />
                  <span className={s.swatch} style={{ background: STRATEGY_COLOR[st] }} aria-hidden />
                  <span className={s.stratText}>
                    <span className={s.stratName}>
                      {info.name}
                      {info.slow && <span className={s.slowTag}>~40× slower</span>}
                    </span>
                    <span className={s.stratDesc}>{info.description}</span>
                    <span className={s.stratMeta}>
                      Play: {info.play} · Bet: {info.bet}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {form.strategies.includes('perfect') && mounted && (
          <p className={`${s.callout} ${model ? '' : s.calloutWarn}`}>
            {model
              ? `Perfect play will use the ${model.source === 'bundled' ? 'bundled' : 'browser-fitted'} edge model for these rules.`
              : `No edge model for these rules: a ${formatCompact(form.fitRounds)}-round flat-bet calibration runs first to fit one (saved in this browser).`}
          </p>
        )}
      </section>

      <section className={s.group}>
        <h2>Table rules</h2>
        <Row label="Decks" htmlFor="o9-decks">
          <select id="o9-decks" className={s.input} value={r.decks} disabled={disabled} onChange={(e) => setRules({ decks: Number(e.target.value) })}>
            {LIMITS.decks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Penetration" hint={`${pen}% of the shoe dealt before the cut card`} htmlFor="o9-pen">
          <div className={s.penWrap}>
            <input
              id="o9-pen"
              type="range"
              className={s.range}
              min={LIMITS.penetration.min * 100}
              max={LIMITS.penetration.max * 100}
              step={1}
              value={pen}
              disabled={disabled}
              onChange={(e) => setRules({ penetration: Number(e.target.value) / 100 })}
            />
            <span className={s.penVal}>{pen}%</span>
          </div>
          <div className={s.quick}>
            {[50, 66, 75, 85].map((p) => (
              <button key={p} type="button" className={pen === p ? s.quickOn : ''} disabled={disabled} onClick={() => setRules({ penetration: p / 100 })}>
                {p}%
              </button>
            ))}
          </div>
        </Row>
        <Row label="Dealer soft 17">
          <Seg label="Dealer soft 17" value={r.dealerHitsSoft17} disabled={disabled} onChange={(v) => setRules({ dealerHitsSoft17: v })} options={[{ v: false, label: 'Stands (S17)' }, { v: true, label: 'Hits (H17)' }]} />
        </Row>
        <Row label="Blackjack pays">
          <Seg label="Blackjack pays" value={r.blackjackPayout} disabled={disabled} onChange={(v) => setRules({ blackjackPayout: v })} options={[{ v: 1.5, label: '3:2' }, { v: 1.2, label: '6:5' }]} />
        </Row>
        <Row label="Double after split">
          <Seg label="Double after split" value={r.doubleAfterSplit} disabled={disabled} onChange={(v) => setRules({ doubleAfterSplit: v })} options={[{ v: true, label: 'Yes' }, { v: false, label: 'No' }]} />
        </Row>
        <Row label="Resplit" htmlFor="o9-resplit">
          <select id="o9-resplit" className={s.input} value={r.resplit} disabled={disabled} onChange={(e) => setRules({ resplit: e.target.value as Rules['resplit'] })}>
            <option value="none">No resplit (2 hands)</option>
            <option value="four">Up to 4 hands</option>
            <option value="unlimited">Unlimited</option>
          </select>
        </Row>
        <Row label="Resplit aces">
          <Seg label="Resplit aces" value={r.resplitAces} disabled={disabled} onChange={(v) => setRules({ resplitAces: v })} options={[{ v: false, label: 'No' }, { v: true, label: 'Yes' }]} />
        </Row>
        <Row label="Hit split aces">
          <Seg label="Hit split aces" value={r.hitSplitAces} disabled={disabled} onChange={(v) => setRules({ hitSplitAces: v })} options={[{ v: false, label: 'No' }, { v: true, label: 'Yes' }]} />
        </Row>
        <Row label="Surrender">
          <Seg label="Surrender" value={r.surrender} disabled={disabled} onChange={(v) => setRules({ surrender: v })} options={[{ v: 'none', label: 'None' }, { v: 'late', label: 'Late' }]} />
        </Row>
      </section>

      <section className={s.group}>
        <h2>Run</h2>
        <Row label="Rounds per strategy" hint="e.g. 500k, 10M" htmlFor="o9-rounds">
          <CountInput id="o9-rounds" value={form.rounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} disabled={disabled} onChange={(n) => setForm({ ...form, rounds: n })} />
          <div className={s.quick}>
            {[100_000, 1_000_000, 10_000_000].map((n) => (
              <button key={n} type="button" className={form.rounds === n ? s.quickOn : ''} disabled={disabled} onClick={() => setForm({ ...form, rounds: n })}>
                {formatCompact(n)}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Session length" hint={`hands · ≈ ${hours(form.sessionLength / plan.handsPerHour)} at your pace`} htmlFor="o9-session">
          <CountInput id="o9-session" value={form.sessionLength} min={LIMITS.sessionLength.min} max={LIMITS.sessionLength.max} disabled={disabled} onChange={(n) => setForm({ ...form, sessionLength: n })} />
        </Row>
        <Row label="Seed" htmlFor="o9-seed">
          <input
            id="o9-seed"
            className={s.input}
            type="number"
            value={form.seed}
            disabled={disabled}
            onChange={(e) => setForm({ ...form, seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
          />
        </Row>
        <Row label="Workers" hint={`parallel threads; this machine suggests ${Math.max(1, maxWorkers - 1)}`} htmlFor="o9-workers">
          <div className={s.penWrap}>
            <input id="o9-workers" type="range" className={s.range} min={1} max={maxWorkers} value={form.workers} disabled={disabled} onChange={(e) => setForm({ ...form, workers: Number(e.target.value) })} />
            <span className={s.penVal}>{form.workers}</span>
          </div>
        </Row>
        <Row label="Edge-model fit rounds" hint="only used if perfect play needs a new model" htmlFor="o9-fit">
          <CountInput id="o9-fit" value={form.fitRounds} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} disabled={disabled} onChange={(n) => setForm({ ...form, fitRounds: n })} />
        </Row>
        <p className={s.estimate}>
          Rough estimate: <strong>{form.strategies.length ? formatDuration(est) : '—'}</strong> with {form.workers} worker{form.workers === 1 ? '' : 's'}
          {anySlow && ' (exact strategies dominate)'}.
        </p>
      </section>
    </div>
  );
}
