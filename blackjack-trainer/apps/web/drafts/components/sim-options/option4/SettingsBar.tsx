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
import type { Rules } from '@bj/engine';
import { clamp } from './model';
import styles from './race.module.css';

interface Props {
  settings: SimSettings;
  onChange: (s: SimSettings) => void;
  open: boolean;
  onToggle: () => void;
  running: boolean;
  mounted: boolean;
  maxWorkers: number;
  estimateSeconds: number | null;
  onStart: () => void;
  onStop: () => void;
  canStart: boolean;
}

/** A text input for counts that accepts "500k", "2M", "1e6"; commits on blur or Enter. */
function CountInput({ value, min, max, onCommit, disabled, label, id }: { value: number; min: number; max: number; onCommit: (n: number) => void; disabled?: boolean; label: string; id: string }) {
  const [draft, setDraft] = useState(formatInt(value));
  const [bad, setBad] = useState(false);
  useEffect(() => setDraft(formatInt(value)), [value]);
  const commit = () => {
    const n = parseCount(draft);
    if (n == null) {
      setBad(true);
      return;
    }
    setBad(false);
    const c = clamp(n, min, max);
    onCommit(c);
    setDraft(formatInt(c));
  };
  return (
    <input
      id={id}
      className={`${styles.input} ${bad ? styles.inputBad : ''}`}
      aria-label={label}
      aria-invalid={bad}
      inputMode="numeric"
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

function Segmented<T extends string | number | boolean>({ value, options, onChange, disabled, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean; label: string }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          className={o.v === value ? styles.segOn : ''}
          disabled={disabled}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const yesNo = [
  { v: true, label: 'Yes' },
  { v: false, label: 'No' },
];

export function SettingsBar(p: Props) {
  const { settings: s, onChange, running } = p;
  const r = s.rules;
  const setRules = (patch: Partial<Rules>) => onChange({ ...s, rules: { ...r, ...patch } });
  const set = (patch: Partial<SimSettings>) => onChange({ ...s, ...patch });
  const toggleStrategy = (id: StrategyName) => {
    const has = s.strategies.includes(id);
    set({ strategies: has ? s.strategies.filter((x) => x !== id) : STRATEGY_ORDER.filter((x) => x === id || s.strategies.includes(x)) });
  };

  const needsModel = s.strategies.includes('perfect');
  const model = p.mounted && needsModel ? findModel(r) : undefined;
  const slowChosen = s.strategies.filter((x) => STRATEGY_INFO[x].slow);
  const pen = Math.round(r.penetration * 100);

  const chips = [
    `${r.decks}D`,
    r.dealerHitsSoft17 ? 'H17' : 'S17',
    r.doubleAfterSplit ? 'DAS' : 'no DAS',
    r.resplit === 'none' ? 'no resplit' : r.resplit === 'four' ? 'split to 4' : 'unl. splits',
    r.resplitAces ? 'RSA' : null,
    r.hitSplitAces ? 'hit split A' : null,
    r.surrender === 'late' ? 'LS' : null,
    r.blackjackPayout === 1.5 ? '3:2' : '6:5',
  ].filter(Boolean) as string[];

  return (
    <section className={styles.bar} aria-label="Simulation settings">
      <div className={styles.barRow}>
        <div className={styles.barTitle}>
          <h1>Strategy race</h1>
          <span className={styles.barSub}>Hi-Lo vs flat vs exact play, head to head</span>
        </div>
        <button type="button" className={styles.summary} onClick={p.onToggle} aria-expanded={p.open} aria-controls="o4-drawer">
          <span className={styles.chipGroup}>
            {chips.map((c) => (
              <span key={c} className={styles.chip}>
                {c}
              </span>
            ))}
            <span className={`${styles.chip} ${styles.chipKey}`}>Pen {pen}%</span>
          </span>
          <span className={styles.chipGroup}>
            <span className={styles.chip}>{s.strategies.length} strateg{s.strategies.length === 1 ? 'y' : 'ies'}</span>
            <span className={styles.chip}>{formatCompact(s.rounds)} rounds each</span>
            <span className={styles.chip}>seed {s.seed}</span>
            <span className={styles.chip}>{s.workers} worker{s.workers === 1 ? '' : 's'}</span>
          </span>
          <span className={styles.summaryEdit}>{p.open ? 'Close ▴' : 'Edit settings ▾'}</span>
        </button>
        <div className={styles.barActions}>
          {running ? (
            <button type="button" className={`${styles.btn} ${styles.btnStop}`} onClick={p.onStop}>
              ■ Stop
            </button>
          ) : (
            <button type="button" className={`${styles.btn} ${styles.btnGo}`} onClick={p.onStart} disabled={!p.canStart}>
              ▶ Start race
            </button>
          )}
          {!running && p.estimateSeconds != null && p.canStart && (
            <span className={styles.estimate} title="Rough estimate before the run; replaced by measured speed once it starts">
              est. ≈ {formatDuration(p.estimateSeconds)}
            </span>
          )}
        </div>
      </div>

      {p.open && (
        <div id="o4-drawer" className={styles.drawer}>
          {running && <p className={styles.lockNote}>Settings are locked while the race runs. Stop it to change them.</p>}
          <fieldset className={styles.group} disabled={running}>
            <legend>Strategies in the race</legend>
            <div className={styles.stratList}>
              {STRATEGY_ORDER.map((id) => {
                const info = STRATEGY_INFO[id];
                const on = s.strategies.includes(id);
                return (
                  <label key={id} className={`${styles.stratCard} ${on ? styles.stratOn : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => toggleStrategy(id)} />
                    <span className={styles.swatch} style={{ background: STRATEGY_COLOR[id] }} aria-hidden />
                    <span className={styles.stratText}>
                      <span className={styles.stratName}>
                        {info.name}
                        {info.slow && <span className={styles.slowTag}>exact · ~40× slower</span>}
                      </span>
                      <span className={styles.stratDesc}>{info.description}</span>
                      <span className={styles.stratMeta}>
                        Play: {info.play} · Bet: {info.bet}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            {slowChosen.length > 0 && (
              <p className={styles.hint}>
                Exact strategies work out every decision from the cards left, so they run about 40 times slower than the counting ones. Try 10k–50k rounds first;
                the SE tells you when it is enough.
              </p>
            )}
          </fieldset>

          <fieldset className={styles.group} disabled={running}>
            <legend>Table rules</legend>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Decks</span>
              <Segmented label="Decks" value={r.decks} options={LIMITS.decks.map((d) => ({ v: d as number, label: String(d) }))} onChange={(v) => setRules({ decks: v })} />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Soft 17</span>
              <Segmented
                label="Dealer soft 17"
                value={r.dealerHitsSoft17}
                options={[
                  { v: false, label: 'Stands (S17)' },
                  { v: true, label: 'Hits (H17)' },
                ]}
                onChange={(v) => setRules({ dealerHitsSoft17: v })}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Double after split</span>
              <Segmented label="Double after split" value={r.doubleAfterSplit} options={yesNo} onChange={(v) => setRules({ doubleAfterSplit: v })} />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Resplit</span>
              <Segmented
                label="Resplit limit"
                value={r.resplit}
                options={[
                  { v: 'none', label: 'None' },
                  { v: 'four', label: 'To 4 hands' },
                  { v: 'unlimited', label: 'Unlimited' },
                ]}
                onChange={(v) => setRules({ resplit: v })}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Resplit aces</span>
              <Segmented label="Resplit aces" value={r.resplitAces} options={yesNo} onChange={(v) => setRules({ resplitAces: v })} />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Hit split aces</span>
              <Segmented label="Hit split aces" value={r.hitSplitAces} options={yesNo} onChange={(v) => setRules({ hitSplitAces: v })} />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Surrender</span>
              <Segmented
                label="Surrender"
                value={r.surrender}
                options={[
                  { v: 'none', label: 'None' },
                  { v: 'late', label: 'Late' },
                ]}
                onChange={(v) => setRules({ surrender: v })}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Blackjack pays</span>
              <Segmented
                label="Blackjack payout"
                value={r.blackjackPayout}
                options={[
                  { v: 1.5, label: '3:2' },
                  { v: 1.2, label: '6:5' },
                ]}
                onChange={(v) => setRules({ blackjackPayout: v as 1.5 | 1.2 })}
              />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <label className={styles.fieldLabel} htmlFor="o4-pen">
                Penetration <strong className={styles.penValue}>{pen}%</strong>
              </label>
              <div className={styles.penRow}>
                <input
                  id="o4-pen"
                  type="range"
                  min={LIMITS.penetration.min * 100}
                  max={LIMITS.penetration.max * 100}
                  step={1}
                  value={pen}
                  onChange={(e) => setRules({ penetration: Number(e.target.value) / 100 })}
                  className={styles.range}
                />
                {[50, 75].map((v) => (
                  <button key={v} type="button" className={`${styles.quick} ${pen === v ? styles.quickOn : ''}`} onClick={() => setRules({ penetration: v / 100 })}>
                    {v}%
                  </button>
                ))}
              </div>
              <span className={styles.fieldHelp}>Share of the shoe dealt before the cut card.</span>
            </div>
            {needsModel && p.mounted && (
              <p className={styles.modelNote}>
                {model ? (
                  <>
                    Edge model for perfect play: <strong>ready</strong> ({model.source === 'bundled' ? 'shipped with the app' : 'fitted in this browser'}).
                  </>
                ) : (
                  <>
                    No edge model for these rules yet: the race first fits one from {formatCompact(s.fitRounds)} flat-bet rounds (set under Run), then saves it in this
                    browser. Models ship for 8 decks S17 at 75% and 50%.
                  </>
                )}
              </p>
            )}
          </fieldset>

          <fieldset className={styles.group} disabled={running}>
            <legend>Run</legend>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-rounds">
                Rounds per strategy
              </label>
              <CountInput id="o4-rounds" label="Rounds per strategy" value={s.rounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} onCommit={(n) => set({ rounds: n })} />
              <div className={styles.quickRow}>
                {[20_000, 200_000, 1_000_000, 10_000_000].map((n) => (
                  <button key={n} type="button" className={`${styles.quick} ${s.rounds === n ? styles.quickOn : ''}`} onClick={() => set({ rounds: n })}>
                    {formatCompact(n)}
                  </button>
                ))}
              </div>
              <span className={styles.fieldHelp}>Accepts 500k, 2M, 1e6.</span>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-seed">
                Seed
              </label>
              <div className={styles.inline}>
                <input
                  id="o4-seed"
                  className={styles.input}
                  type="number"
                  value={s.seed}
                  onChange={(e) => set({ seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                />
                <button type="button" className={styles.quick} onClick={() => set({ seed: Math.floor(Math.random() * 1_000_000) })} title="Random seed">
                  ⟳ Random
                </button>
              </div>
              <span className={styles.fieldHelp}>Same seed and settings give the same numbers as the CLI.</span>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-bankroll">
                Bankroll (units)
              </label>
              <CountInput id="o4-bankroll" label="Bankroll in units" value={s.bankroll} min={LIMITS.bankroll.min} max={LIMITS.bankroll.max} onCommit={(n) => set({ bankroll: n })} />
              <span className={styles.fieldHelp}>For risk of ruin and session ruin.</span>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-session">
                Session length (rounds)
              </label>
              <CountInput
                id="o4-session"
                label="Session length in rounds"
                value={s.sessionLength}
                min={LIMITS.sessionLength.min}
                max={LIMITS.sessionLength.max}
                onCommit={(n) => set({ sessionLength: n })}
              />
              <span className={styles.fieldHelp}>For drawdowns and session ruin; needs rounds ≥ session length.</span>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-workers">
                Workers <strong className={styles.penValue}>{s.workers}</strong>
              </label>
              <input
                id="o4-workers"
                type="range"
                min={1}
                max={p.maxWorkers}
                value={s.workers}
                onChange={(e) => set({ workers: Number(e.target.value) })}
                className={styles.range}
              />
              <span className={styles.fieldHelp}>Parallel Web Workers; results do not depend on this.</span>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="o4-fit">
                Edge-model fit rounds
              </label>
              <CountInput id="o4-fit" label="Edge-model fit rounds" value={s.fitRounds} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} onCommit={(n) => set({ fitRounds: n })} />
              <span className={styles.fieldHelp}>Only used when perfect play needs a new model for these rules.</span>
            </div>
          </fieldset>
        </div>
      )}
    </section>
  );
}
