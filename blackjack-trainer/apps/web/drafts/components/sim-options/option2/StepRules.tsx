'use client';

import type { Rules } from '@bj/engine';
import { DEFAULT_RULES } from '@bj/engine';
import type { ReactNode } from 'react';
import { LIMITS } from '../../../lib/sim';
import { Segmented, Switch } from './controls';
import { sameRules } from './helpers';
import s from './wizard.module.css';

/**
 * Typical effect of each rule on the flat-bet basic-strategy edge, in percentage points, from standard published
 * rule-variation tables for a 6–8 deck shoe. They are rules of thumb; the simulation measures the real thing.
 */
const DECK_EFFECT: Record<number, number> = { 1: 0.48, 2: 0.19, 4: 0.06, 6: 0.02, 8: 0 };
const BASE_EDGE = -0.45; // 8 decks, S17, DAS, split to 4, no RSA, no surrender, 3:2

export function ruleOfThumbEdge(r: Rules): number {
  let e = BASE_EDGE + (DECK_EFFECT[r.decks] ?? 0);
  if (r.dealerHitsSoft17) e -= 0.2;
  if (!r.doubleAfterSplit) e -= 0.14;
  if (r.resplit === 'none') e -= 0.04;
  if (r.resplit === 'unlimited') e += 0.01;
  if (r.resplitAces && r.resplit !== 'none') e += 0.08;
  if (r.hitSplitAces) e += 0.19;
  if (r.surrender === 'late') e += r.dealerHitsSoft17 ? 0.09 : 0.07;
  if (r.blackjackPayout === 1.2) e -= 1.39;
  return e;
}

const PRESETS: { id: string; name: string; note: string; rules: Rules }[] = [
  { id: 'std75', name: 'Standard shoe · 75%', note: '8 decks, S17, DAS — the reference game', rules: { ...DEFAULT_RULES, penetration: 0.75 } },
  { id: 'std50', name: 'Standard shoe · 50%', note: 'Same game, cut card at half the shoe', rules: { ...DEFAULT_RULES, penetration: 0.5 } },
  {
    id: 'six',
    name: 'Six-deck H17 + surrender',
    note: 'A common Las Vegas Strip shoe',
    rules: { ...DEFAULT_RULES, decks: 6, dealerHitsSoft17: true, surrender: 'late', penetration: 0.75 },
  },
  {
    id: 'one65',
    name: 'Single deck 6:5',
    note: 'Looks friendly, is not',
    rules: { ...DEFAULT_RULES, decks: 1, dealerHitsSoft17: true, doubleAfterSplit: false, resplit: 'none', blackjackPayout: 1.2, penetration: 0.6 },
  },
];

