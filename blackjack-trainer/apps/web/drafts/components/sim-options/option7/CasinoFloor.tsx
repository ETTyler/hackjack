'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STRATEGY_ORDER,
  describeRules,
  findModel,
  planSteps,
  sessionMarkdown,
  sessionResults,
  useSimulator,
  type SimSettings,
  type StepState,
  type StoredModel,
  type StrategyName,
} from '../../../lib/sim';
import type { Rules } from '@bj/engine';
import { Shoe } from './Shoe';
import { Placard } from './Placard';
import { DealerStation } from './DealerStation';
import { Seats } from './Seats';
import { RailControls } from './RailControls';
import { LiveBoard } from './LiveBoard';
import { Scoreboard, type LedgerEntry } from './Scoreboard';
import s from './casino.module.css';

const LEDGER_KEY = 'hackjack.option7.ledger.v1';

/** Option 7: the simulator laid out as a casino table. Rules on a placard, a shoe with a cut card, strategies as seats. */
export function CasinoFloor() {
  const sim = useSimulator();
  const { state } = sim;
  const [settings, setSettings] = useState<SimSettings>({ ...DEFAULT_SETTINGS, strategies: ['flat', 'counter', 'perfect'], rounds: 1_000_000 });
  const [mounted, setMounted] = useState(false);
  const [focus, setFocus] = useState<StrategyName | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const workersTouched = useRef(false);
  const running = state.status === 'running';

  useEffect(() => {
    setMounted(true);
    try {
      setLedger(JSON.parse(localStorage.getItem(LEDGER_KEY) ?? '[]') as LedgerEntry[]);
    } catch {
      /* ignore a broken ledger */
    }
  }, []);

  // Default the worker count to this machine's suggestion until the user picks one.
  useEffect(() => {
    if (!workersTouched.current) setSettings((p) => ({ ...p, workers: sim.suggestedWorkers }));
  }, [sim.suggestedWorkers]);

  const update = useCallback((patch: Partial<SimSettings>) => {
    if ('workers' in patch) workersTouched.current = true;
    setSettings((p) => ({ ...p, ...patch }));
  }, []);
  const updateRules = useCallback((patch: Partial<Rules>) => setSettings((p) => ({ ...p, rules: { ...p.rules, ...patch } })), []);
  const toggleSeat = useCallback(
    (id: StrategyName) =>
      setSettings((p) => ({ ...p, strategies: p.strategies.includes(id) ? p.strategies.filter((x) => x !== id) : [...p.strategies, id] })),
    [],
  );

  // The plan shown before a run (it reads browser-fitted models from localStorage, so only after mount).
  const model: StoredModel | null = useMemo(() => (mounted ? (findModel(settings.rules) ?? null) : null), [mounted, settings.rules]);
  const plan: StepState[] = useMemo(() => (mounted && settings.strategies.length ? planSteps(settings) : []), [mounted, settings]);
  const hasRun = state.status !== 'idle';
  const steps = hasRun ? state.steps : plan;
  const runSettings = hasRun && state.settings ? state.settings : settings;

  // Which seat the gauges show: the user's pick if it has figures, else the seat being dealt, else the last finished.
  const stepOf = (id: StrategyName) => state.steps.find((x) => x.kind === 'strategy' && x.strategy === id);
  const withData = STRATEGY_ORDER.filter((id) => {
    const st = stepOf(id);
    return !!(st?.result || st?.progress);
  });
  const currentStep = state.current >= 0 ? state.steps[state.current] : undefined;
  const liveSeat = currentStep?.kind === 'strategy' ? currentStep.strategy : null;
  const focused: StrategyName | null =
    focus && withData.includes(focus) ? focus : (liveSeat ?? (withData.length ? withData[withData.length - 1]! : null));

  // Record finished (or stopped) runs in a ledger, to compare penetrations and rules across runs.
  const recorded = useRef<number | null>(null);
  useEffect(() => {
    if ((state.status !== 'done' && state.status !== 'stopped') || !state.settings || recorded.current === state.startedAt) return;
    recorded.current = state.startedAt;
    const results = sessionResults(state);
    if (!results.length) return;
    const entry: LedgerEntry = {
      id: state.startedAt ?? Date.now(),
      finishedAt: state.finishedAt ?? Date.now(),
      rules: describeRules(state.settings.rules),
      penetration: state.settings.rules.penetration,
      decks: state.settings.rules.decks,
      rounds: state.settings.rounds,
      seed: state.settings.seed,
      complete: state.status === 'done',
      results: results.map((r) => ({
        strategy: r.config.strategy,
        edgePct: r.stats.edgePct,
        edgeSePct: r.stats.edgeSePct,
        evPer100: r.stats.evPer100,
        avgBet: r.stats.avgBet,
        rounds: r.stats.rounds,
      })),
    };
    setLedger((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      try {
        localStorage.setItem(LEDGER_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked: keep it in memory */
      }
      return next;
    });
  }, [state]);

  const clearLedger = () => {
    setLedger([]);
    try {
      localStorage.removeItem(LEDGER_KEY);
    } catch {
      /* ignore */
    }
  };

  const deal = () => {
    setFocus(null);
    sim.start(settings);
  };
  const markdown = () => sessionMarkdown(state, `Simulation results: ${state.settings ? describeRules(state.settings.rules) : ''}`);

  return (
    <div className={s.floor}>
      <header className={s.pageHead}>
        <div>
          <h1 className={s.title}>Simulation table</h1>
          <p className={s.subtitle}>
            Set the house rules on the placard, cut the shoe, seat the strategies you want to compare and deal. Each seat plays
            its own rounds on the same rules and seed; figures update live while the dealer works.
          </p>
        </div>
      </header>

      <section className={s.tableWrap} aria-label="Simulation table">
        <div className={s.felt}>
          <div className={s.topRow}>
            <Shoe rules={settings.rules} locked={running} running={running} onChange={updateRules} />
            <Placard rules={settings.rules} locked={running} onChange={updateRules} />
            <DealerStation
              state={state}
              steps={steps}
              settings={runSettings}
              canDeal={settings.strategies.length > 0 && mounted}
              onDeal={deal}
              onStop={sim.stop}
              onReset={sim.reset}
            />
          </div>

          <Seats
            settings={settings}
            state={state}
            model={model}
            locked={running}
            focused={focused}
            onToggle={toggleSeat}
            onFocus={setFocus}
          />
        </div>
        <RailControls settings={settings} locked={running} suggestedWorkers={sim.suggestedWorkers} model={model} onChange={update} />
      </section>

      <LiveBoard state={state} focused={focused} withData={withData} onFocus={setFocus} />

      <Scoreboard state={state} ledger={ledger} onClearLedger={clearLedger} markdown={markdown} />
    </div>
  );
}
