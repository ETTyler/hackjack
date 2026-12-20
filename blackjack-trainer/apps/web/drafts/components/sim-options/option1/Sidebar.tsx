'use client';

import type { Rules } from '@bj/engine';
import {
  LIMITS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  formatDuration,
  formatInt,
  type SimSettings,
  type StoredModel,
  type StrategyName,
} from '../../../lib/sim';
import { CountInput, Field, Section, Segmented, Toggle } from './fields';
import { estimateSeconds } from './util';
import css from './option1.module.css';

interface Props {
  settings: SimSettings;
  onChange: (s: SimSettings) => void;
  running: boolean;
  maxWorkers: number;
  /** Edge model for perfect play under the current rules; undefined = none, null = not known yet. */
  model: StoredModel | undefined | null;
  onRun: () => void;
  onStop: () => void;
  onReset: () => void;
  canReset: boolean;
}

export function Sidebar({ settings, onChange, running, maxWorkers, model, onRun, onStop, onReset, canReset }: Props) {
  const rules = settings.rules;
  const setRules = (patch: Partial<Rules>) => onChange({ ...settings, rules: { ...rules, ...patch } });
  const set = (patch: Partial<SimSettings>) => onChange({ ...settings, ...patch });
  const toggleStrategy = (s: StrategyName) =>
    set({ strategies: settings.strategies.includes(s) ? settings.strategies.filter((x) => x !== s) : [...settings.strategies, s] });

  const wantsPerfect = settings.strategies.includes('perfect');
  const needsFit = wantsPerfect && model === undefined;
  const eta = estimateSeconds(settings, needsFit);
  const anySlow = settings.strategies.some((s) => STRATEGY_INFO[s].slow);
  const pen = Math.round(rules.penetration * 100);

  return (
    <aside className={css.sidebar} aria-label="Simulation settings">
      <div className={css.sidebarScroll}>
        <fieldset className={css.fieldset} disabled={running}>
          <Section title="Rules">
            <Segmented
              label="Decks"
              value={rules.decks}
              options={LIMITS.decks.map((d) => ({ value: d, label: String(d) }))}
              onChange={(decks) => setRules({ decks })}
            />
            <Field label="Penetration" hint={`${pen}% dealt`} htmlFor="o1-pen">
              <div className={css.rangeRow}>
                <input
                  id="o1-pen"
                  type="range"
                  className={css.range}
                  min={LIMITS.penetration.min * 100}
                  max={LIMITS.penetration.max * 100}
                  step={1}
                  value={pen}
                  onChange={(e) => setRules({ penetration: Number(e.target.value) / 100 })}
                />
              </div>
              <div className={css.chips}>
                {[50, 65, 75, 85].map((p) => (
                  <button key={p} type="button" className={`${css.chip} ${pen === p ? css.chipOn : ''}`} onClick={() => setRules({ penetration: p / 100 })}>
                    {p}%
                  </button>
                ))}
              </div>
            </Field>
            <Segmented
              label="Dealer soft 17"
              value={rules.dealerHitsSoft17 ? 'h17' : 's17'}
              options={[
                { value: 's17', label: 'Stands (S17)' },
                { value: 'h17', label: 'Hits (H17)' },
              ]}
              onChange={(v) => setRules({ dealerHitsSoft17: v === 'h17' })}
            />
            <Segmented
              label="Blackjack pays"
              value={rules.blackjackPayout}
              options={[
                { value: 1.5, label: '3:2' },
                { value: 1.2, label: '6:5' },
              ]}
              onChange={(blackjackPayout) => setRules({ blackjackPayout })}
            />
            <Segmented
              label="Resplit to"
              value={rules.resplit}
              options={[
                { value: 'none', label: '2 hands', title: 'One split only' },
                { value: 'four', label: '4 hands' },
                { value: 'unlimited', label: 'No cap' },
              ]}
              onChange={(resplit) => setRules({ resplit })}
            />
            <Segmented
              label="Surrender"
              value={rules.surrender}
              options={[
                { value: 'none', label: 'None' },
                { value: 'late', label: 'Late' },
              ]}
              onChange={(surrender) => setRules({ surrender })}
            />
            <Toggle label="Double after split" checked={rules.doubleAfterSplit} onChange={(doubleAfterSplit) => setRules({ doubleAfterSplit })} />
            <Toggle label="Resplit aces" checked={rules.resplitAces} onChange={(resplitAces) => setRules({ resplitAces })} />
            <Toggle label="Hit split aces" checked={rules.hitSplitAces} onChange={(hitSplitAces) => setRules({ hitSplitAces })} />
          </Section>

          <Section title="Strategies" aside={<span className={css.sectionAside}>{settings.strategies.length} selected</span>}>
            <div className={css.strategyList}>
              {STRATEGY_ORDER.map((s) => {
                const info = STRATEGY_INFO[s];
                const on = settings.strategies.includes(s);
                return (
                  <label key={s} className={`${css.strategyCard} ${on ? css.strategyCardOn : ''}`} title={`Play: ${info.play}\nBet: ${info.bet}`}>
                    <input type="checkbox" className={css.srOnly} checked={on} onChange={() => toggleStrategy(s)} />
                    <span className={css.checkbox} aria-hidden="true">
                      {on && (
                        <svg viewBox="0 0 12 12" width="10" height="10">
                          <path d="M2 6.5 5 9l5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span className={css.strategyText}>
                      <span className={css.strategyName}>
                        <span className={css.colorKey} style={{ background: STRATEGY_COLOR[s] }} aria-hidden="true" />
                        {info.name}
                        {info.slow && <span className={css.slowBadge}>~40× slower</span>}
                      </span>
                      <span className={css.strategyDesc}>{info.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {wantsPerfect && (
              <p className={css.note}>
                {model === null
                  ? 'Checking edge model…'
                  : model
                    ? `Edge model ready (${model.source === 'bundled' ? 'bundled' : 'fitted in this browser'}) for these rules.`
                    : `No edge model for these rules: perfect play fits one first, a ${formatInt(settings.fitRounds)}-round flat-bet run.`}
              </p>
            )}
          </Section>

          <Section title="Run size">
            <CountInput
              label="Rounds per strategy"
              value={settings.rounds}
              min={LIMITS.rounds.min}
              max={LIMITS.rounds.max}
              onChange={(rounds) => set({ rounds })}
              presets={[100_000, 1_000_000, 10_000_000, 100_000_000]}
            />
            {anySlow && settings.rounds > 2_000_000 && (
              <p className={css.warn}>Exact strategies run about 40 times slower than counting: {formatInt(settings.rounds)} rounds each will take a while.</p>
            )}
            <div className={css.twoCol}>
              <Field label="Seed" htmlFor="o1-seed">
                <div className={css.inputWithButton}>
                  <input
                    id="o1-seed"
                    className={css.input}
                    inputMode="numeric"
                    value={settings.seed}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, ''));
                      if (Number.isFinite(n)) set({ seed: n });
                    }}
                  />
                  <button type="button" className={css.iconButton} title="Random seed" aria-label="Random seed" onClick={() => set({ seed: Math.floor(Math.random() * 1_000_000) })}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <rect x="2" y="2" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                      <circle cx="5.5" cy="5.5" r="1.1" fill="currentColor" />
                      <circle cx="10.5" cy="10.5" r="1.1" fill="currentColor" />
                      <circle cx="8" cy="8" r="1.1" fill="currentColor" />
                    </svg>
                  </button>
                </div>
              </Field>
              <Field label="Workers" hint={`of ${maxWorkers}`} htmlFor="o1-workers">
                <select id="o1-workers" className={css.input} value={settings.workers} onChange={(e) => set({ workers: Number(e.target.value) })}>
                  {Array.from({ length: maxWorkers }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <CountInput
              label="Edge-model fit rounds"
              value={settings.fitRounds}
              min={LIMITS.fitRounds.min}
              max={LIMITS.fitRounds.max}
              onChange={(fitRounds) => set({ fitRounds })}
              hint={needsFit ? 'will run' : 'only if needed'}
            />
          </Section>

          <Section title="Risk">
            <div className={css.twoCol}>
              <CountInput
                label="Bankroll (units)"
                value={settings.bankroll}
                min={LIMITS.bankroll.min}
                max={LIMITS.bankroll.max}
                onChange={(bankroll) => set({ bankroll })}
              />
              <CountInput
                label="Session (rounds)"
                value={settings.sessionLength}
                min={LIMITS.sessionLength.min}
                max={LIMITS.sessionLength.max}
                onChange={(sessionLength) => set({ sessionLength })}
              />
            </div>
            <p className={css.note}>Risk of ruin uses the bankroll; session ruin and drawdowns split each run into sessions of this length.</p>
          </Section>
        </fieldset>
      </div>

      <div className={css.sidebarFoot}>
        <div className={css.estimate}>
          <span>Estimated time</span>
          <strong>{settings.strategies.length ? `≈ ${formatDuration(eta)}` : '—'}</strong>
        </div>
        <div className={css.runButtons}>
          {running ? (
            <button type="button" className={`${css.button} ${css.buttonStop}`} onClick={onStop}>
              <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                <rect x="1" y="1" width="10" height="10" rx="1.5" fill="currentColor" />
              </svg>
              Stop
            </button>
          ) : (
            <button type="button" className={`${css.button} ${css.buttonRun}`} onClick={onRun} disabled={settings.strategies.length === 0}>
              <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                <path d="M2 1 11 6 2 11z" fill="currentColor" />
              </svg>
              Run simulation
            </button>
          )}
          <button type="button" className={css.button} onClick={onReset} disabled={running || !canReset} title="Clear results">
            Clear
          </button>
        </div>
      </div>
    </aside>
  );
}