function Effect({ value, neutral }: { value: number | null; neutral?: string }) {
  if (value === null || Math.abs(value) < 0.005)
    return <span className={`${s.effect} ${s.effectNeutral}`}>{neutral ?? 'No change to the edge'}</span>;
  const up = value > 0;
  return (
    <span className={`${s.effect} ${up ? s.effectGood : s.effectBad}`}>
      {up ? '▲ helps you' : '▼ costs you'} ≈ {up ? '+' : '−'}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

function RuleCard({ title, control, children, effect, wide }: { title: string; control: ReactNode; children: ReactNode; effect: ReactNode; wide?: boolean }) {
  return (
    <section className={`${s.ruleCard} ${wide ? s.ruleWide : ''}`}>
      <div className={s.ruleHead}>
        <h3>{title}</h3>
        {effect}
      </div>
      <div className={s.ruleControl}>{control}</div>
      <p className={s.ruleText}>{children}</p>
    </section>
  );
}

function Shoe({ decks, penetration }: { decks: number; penetration: number }) {
  return (
    <div className={s.shoe} aria-hidden>
      <div className={s.shoeTrack}>
        {Array.from({ length: decks }, (_, i) => (
          <span key={i} className={s.shoeDeck} />
        ))}
        <span className={s.shoeDealt} style={{ width: `${penetration * 100}%` }} />
        <span className={s.shoeCut} style={{ left: `${penetration * 100}%` }}>
          <span>cut card</span>
        </span>
      </div>
      <div className={s.shoeLegend}>
        <span>dealt before the shuffle: {(decks * penetration).toFixed(decks * penetration < 10 ? 1 : 0)} decks</span>
        <span>left behind: {(decks * (1 - penetration)).toFixed(1)} decks</span>
      </div>
    </div>
  );
}

export function StepRules({ rules, onChange, modelNote }: { rules: Rules; onChange: (r: Rules) => void; modelNote: ReactNode }) {
  const set = <K extends keyof Rules>(k: K, v: Rules[K]) => onChange({ ...rules, [k]: v });
  const thumb = ruleOfThumbEdge(rules);
  const pen = Math.round(rules.penetration * 100);

  return (
    <div className={s.stepBody}>
      <header className={s.stepIntro}>
        <h1>Which table are you playing?</h1>
        <p>
          Pick the house rules. Each card says in plain words what the rule does and roughly how much it moves the edge for a flat bettor
          playing basic strategy. The simulation measures the real numbers; these are just the usual rules of thumb.
        </p>
      </header>

      <div className={s.presetRow} role="group" aria-label="Rule presets">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" className={`${s.preset} ${sameRules(p.rules, rules) ? s.presetOn : ''}`} onClick={() => onChange(p.rules)}>
            <strong>{p.name}</strong>
            <span>{p.note}</span>
          </button>
        ))}
      </div>

      <div className={s.thumb}>
        <span className={s.thumbLabel}>Rule-of-thumb flat-bet edge for this table</span>
        <span className={`${s.thumbValue} ${thumb >= 0 ? s.good : s.bad}`}>
          {thumb >= 0 ? '+' : '−'}
          {Math.abs(thumb).toFixed(2)}%
        </span>
        <span className={s.thumbNote}>{thumb < 0 ? 'house edge — a flat bettor loses this share of every bet over time' : 'player edge'}</span>
      </div>

      <div className={s.ruleGrid}>
        <RuleCard
          wide
          title="Shoe penetration"
          effect={<Effect value={null} neutral="Flat bet: no change · counting: big" />}
          control={
            <div className={s.penControl}>
              <div className={s.penTop}>
                <output className={s.penValue}>{pen}%</output>
                <div className={s.chips}>
                  {[50, 75].map((p) => (
                    <button key={p} type="button" className={`${s.chip} ${pen === p ? s.chipOn : ''}`} onClick={() => set('penetration', p / 100)}>
                      {p}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                className={s.range}
                min={LIMITS.penetration.min * 100}
                max={LIMITS.penetration.max * 100}
                step={5}
                value={pen}
                aria-label="Penetration percent"
                onChange={(e) => set('penetration', Number(e.target.value) / 100)}
              />
              <Shoe decks={rules.decks} penetration={rules.penetration} />
            </div>
          }
        >
          How far into the shoe the dealer deals before reshuffling. It barely moves a flat bettor&apos;s edge, but the deeper the cut, the
          more rounds are played with a rich, high-count shoe — that is where counting and perfect play earn their money. Comparing 50% with
          75% shows how much of that advantage survives a shallow cut.
        </RuleCard>

        <RuleCard
          title="Number of decks"
          effect={<Effect value={DECK_EFFECT[rules.decks] ?? 0} neutral="Baseline (8 decks)" />}
          control={
            <Segmented
              label="Decks"
              value={rules.decks}
              options={LIMITS.decks.map((d) => ({ value: d, label: String(d) }))}
              onChange={(v) => set('decks', v)}
            />
          }
        >
          Fewer decks favour the player: blackjacks come more often and each card removed shifts the odds more, so the count swings harder.
          Shown against an 8-deck shoe.
        </RuleCard>

        <RuleCard
          title="Dealer on soft 17"
          effect={<Effect value={rules.dealerHitsSoft17 ? -0.2 : 0} neutral="Baseline (stands)" />}
          control={
            <Segmented
              label="Dealer soft 17"
              value={rules.dealerHitsSoft17}
              options={[
                { value: false, label: 'Stands (S17)' },
                { value: true, label: 'Hits (H17)' },
              ]}
              onChange={(v) => set('dealerHitsSoft17', v)}
            />
          }
        >
          With an ace counted as 11 making 17, does the dealer draw again? Hitting lets the dealer improve weak 17s more often than it busts
          them.
        </RuleCard>

        <RuleCard
          title="Double after split"
          effect={<Effect value={rules.doubleAfterSplit ? 0 : -0.14} neutral="Baseline (allowed)" />}
          control={<Switch label="Double after split" checked={rules.doubleAfterSplit} onChange={(v) => set('doubleAfterSplit', v)} />}
        >
          Split 8s, catch a 3, double the 11. Allowing it makes splits like 2s, 3s, 6s and 4s profitable more often. Worth about 0.14%.
        </RuleCard>

        <RuleCard
          title="Resplitting pairs"
          effect={<Effect value={rules.resplit === 'none' ? -0.04 : rules.resplit === 'unlimited' ? 0.01 : 0} neutral="Baseline (to 4 hands)" />}
          control={
            <Segmented
              label="Resplit limit"
              value={rules.resplit}
              options={[
                { value: 'none', label: 'Once' },
                { value: 'four', label: 'Up to 4 hands' },
                { value: 'unlimited', label: 'Unlimited' },
              ]}
              onChange={(v) => set('resplit', v)}
            />
          }
        >
          If another pair card lands on a split hand, can you split again? A small gain; unlimited adds almost nothing over four hands.
        </RuleCard>

        <RuleCard
          title="Resplit aces"
          effect={<Effect value={rules.resplitAces && rules.resplit !== 'none' ? 0.08 : 0} neutral={rules.resplit === 'none' ? 'Needs resplitting' : 'Baseline (no)'} />}
          control={
            <Switch label="Resplit aces" checked={rules.resplitAces} disabled={rules.resplit === 'none'} onChange={(v) => set('resplitAces', v)} />
          }
        >
          A split ace that receives another ace may be split again (up to the resplit limit). Worth about 0.08%.
          {rules.resplit === 'none' && ' Has no effect while resplitting is off.'}
        </RuleCard>

        <RuleCard
          title="Hit split aces"
          effect={<Effect value={rules.hitSplitAces ? 0.19 : 0} neutral="Baseline (one card)" />}
          control={<Switch label="Hit split aces" checked={rules.hitSplitAces} onChange={(v) => set('hitSplitAces', v)} />}
        >
          Normally each split ace gets exactly one card. Letting you hit or double them is rare in casinos and worth about 0.19%.
        </RuleCard>

        <RuleCard
          title="Late surrender"
          effect={<Effect value={rules.surrender === 'late' ? (rules.dealerHitsSoft17 ? 0.09 : 0.07) : 0} neutral="Baseline (none)" />}
          control={
            <Segmented
              label="Surrender"
              value={rules.surrender}
              options={[
                { value: 'none', label: 'Not offered' },
                { value: 'late', label: 'Late surrender' },
              ]}
              onChange={(v) => set('surrender', v)}
            />
          }
        >
          Give up half your bet after the dealer checks for blackjack. Worth about 0.07% to a basic-strategy player and more to a counter,
          who uses it on the Fab 4 index plays.
        </RuleCard>

        <RuleCard
          title="Blackjack pays"
          effect={<Effect value={rules.blackjackPayout === 1.2 ? -1.39 : 0} neutral="Baseline (3:2)" />}
          control={
            <Segmented
              label="Blackjack payout"
              value={rules.blackjackPayout}
              options={[
                { value: 1.5, label: '3:2' },
                { value: 1.2, label: '6:5' },
              ]}
              onChange={(v) => set('blackjackPayout', v)}
            />
          }
        >
          What a natural pays on a 10-unit bet: 15 at 3:2, only 12 at 6:5. The single most expensive rule on the floor, about 1.4%.
        </RuleCard>
      </div>

      <div className={s.modelNote}>{modelNote}</div>
    </div>
  );
}
