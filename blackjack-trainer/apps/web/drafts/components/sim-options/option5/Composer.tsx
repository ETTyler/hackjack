'use client';

import { useEffect, useState } from 'react';
import {
  describeRules,
  findModel,
  formatCompact,
  formatDuration,
  formatInt,
  LIMITS,
  parseCount,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  type SimSettings,
  type StrategyName,
} from '../../../lib/sim';
import type { Draft, Rates } from './store';
import css from './notebook.module.css';

type Rules = SimSettings['rules'];

/** Estimated seconds for a run with these settings, from measured (or default) per-worker speeds. */
export function estimateSeconds(s: SimSettings, rates: Rates, needsFit: boolean): number {
  const w = Math.max(1, s.workers);
  let t = needsFit ? s.fitRounds / (rates.fast * 0.8 * w) : 0;
  for (const k of s.strategies) t += s.rounds / ((STRATEGY_INFO[k].slow ? rates.slow : rates.fast) * w);
  return t;
}

/** A count input ("1M", "250k", "1,000,000") that commits a number when valid. */
function CountInput({ value, onChange, min, max, id, label }: { value: number; onChange: (n: number) => void; min: number; max: number; id: string; label: string }) {
  const [text, setText] = useState(formatInt(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(formatInt(value));
  }, [value, focus]);
  const parsed = parseCount(text);
  const bad = parsed === null || parsed < min || parsed > max;
  return (
    <input
      id={id}
      aria-label={label}
      className={`${css.input} ${bad ? css.invalid : ''}`}
      value={text}
      inputMode="numeric"
      onFocus={() => setFocus(true)}
      onBlur={() => {
        setFocus(false);
        if (!bad) setText(formatInt(parsed!));
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseCount(e.target.value);
        if (n !== null && n >= min && n <= max) onChange(n);
      }}
      title={`${formatInt(min)} to ${formatInt(max)}; k, M and B work (e.g. 500k, 2M)`}
    />
  );
}

function NumInput({ value, onChange, min, max, id, label, step = 1 }: { value: number; onChange: (n: number) => void; min: number; max: number; id: string; label: string; step?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const n = Number(text);
  const bad = text.trim() === '' || !Number.isFinite(n) || n < min || n > max;
  return (
    <input
      id={id}
      aria-label={label}
      type="number"
      min={min}
      max={max}
      step={step}
      className={`${css.input} ${bad ? css.invalid : ''}`}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) onChange(v);
      }}
    />
  );
}

function Seg<T extends string | number | boolean>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className={css.seg} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          className={value === o.v ? css.segOn : ''}
          onClick={() => onChange(o.v)}
          title={o.title}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface ComposerProps {
  draft: Draft;
  onChange: (d: Draft) => void;
  onRun: () => void;
  /** Queue the same settings twice, at 75% and 50% penetration, and compare them when both finish. */
  onRunPair: () => void;
  busy: boolean;
  queued: number;
  rates: Rates;
  maxWorkers: number;
  flash: boolean;
}

