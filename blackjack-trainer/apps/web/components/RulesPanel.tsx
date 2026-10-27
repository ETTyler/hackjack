'use client';

import { useState } from 'react';
import type { Rules } from '@bj/engine';
import { SPEEDS, type Speed, type TableState } from '../lib/useTable';

const SPEED_LABEL: Record<Speed, string> = { fast: 'Fast', normal: 'Normal', live: 'Live dealer' };

/** Table rules (applied on a new shoe) and dealing speed. */
export function RulesPanel({ state }: { state: TableState }) {
  const { table } = state;
  const [draft, setDraft] = useState<Rules | null>(null);
  if (!table) return null;
  const rules = draft ?? table.rules;
  const set = <K extends keyof Rules>(key: K, value: Rules[K]) => setDraft({ ...rules, [key]: value });
  const changed = draft !== null && JSON.stringify(draft) !== JSON.stringify(table.rules);
  const locked = table.inRound;

  return (
    <details className="panel rules-panel">
      <summary>
        <h2>Table settings</h2>
      </summary>
      <div className="field">
        <label htmlFor="speed">Deal speed</label>
        <select id="speed" value={state.speed} onChange={(e) => state.setSpeed(e.target.value as Speed)}>
          {(Object.keys(SPEEDS) as Speed[]).map((s) => (
            <option key={s} value={s}>
              {SPEED_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      <fieldset disabled={locked}>
        <legend>Rules</legend>
        <div className="field">
          <label htmlFor="decks">Decks</label>
          <select id="decks" value={rules.decks} onChange={(e) => set('decks', Number(e.target.value))}>
            {[1, 2, 4, 6, 8].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="s17">Dealer soft 17</label>
          <select id="s17" value={rules.dealerHitsSoft17 ? 'h17' : 's17'} onChange={(e) => set('dealerHitsSoft17', e.target.value === 'h17')}>
            <option value="s17">Stands (S17)</option>
            <option value="h17">Hits (H17)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="payout">Blackjack pays</label>
          <select id="payout" value={rules.blackjackPayout} onChange={(e) => set('blackjackPayout', Number(e.target.value) === 1.2 ? 1.2 : 1.5)}>
            <option value={1.5}>3 to 2</option>
            <option value={1.2}>6 to 5</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="pen">Penetration: {Math.round(rules.penetration * 100)}%</label>
          <input
            id="pen"
            type="range"
            min={50}
            max={90}
            step={5}
            value={Math.round(rules.penetration * 100)}
            onChange={(e) => set('penetration', Number(e.target.value) / 100)}
          />
        </div>
        <label className="check">
          <input type="checkbox" checked={rules.doubleAfterSplit} onChange={(e) => set('doubleAfterSplit', e.target.checked)} />
          Double after split
        </label>
        <label className="check">
          <input type="checkbox" checked={rules.surrender === 'late'} onChange={(e) => set('surrender', e.target.checked ? 'late' : 'none')} />
          Late surrender
        </label>
        <label className="check">
          <input type="checkbox" checked={rules.resplitAces} onChange={(e) => set('resplitAces', e.target.checked)} />
          Resplit aces
        </label>
      </fieldset>

      <div className="rules-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={locked || !changed}
          onClick={() => {
            state.applyRules(rules);
            setDraft(null);
          }}
        >
          Apply on a new shoe
        </button>
        <button type="button" className="btn btn-quiet" disabled={locked} onClick={state.newShoe}>
          New shoe
        </button>
      </div>
      <p className="panel-hint">
        {locked ? 'Finish the round to change rules. ' : ''}
        Shoe {table.shoeSize - table.cardsRemaining} of {table.shoeSize} cards dealt · seed {table.seed}
      </p>
    </details>
  );
}
