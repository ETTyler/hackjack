'use client';

import { useEffect } from 'react';
import type { Action } from '@bj/engine';
import { useTable } from '../lib/useTable';
import { ACTION_KEY, explain, gradeLabel } from '../lib/format';
import { Controls } from './Controls';
import { Felt } from './Felt';
import { RulesPanel } from './RulesPanel';
import { TrainerPanel } from './TrainerPanel';

const KEY_ACTION = Object.fromEntries(Object.entries(ACTION_KEY).map(([a, k]) => [k, a as Action]));

export function PracticeTable() {
  const state = useTable();
  const { table } = state;

  // Keyboard: Enter deals, Backspace takes back a chip, H S D P R play, Y / N answer insurance.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest('input, select, textarea, summary')) return;
      const key = e.key.toLowerCase();
      // Enter on a focused button already presses that button.
      if (key === 'enter') {
        if (!target.closest('button')) state.deal();
      }
      else if (key === 'backspace') {
        if (!state.table?.inRound) state.removeChip();
      }
      else if (key === 'y') state.insure(true);
      else if (key === 'n') state.insure(false);
      else if (KEY_ACTION[key]) state.act(KEY_ACTION[key]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!table) return <div className="loading">Shuffling…</div>;

  const latest = state.grades[0];
  return (
    <div className="table-layout">
      <div className="table-main">
        <Felt
          table={table}
          revealed={state.revealed}
          dealing={state.dealing}
          betting={{ chips: state.betChips, onAdd: state.addChip, onRemove: state.removeChip }}
        />
        {state.mode === 'test' && latest && !latest.correct && (
          <p className="miss-banner" role="status">
            ✗ {gradeLabel(latest, latest.best)} was right: {explain(latest.reason)}
          </p>
        )}
        <Controls state={state} />
      </div>
      <div className="table-side">
        <TrainerPanel state={state} />
        <RulesPanel state={state} />
      </div>
    </div>
  );
}
