'use client';

import { useEffect, useState } from 'react';
import { LIMITS, STRATEGY_COLOR, STRATEGY_INFO, STRATEGY_ORDER, formatCompact, formatDuration, formatInt, parseCount, type StrategyName } from '../../../lib/sim';
import { SWEEP_VARS, SWEEP_VAR_ORDER, modelStatus, type LabSettings, type Rules, type SweepPoint, type SweepVar } from './sweep';
import css from './lab.module.css';

type SetLab = (fn: (l: LabSettings) => LabSettings) => void;

/** A text input for round counts that accepts 500k / 2M / 1,000,000. */
function CountInput({ value, onChange, min, max, disabled, id }: { value: number; onChange: (n: number) => void; min: number; max: number; disabled?: boolean; id: string }) {
  const [text, setText] = useState(formatCompact(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatCompact(value));
  }, [value, focused]);
  const parsed = parseCount(text);
  const bad = parsed === null || parsed < min || parsed > max;
  return (
    <span className={css.countWrap}>
      <input
        id={id}
        className={`${css.input} ${bad ? css.inputBad : ''}`}
        value={text}
        disabled={disabled}
        inputMode="numeric"
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setText(formatCompact(value));
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseCount(e.target.value);
          if (n !== null && n >= min && n <= max) onChange(n);
        }}
      />
      <span className={css.countHint}>{bad ? `${formatCompact(min)}–${formatCompact(max)}` : formatInt(parsed!)}</span>
    </span>
  );
}

function NumberInput({ value, onChange, min, max, step = 1, disabled, id, suffix }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; disabled?: boolean; id: string; suffix?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <span className={css.numWrap}>
      <input
        id={id}
        type="number"
        className={css.input}
        value={text}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(String(value))}
      />
      {suffix && <span className={css.suffix}>{suffix}</span>}
    </span>
  );
}

