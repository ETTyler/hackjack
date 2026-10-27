'use client';

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_RULES, type Action, type Rules } from '@bj/engine';
import { sumChips, toChips, type Denomination } from './chips';
import { Table, type Grade } from './table';

/** Coach shows the suggested move before you act; test hides it and grades your choice afterwards. */
export type Mode = 'coach' | 'test';

/** Milliseconds between cards, from quick practice to live-dealer pacing. */
export const SPEEDS = { fast: 160, normal: 420, live: 850 } as const;
export type Speed = keyof typeof SPEEDS;

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

export function useTable() {
  const [table, setTable] = useState<Table | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [revealed, setRevealed] = useState(0);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [mode, setMode] = useState<Mode>('coach');
  const [showCount, setShowCount] = useState(true);
  // The bet as the chips placed in the circle, so tapping the stack takes back the last one.
  const [betChips, setBetChips] = useState<Denomination[]>([10]);
  const [lastBet, setLastBet] = useState(0);
  const bet = sumChips(betChips);
  const setBet = useCallback((amount: number) => setBetChips(toChips(amount)), []);
  const addChip = (chip: Denomination) => setBetChips((c) => [...c, chip]);
  const removeChip = () => setBetChips((c) => c.slice(0, -1));
  const [grades, setGrades] = useState<Grade[]>([]);

  // Seeded on the client only, so the server render and the first client render agree.
  useEffect(() => setTable(new Table(DEFAULT_RULES, randomSeed())), []);

  const total = table?.round && table.inRound ? table.round.visibleCards.length : 0;
  const dealing = Boolean(table?.inRound) && revealed < total;

  // Reveal the round's cards one at a time; once all are shown and the round is settled, pay it.
  useEffect(() => {
    if (!table || !table.inRound) return;
    if (revealed < total) {
      const timer = setTimeout(() => setRevealed((r) => r + 1), SPEEDS[speed]);
      return () => clearTimeout(timer);
    }
    if (table.round?.phase === 'settled') {
      table.finish();
      if (mode === 'coach') setBet(table.betSuggestion().amount);
      refresh();
    }
  }, [table, revealed, total, speed, mode, refresh, version, setBet]);

  const addGrade = (grade: Grade) => setGrades((g) => [grade, ...g].slice(0, 12));

  const deal = () => {
    if (!table || table.inRound || bet <= 0) return;
    if (mode === 'test') addGrade(table.gradeBet(bet));
    setLastBet(bet);
    table.deal(bet);
    setRevealed(0);
    refresh();
  };

  const act = (action: Action) => {
    if (!table || dealing || table.round?.phase !== 'player') return;
    if (!table.round.availableActions().includes(action)) return;
    addGrade(table.act(action));
    refresh();
  };

  const insure = (take: boolean) => {
    if (!table || dealing || table.round?.phase !== 'insurance') return;
    addGrade(table.insure(take));
    refresh();
  };

  const applyRules = (rules: Rules) => {
    if (!table || table.inRound) return;
    const next = table.withRules(rules, randomSeed());
    setTable(next);
    setBet(next.betSuggestion().amount);
    setRevealed(0);
  };

  const newShoe = () => applyRules(table?.rules ?? DEFAULT_RULES);

  const checkCount = (answer: number) => {
    if (!table || table.inRound) return null;
    const result = table.checkCount(answer);
    refresh();
    return result;
  };

  const rebuy = () => {
    table?.rebuy();
    refresh();
  };

  return {
    table,
    version,
    revealed,
    dealing,
    speed,
    setSpeed,
    mode,
    setMode,
    showCount,
    setShowCount,
    bet,
    betChips,
    setBet,
    addChip,
    removeChip,
    lastBet,
    grades,
    deal,
    act,
    insure,
    applyRules,
    newShoe,
    checkCount,
    rebuy,
  };
}

export type TableState = ReturnType<typeof useTable>;
