'use client';

import { useEffect, useState } from 'react';
import type { Rules } from '@bj/engine';
import {
  LIMITS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  findModel,
  formatCompact,
  formatDuration,
  parseCount,
  type SimSettings,
  type StrategyName,
} from '../../lib/sim';
import styles from './simulator.module.css';

/** Rough speed per worker, used only for the run-time estimate. */
const FAST_RPS = 400_000;
const SLOW_RPS = 3_000;

export function estimateSeconds(s: SimSettings): number {
  const w = Math.max(1, s.workers);
  let sec = 0;
  for (const id of s.strategies) sec += s.rounds / ((STRATEGY_INFO[id].slow ? SLOW_RPS : FAST_RPS) * w);
  if (s.strategies.includes('perfect') && !findModel(s.rules)) sec += s.fitRounds / (FAST_RPS * w);
  return sec;
}

interface Props {
  settings: SimSettings;
  onChange: (s: SimSettings) => void;
  disabled: boolean;
  maxWorkers: number;
}

export function Settings({ settings, onChange, disabled, maxWorkers }: Props) {
  const set = (patch: Partial<SimSettings>) => onChange({ ...settings, ...patch });
  const setRules = (patch: Partial<Rules>) => onChange({ ...settings, rules: { ...settings.rules, ...patch } });
  const r = settings.rules;
  const toggleStrategy = (id: StrategyName) => {
    const has = settings.strategies.includes(id);
    set({ strategies: has ? settings.strategies.filter((x) => x !== id) : [...settings.strategies, id] });
  };
  const needsFit = settings.strategies.includes('perfect') && !findModel(r);

  return (
    <fieldset className={styles.settings} disabled={disabled}>
      <section className={styles.group}>
        <h2>Strategies</h2>
        <div className={styles.strategyList}>
          {STRATEGY_ORDER.map((id) => {
            const info = STRATEGY_INFO[id];
            const on = settings.strategies.includes(id);
            return (
              <label key={id} className={`${styles.strategy} ${on ? styles.strategyOn : ''}`}>
                <input type="checkbox" checked={on} onChange={() => toggleStrategy(id)} />
                <span className={styles.swatch} style={{ background: STRATEGY_COLOR[id] }} aria-hidden />
                <span>
                  <span className={styles.strategyName}>
                    {info.name}
                    {info.slow && <span className={styles.slowTag}>~40× slower</span>}
                  </span>
                  <span className={styles.strategyDesc}>{info.description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <section className={styles.group}>
        <h2>Table rules</h2>
        <Row label="Decks">
          <select value={r.decks} onChange={(e) => setRules({ decks: Number(e.target.value) })}>
            {LIMITS.decks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </Row>
        <Row label={`Penetration ${Math.round(r.penetration * 100)}%`}>
          <input
            type="range"
            min={LIMITS.penetration.min}
            max={LIMITS.penetration.max}
            step={0.05}
            value={r.penetration}
            onChange={(e) => setRules({ penetration: Number(e.target.value) })}
          />
        </Row>
        <Row label="Dealer soft 17">
          <Seg value={r.dealerHitsSoft17 ? 'h' : 's'} options={[['s', 'Stands'], ['h', 'Hits']]} onChange={(v) => setRules({ dealerHitsSoft17: v === 'h' })} />
        </Row>
        <Row label="Blackjack pays">
          <Seg value={String(r.blackjackPayout)} options={[['1.5', '3:2'], ['1.2', '6:5']]} onChange={(v) => setRules({ blackjackPayout: v === '1.2' ? 1.2 : 1.5 })} />
        </Row>
        <Row label="Surrender">
          <Seg value={r.surrender} options={[['none', 'None'], ['late', 'Late']]} onChange={(v) => setRules({ surrender: v === 'late' ? 'late' : 'none' })} />
        </Row>
        <Row label="Resplit to">
          <Seg
            value={r.resplit}
            options={[['none', '2 hands'], ['four', '4 hands'], ['unlimited', 'No cap']]}
            onChange={(v) => setRules({ resplit: v as Rules['resplit'] })}
          />
        </Row>
        <Check label="Double after split" checked={r.doubleAfterSplit} onChange={(v) => setRules({ doubleAfterSplit: v })} />
        <Check label="Resplit aces" checked={r.resplitAces} onChange={(v) => setRules({ resplitAces: v })} />
        <Check label="Hit split aces" checked={r.hitSplitAces} onChange={(v) => setRules({ hitSplitAces: v })} />
      </section>

      <section className={styles.group}>
        <h2>Run</h2>
        <Row label="Rounds per strategy">
          <CountInput value={settings.rounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} onChange={(rounds) => set({ rounds })} />
        </Row>
        <Row label="Bankroll (units)">
          <CountInput value={settings.bankroll} min={LIMITS.bankroll.min} max={LIMITS.bankroll.max} onChange={(bankroll) => set({ bankroll })} />
        </Row>
        <Row label="Session length (rounds)">
          <CountInput value={settings.sessionLength} min={LIMITS.sessionLength.min} max={LIMITS.sessionLength.max} onChange={(sessionLength) => set({ sessionLength })} />
        </Row>
        <Row label="Seed">
          <input type="number" value={settings.seed} onChange={(e) => set({ seed: Math.trunc(Number(e.target.value) || 0) })} />
        </Row>
        <Row label={`Workers ${settings.workers}`}>
          <input type="range" min={1} max={Math.max(1, maxWorkers)} step={1} value={settings.workers} onChange={(e) => set({ workers: Number(e.target.value) })} />
        </Row>
        {needsFit && (
          <Row label="Edge-model fit rounds">
            <CountInput value={settings.fitRounds} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} onChange={(fitRounds) => set({ fitRounds })} />
          </Row>
        )}
        {needsFit && (
          <p className={styles.note}>
            Perfect play has no edge model for these rules (bundled: 8 decks S17 at 75% and 50%), so one is fitted first.
          </p>
        )}
        <p className={styles.note}>Estimated time: about {formatDuration(estimateSeconds(settings))}.</p>
      </section>
    </fieldset>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.row} role="group" aria-label={label}>
      <span className={styles.rowLabel}>{label}</span>
      {children}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function Seg({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <span className={styles.seg} role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? styles.segOn : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </span>
  );
}

/** Accepts "1M", "500k", "20,000"; commits on blur or Enter, clamped to the limits. */
function CountInput({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(formatCompact(value));
  useEffect(() => setText(formatCompact(value)), [value]);
  const commit = () => {
    const n = parseCount(text);
    if (n === null) return setText(formatCompact(value));
    const clamped = Math.min(max, Math.max(min, n));
    onChange(clamped);
    setText(formatCompact(clamped));
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}