function Segmented<T extends string | number | boolean>({ options, value, onChange, disabled, label }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void; disabled?: boolean; label: string }) {
  return (
    <div className={css.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          className={o.v === value ? css.segOn : ''}
          disabled={disabled}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Question bar: sweep variable, range and strategies ─────────────────

interface Preset {
  name: string;
  hint: string;
  apply: (l: LabSettings) => LabSettings;
}

const PRESETS: Preset[] = [
  {
    name: 'Perfect vs Hi-Lo: 50% vs 75%',
    hint: 'Both rule sets have bundled edge models, so no fitting',
    apply: (l) => ({
      ...l,
      sweep: { ...l.sweep, variable: 'penetration', penFrom: 50, penTo: 75, penStep: 25 },
      strategies: ['counter', 'perfect'],
      rules: { ...l.rules, decks: 8, dealerHitsSoft17: false, doubleAfterSplit: true, resplit: 'four', resplitAces: false, hitSplitAces: false, surrender: 'none', blackjackPayout: 1.5 },
    }),
  },
  {
    name: 'Penetration 50→90%, counting',
    hint: 'Flat, ramp and Hi-Lo across nine penetrations',
    apply: (l) => ({ ...l, sweep: { ...l.sweep, variable: 'penetration', penFrom: 50, penTo: 90, penStep: 5 }, strategies: ['flat', 'ramp', 'counter'] }),
  },
  {
    name: 'Deck count',
    hint: '1, 2, 4, 6 and 8 decks, flat vs Hi-Lo',
    apply: (l) => ({ ...l, sweep: { ...l.sweep, variable: 'decks', decks: [1, 2, 4, 6, 8] }, strategies: ['flat', 'counter'] }),
  },
  {
    name: '3:2 vs 6:5',
    hint: 'What the 6:5 payout costs each strategy',
    apply: (l) => ({ ...l, sweep: { ...l.sweep, variable: 'payout' }, strategies: ['flat', 'counter'] }),
  },
];

export function QuestionBar({ lab, setLab, disabled, points, estimate, cells, sessions, workers, onRun, onStop, running, problems }: {
  lab: LabSettings;
  setLab: SetLab;
  disabled: boolean;
  points: SweepPoint[];
  estimate: number;
  cells: number;
  sessions: number;
  workers: number;
  onRun: () => void;
  onStop: () => void;
  running: boolean;
  problems: string[];
}) {
  const v = lab.sweep.variable;
  const setSweep = (patch: Partial<LabSettings['sweep']>) => setLab((l) => ({ ...l, sweep: { ...l.sweep, ...patch } }));
  const toggleStrategy = (s: StrategyName) =>
    setLab((l) => ({ ...l, strategies: l.strategies.includes(s) ? l.strategies.filter((x) => x !== s) : [...l.strategies, s] }));
  const slowChosen = lab.strategies.some((s) => STRATEGY_INFO[s].slow);
  const perfect = lab.strategies.includes('perfect');
  const missing = perfect ? points.filter((p) => modelStatus(p.apply(lab.rules)) === 'missing') : [];

  return (
    <section className={css.question} aria-label="Sweep question">
      <div className={css.sentence}>
        <span>How does</span>
        <select
          className={css.bigSelect}
          value={v}
          disabled={disabled}
          aria-label="Variable to sweep"
          onChange={(e) => setSweep({ variable: e.target.value as SweepVar })}
        >
          {SWEEP_VAR_ORDER.map((id) => (
            <option key={id} value={id}>
              {SWEEP_VARS[id].name.toLowerCase()}
            </option>
          ))}
        </select>
        <span>change the edge of</span>
        <div className={css.chips} role="group" aria-label="Strategies">
          {STRATEGY_ORDER.map((s) => {
            const on = lab.strategies.includes(s);
            const info = STRATEGY_INFO[s];
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                title={`${info.description}\nPlay: ${info.play}\nBet: ${info.bet}${info.slow ? '\nExact strategy: about 40x slower' : ''}`}
                className={`${css.chip} ${on ? css.chipOn : ''}`}
                onClick={() => toggleStrategy(s)}
              >
                <span className={css.swatch} style={{ background: on ? STRATEGY_COLOR[s] : 'transparent', borderColor: STRATEGY_COLOR[s] }} />
                {info.name}
                {info.slow && <span className={css.slowTag}>40× slower</span>}
              </button>
            );
          })}
        </div>
        <span>?</span>
      </div>

      <div className={css.rangeRow}>
        {v === 'penetration' && (
          <>
            <label className={css.inline}>
              From
              <NumberInput id="o6-pen-from" value={lab.sweep.penFrom} min={25} max={95} step={1} suffix="%" disabled={disabled} onChange={(n) => setSweep({ penFrom: n })} />
            </label>
            <label className={css.inline}>
              to
              <NumberInput id="o6-pen-to" value={lab.sweep.penTo} min={25} max={95} step={1} suffix="%" disabled={disabled} onChange={(n) => setSweep({ penTo: n })} />
            </label>
            <label className={css.inline}>
              step
              <NumberInput id="o6-pen-step" value={lab.sweep.penStep} min={1} max={70} step={1} suffix="pts" disabled={disabled} onChange={(n) => setSweep({ penStep: n })} />
            </label>
          </>
        )}
        {v === 'decks' && (
          <div className={css.inline}>
            Decks
            <div className={css.chips}>
              {LIMITS.decks.map((d) => {
                const on = lab.sweep.decks.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    disabled={disabled}
                    className={`${css.chip} ${css.chipSmall} ${on ? css.chipOn : ''}`}
                    onClick={() => setSweep({ decks: on ? lab.sweep.decks.filter((x) => x !== d) : [...lab.sweep.decks, d] })}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {v !== 'penetration' && v !== 'decks' && <span className={css.muted}>Runs both settings; every other rule stays as set under Fixed conditions.</span>}
        <div className={css.values} aria-label="Sweep values">
          {points.map((p) => (
            <span key={p.key} className={css.valueTag}>
              {p.label}
            </span>
          ))}
          <span className={css.faint}>
            {points.length} value{points.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className={css.presets}>
        <span className={css.faint}>Presets</span>
        {PRESETS.map((p) => (
          <button key={p.name} type="button" className={css.preset} title={p.hint} disabled={disabled} onClick={() => setLab(p.apply)}>
            {p.name}
          </button>
        ))}
      </div>

      {slowChosen && (
        <p className={css.note}>
          <strong>Exact strategies are about 40× slower</strong> than counting ones (every decision is worked out from the cards left), so they get their own round
          count under Fixed conditions ({formatCompact(lab.exactRounds)} vs {formatCompact(lab.rounds)}).
        </p>
      )}
      {missing.length > 0 && (
        <p className={`${css.note} ${css.warn}`}>
          <strong>Edge-model fitting:</strong> perfect play sizes bets from an edge model fitted for each rule set. {missing.length} of {points.length} sweep value
          {points.length === 1 ? '' : 's'} ({missing.map((p) => p.label).join(', ')}) {missing.length === 1 ? 'has' : 'have'} no model yet, so each first runs a {formatCompact(lab.fitRounds)}
          -round flat-bet fit before perfect play starts. Fitted models are saved in this browser and reused next time. Bundled models: 8 decks, S17, 50% and 75%
          penetration with the default rules.
        </p>
      )}

      <div className={css.actionRow}>
        <div className={css.estimate}>
          <span>
            <strong>{cells}</strong> cells
          </span>
          <span>
            <strong>{sessions}</strong> sessions
          </span>
          <span>
            ≈ <strong>{formatDuration(estimate)}</strong> on {workers} worker{workers === 1 ? '' : 's'}
          </span>
          {problems.map((p) => (
            <span key={p} className={css.problem}>
              {p}
            </span>
          ))}
        </div>
        {running ? (
          <button type="button" className={`${css.btn} ${css.btnStop}`} onClick={onStop}>
            ■ Stop sweep
          </button>
        ) : (
          <button type="button" className={`${css.btn} ${css.btnRun}`} onClick={onRun} disabled={problems.length > 0}>
            ▶ Run sweep
          </button>
        )}
      </div>
    </section>
  );
}

// ── Fixed conditions: every rule and run variable ─────────────────────

export function Conditions({ lab, setLab, disabled, maxWorkers }: { lab: LabSettings; setLab: SetLab; disabled: boolean; maxWorkers: number }) {
  const swept = SWEEP_VARS[lab.sweep.variable].rule;
  const setRule = <K extends keyof Rules>(k: K, val: Rules[K]) => setLab((l) => ({ ...l, rules: { ...l.rules, [k]: val } }));
  const r = lab.rules;
  const off = (k: keyof Rules) => disabled || swept === k;
  const sweptTag = (k: keyof Rules) => (swept === k ? <span className={css.sweptTag}>swept</span> : null);
  const exactChosen = lab.strategies.some((s) => STRATEGY_INFO[s].slow);

  return (
    <aside className={css.conditions} aria-label="Fixed conditions">
      <h2>Fixed conditions</h2>
      <p className={css.faint}>Held constant at every sweep value. The swept rule is taken over by the sweep.</p>

      <div className={css.group}>
        <h3>Table rules</h3>
        <div className={css.field}>
          <label htmlFor="o6-decks">Decks {sweptTag('decks')}</label>
          <select id="o6-decks" className={css.input} value={r.decks} disabled={off('decks')} onChange={(e) => setRule('decks', Number(e.target.value))}>
            {LIMITS.decks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className={css.field}>
          <span>Dealer soft 17 {sweptTag('dealerHitsSoft17')}</span>
          <Segmented label="Dealer soft 17" value={r.dealerHitsSoft17} disabled={off('dealerHitsSoft17')} onChange={(v) => setRule('dealerHitsSoft17', v)} options={[{ v: false, label: 'Stands' }, { v: true, label: 'Hits' }]} />
        </div>
        <div className={css.field}>
          <span>Double after split {sweptTag('doubleAfterSplit')}</span>
          <Segmented label="Double after split" value={r.doubleAfterSplit} disabled={off('doubleAfterSplit')} onChange={(v) => setRule('doubleAfterSplit', v)} options={[{ v: true, label: 'On' }, { v: false, label: 'Off' }]} />
        </div>
        <div className={css.field}>
          <label htmlFor="o6-resplit">Resplit limit</label>
          <select id="o6-resplit" className={css.input} value={r.resplit} disabled={disabled} onChange={(e) => setRule('resplit', e.target.value as Rules['resplit'])}>
            <option value="none">One split only</option>
            <option value="four">Up to 4 hands</option>
            <option value="unlimited">Unlimited</option>
          </select>
        </div>
        <div className={css.field}>
          <span>Resplit aces {sweptTag('resplitAces')}</span>
          <Segmented label="Resplit aces" value={r.resplitAces} disabled={off('resplitAces')} onChange={(v) => setRule('resplitAces', v)} options={[{ v: false, label: 'No' }, { v: true, label: 'Yes' }]} />
        </div>
        <div className={css.field}>
          <span>Hit split aces</span>
          <Segmented label="Hit split aces" value={r.hitSplitAces} disabled={disabled} onChange={(v) => setRule('hitSplitAces', v)} options={[{ v: false, label: 'No' }, { v: true, label: 'Yes' }]} />
        </div>
        <div className={css.field}>
          <span>Late surrender {sweptTag('surrender')}</span>
          <Segmented label="Late surrender" value={r.surrender} disabled={off('surrender')} onChange={(v) => setRule('surrender', v)} options={[{ v: 'none', label: 'Off' }, { v: 'late', label: 'Late' }]} />
        </div>
        <div className={css.field}>
          <span>Blackjack pays {sweptTag('blackjackPayout')}</span>
          <Segmented label="Blackjack payout" value={r.blackjackPayout} disabled={off('blackjackPayout')} onChange={(v) => setRule('blackjackPayout', v)} options={[{ v: 1.5, label: '3:2' }, { v: 1.2, label: '6:5' }]} />
        </div>
        <div className={css.field}>
          <label htmlFor="o6-pen">Penetration {sweptTag('penetration')}</label>
          <div className={css.sliderRow}>
            <input
              id="o6-pen"
              type="range"
              min={LIMITS.penetration.min * 100}
              max={LIMITS.penetration.max * 100}
              step={5}
              value={Math.round(r.penetration * 100)}
              disabled={off('penetration')}
              onChange={(e) => setRule('penetration', Number(e.target.value) / 100)}
            />
            <span className={css.sliderValue}>{Math.round(r.penetration * 100)}%</span>
          </div>
        </div>
      </div>

      <div className={css.group}>
        <h3>Run</h3>
        <div className={css.field}>
          <label htmlFor="o6-rounds">Rounds per counting strategy</label>
          <CountInput id="o6-rounds" value={lab.rounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, rounds: n }))} />
        </div>
        <div className={css.field}>
          <label htmlFor="o6-exact-rounds">
            Rounds per exact strategy <span className={css.faint}>{exactChosen ? '~40× slower' : 'unused'}</span>
          </label>
          <CountInput id="o6-exact-rounds" value={lab.exactRounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, exactRounds: n }))} />
        </div>
        <div className={css.fieldPair}>
          <div className={css.field}>
            <label htmlFor="o6-seed">Seed</label>
            <NumberInput id="o6-seed" value={lab.seed} min={0} max={2 ** 31 - 1} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, seed: Math.round(n) }))} />
          </div>
          <div className={css.field}>
            <label htmlFor="o6-workers">Workers</label>
            <NumberInput id="o6-workers" value={lab.workers} min={1} max={maxWorkers} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, workers: Math.round(n) }))} />
          </div>
        </div>
        <div className={css.fieldPair}>
          <div className={css.field}>
            <label htmlFor="o6-bankroll">Bankroll (units)</label>
            <NumberInput id="o6-bankroll" value={lab.bankroll} min={LIMITS.bankroll.min} max={LIMITS.bankroll.max} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, bankroll: n }))} />
          </div>
          <div className={css.field}>
            <label htmlFor="o6-session">Session length</label>
            <NumberInput id="o6-session" value={lab.sessionLength} min={LIMITS.sessionLength.min} max={LIMITS.sessionLength.max} step={100} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, sessionLength: Math.round(n) }))} />
          </div>
        </div>
        <div className={css.field}>
          <label htmlFor="o6-fit">
            Edge-model fit rounds <span className={css.faint}>{lab.strategies.includes('perfect') ? 'per missing model' : 'perfect only'}</span>
          </label>
          <CountInput id="o6-fit" value={lab.fitRounds} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} disabled={disabled} onChange={(n) => setLab((l) => ({ ...l, fitRounds: n }))} />
        </div>
        <div className={css.field}>
          <span>Queue order</span>
          <Segmented
            label="Queue order"
            value={lab.order}
            disabled={disabled}
            onChange={(v) => setLab((l) => ({ ...l, order: v }))}
            options={[
              { v: 'value', label: 'By value' },
              { v: 'fast-first', label: 'Counting first' },
            ]}
          />
          <span className={css.help}>
            {lab.order === 'value' ? 'Finishes one sweep value at a time.' : 'Draws every counting line first, then fills in the slow exact strategies.'}
          </span>
        </div>
        <p className={css.help}>Every sweep value and strategy uses the same seed, as the command line does, so any cell can be reproduced exactly.</p>
      </div>
    </aside>
  );
}

export const sweepTitle = (lab: LabSettings) => SWEEP_VARS[lab.sweep.variable].name;