export function Composer({ draft, onChange, onRun, onRunPair, busy, queued, rates, maxWorkers, flash }: ComposerProps) {
  const s = draft.settings;
  const r = s.rules;
  const set = (patch: Partial<SimSettings>) => onChange({ ...draft, settings: { ...s, ...patch } });
  const setRules = (patch: Partial<Rules>) => set({ rules: { ...r, ...patch } });
  const toggle = (k: StrategyName) =>
    set({ strategies: s.strategies.includes(k) ? s.strategies.filter((x) => x !== k) : STRATEGY_ORDER.filter((x) => x === k || s.strategies.includes(x)) });

  const [model, setModel] = useState<ReturnType<typeof findModel>>(undefined);
  useEffect(() => setModel(findModel(r)), [r]);
  const wantsPerfect = s.strategies.includes('perfect');
  const needsFit = wantsPerfect && !model;
  const est = estimateSeconds(s, rates, needsFit);
  const slowChosen = s.strategies.filter((k) => STRATEGY_INFO[k].slow);
  const pen = Math.round(r.penetration * 100);
  const valid = s.strategies.length > 0;

  return (
    <section className={`${css.composer} ${flash ? css.flash : ''}`} aria-label="New experiment">
      <div className={css.composerTop}>
        <div className={css.nameBlock}>
          <label className={css.eyebrow} htmlFor="o5-name">New experiment</label>
          <input
            id="o5-name"
            className={css.nameInput}
            placeholder="Name it, e.g. Perfect play at 50% pen"
            value={draft.name}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            maxLength={120}
          />
          <textarea
            className={css.noteInput}
            placeholder="Hypothesis or note (optional): what do you expect and why?"
            value={draft.note}
            rows={1}
            onChange={(e) => onChange({ ...draft, note: e.target.value })}
            maxLength={2000}
            aria-label="Note"
          />
        </div>
        <div className={css.runBlock}>
          <button type="button" className={css.runBtn} onClick={onRun} disabled={!valid}>
            {busy ? 'Add to queue' : 'Run experiment'}
          </button>
          <button type="button" className={css.pairBtn} onClick={onRunPair} disabled={!valid} title="Queues these settings twice, at 75% and at 50% penetration, then opens them side by side">
            Run as 75% vs 50% pen pair
          </button>
          <div className={css.estimate}>
            {valid ? (
              <>
                ≈ {formatDuration(est)} on {s.workers} worker{s.workers === 1 ? '' : 's'}
                {busy && <span> · after {queued + 1} ahead</span>}
              </>
            ) : (
              <span className={css.warnText}>Choose at least one strategy</span>
            )}
          </div>
        </div>
      </div>

      <div className={css.composerGrid}>
        <fieldset className={css.group}>
          <legend>Strategies</legend>
          <div className={css.stratList}>
            {STRATEGY_ORDER.map((k) => {
              const info = STRATEGY_INFO[k];
              const on = s.strategies.includes(k);
              return (
                <label key={k} className={`${css.strat} ${on ? css.stratOn : ''}`} title={`Play: ${info.play}. Bet: ${info.bet}.`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(k)} />
                  <span className={css.swatch} style={{ background: STRATEGY_COLOR[k] }} aria-hidden />
                  <span className={css.stratText}>
                    <span className={css.stratName}>
                      {info.name}
                      {info.slow && <span className={css.slowTag} title="Exact strategies work out every decision from the cards left: about 40 times slower than counting">~40× slower</span>}
                    </span>
                    <span className={css.stratDesc}>{info.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {wantsPerfect && (
            <p className={needsFit ? css.callout : css.calloutQuiet}>
              {model ? (
                <>Perfect play sizes bets from an edge model: using the {model.source === 'bundled' ? 'bundled' : 'browser-fitted'} model for {describeRules(model.rules)}.</>
              ) : (
                <>
                  No edge model for these rules yet, so the run first fits one on {formatCompact(s.fitRounds)} flat-bet rounds (set below) and keeps it in this
                  browser. Bundled models: 8 decks, S17, DAS, 3:2 at 75% and 50% penetration.
                </>
              )}
            </p>
          )}
          {slowChosen.length > 0 && s.rounds > 2_000_000 && (
            <p className={css.callout}>
              {slowChosen.map((k) => STRATEGY_INFO[k].name).join(', ')} {slowChosen.length === 1 ? 'is' : 'are'} about 40× slower than counting: {formatCompact(s.rounds)} rounds is
              a long run.
            </p>
          )}
        </fieldset>

        <fieldset className={css.group}>
          <legend>Table rules</legend>
          <div className={css.field}>
            <label htmlFor="o5-pen">
              Penetration <strong className={css.fieldValue}>{pen}%</strong>
            </label>
            <div className={css.penRow}>
              <input
                id="o5-pen"
                type="range"
                min={LIMITS.penetration.min * 100}
                max={LIMITS.penetration.max * 100}
                step={5}
                value={pen}
                onChange={(e) => setRules({ penetration: Number(e.target.value) / 100 })}
                className={css.range}
              />
              <div className={css.chips}>
                {[50, 75].map((p) => (
                  <button key={p} type="button" className={pen === p ? css.chipOn : css.chip} onClick={() => setRules({ penetration: p / 100 })}>
                    {p}%
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>Decks</span>
            <Seg value={r.decks} label="Decks" onChange={(v) => setRules({ decks: v })} options={LIMITS.decks.map((d) => ({ v: d as number, label: String(d) }))} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>Dealer soft 17</span>
            <Seg value={r.dealerHitsSoft17} label="Dealer soft 17" onChange={(v) => setRules({ dealerHitsSoft17: v })} options={[{ v: false, label: 'Stands (S17)' }, { v: true, label: 'Hits (H17)' }]} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>Blackjack pays</span>
            <Seg value={r.blackjackPayout} label="Blackjack pays" onChange={(v) => setRules({ blackjackPayout: v })} options={[{ v: 1.5 as const, label: '3:2' }, { v: 1.2 as const, label: '6:5' }]} />
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>Resplit</span>
            <Seg
              value={r.resplit}
              label="Resplit"
              onChange={(v) => setRules({ resplit: v, ...(v === 'none' ? { resplitAces: false } : {}) })}
              options={[{ v: 'none' as const, label: 'None' }, { v: 'four' as const, label: 'To 4' }, { v: 'unlimited' as const, label: 'Unlimited' }]}
            />
          </div>
          <div className={css.switches}>
            <label className={css.switch}>
              <input type="checkbox" checked={r.doubleAfterSplit} onChange={(e) => setRules({ doubleAfterSplit: e.target.checked })} />
              Double after split
            </label>
            <label className={css.switch}>
              <input type="checkbox" checked={r.surrender === 'late'} onChange={(e) => setRules({ surrender: e.target.checked ? 'late' : 'none' })} />
              Late surrender
            </label>
            <label className={css.switch} title={r.resplit === 'none' ? 'Needs resplitting allowed' : undefined}>
              <input type="checkbox" checked={r.resplitAces} disabled={r.resplit === 'none'} onChange={(e) => setRules({ resplitAces: e.target.checked })} />
              Resplit aces
            </label>
            <label className={css.switch}>
              <input type="checkbox" checked={r.hitSplitAces} onChange={(e) => setRules({ hitSplitAces: e.target.checked })} />
              Hit split aces
            </label>
          </div>
        </fieldset>

        <fieldset className={css.group}>
          <legend>Run</legend>
          <div className={css.field}>
            <label htmlFor="o5-rounds" className={css.fieldLabel}>
              Rounds per strategy
            </label>
            <div className={css.inline}>
              <CountInput id="o5-rounds" label="Rounds per strategy" value={s.rounds} onChange={(n) => set({ rounds: n })} min={LIMITS.rounds.min} max={LIMITS.rounds.max} />
              <div className={css.chips}>
                {[100_000, 1_000_000, 10_000_000].map((n) => (
                  <button key={n} type="button" className={s.rounds === n ? css.chipOn : css.chip} onClick={() => set({ rounds: n })}>
                    {formatCompact(n)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={css.pair}>
            <div className={css.field}>
              <label htmlFor="o5-seed" className={css.fieldLabel}>
                Seed
              </label>
              <div className={css.inline}>
                <NumInput id="o5-seed" label="Seed" value={s.seed} min={0} max={2 ** 31 - 1} onChange={(n) => set({ seed: Math.round(n) })} />
                <button type="button" className={css.iconBtn} title="Random seed" aria-label="Random seed" onClick={() => set({ seed: Math.floor(Math.random() * 1_000_000) })}>
                  ⟳
                </button>
              </div>
            </div>
            <div className={css.field}>
              <label htmlFor="o5-workers" className={css.fieldLabel}>
                Workers <span className={css.hint}>(of {maxWorkers} suggested)</span>
              </label>
              <NumInput id="o5-workers" label="Workers" value={s.workers} min={1} max={32} onChange={(n) => set({ workers: Math.round(n) })} />
            </div>
          </div>
          <div className={css.pair}>
            <div className={css.field}>
              <label htmlFor="o5-bankroll" className={css.fieldLabel}>
                Bankroll (units)
              </label>
              <CountInput id="o5-bankroll" label="Bankroll in units" value={s.bankroll} onChange={(n) => set({ bankroll: n })} min={LIMITS.bankroll.min} max={LIMITS.bankroll.max} />
            </div>
            <div className={css.field}>
              <label htmlFor="o5-session" className={css.fieldLabel}>
                Session length (rounds)
              </label>
              <CountInput id="o5-session" label="Session length in rounds" value={s.sessionLength} onChange={(n) => set({ sessionLength: n })} min={LIMITS.sessionLength.min} max={LIMITS.sessionLength.max} />
            </div>
          </div>
          <div className={css.field}>
            <label htmlFor="o5-fit" className={css.fieldLabel}>
              Edge-model fit rounds <span className={css.hint}>(only when perfect play needs a new model)</span>
            </label>
            <CountInput id="o5-fit" label="Edge-model fit rounds" value={s.fitRounds} onChange={(n) => set({ fitRounds: n })} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} />
          </div>
        </fieldset>
      </div>
    </section>
  );
}
