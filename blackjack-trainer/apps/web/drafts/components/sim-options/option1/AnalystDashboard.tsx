'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  describeRules,
  findModel,
  sessionMarkdown,
  useSimulator,
  type SimSettings,
  type StoredModel,
  type StrategyName,
} from '../../../lib/sim';
import { ConvergenceChart, type ChartSeries } from './ConvergenceChart';
import { KpiTiles } from './KpiTiles';
import { ResultsTable } from './ResultsTable';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import css from './option1.module.css';

const STORAGE_KEY = 'hackjack.simOption1.settings.v1';

function loadSettings(): SimSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<SimSettings>;
    return { ...DEFAULT_SETTINGS, ...s, rules: { ...DEFAULT_SETTINGS.rules, ...(s.rules ?? {}) } };
  } catch {
    return null;
  }
}

/** Analyst dashboard: settings sidebar, status bar, live KPI tiles, convergence chart and a sortable results table. */
export function AnalystDashboard() {
  const sim = useSimulator();
  const { state } = sim;
  const [settings, setSettings] = useState<SimSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [maxWorkers, setMaxWorkers] = useState(4);
  const [focus, setFocus] = useState<StrategyName | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [model, setModel] = useState<StoredModel | undefined | null>(null);

  const running = state.status === 'running';

  // Restore saved settings, and size the worker list for this machine.
  useEffect(() => {
    const cores = navigator.hardwareConcurrency || 4;
    setMaxWorkers(Math.max(1, cores));
    const saved = loadSettings();
    setSettings(saved ? { ...saved, workers: Math.min(saved.workers, Math.max(1, cores)) } : { ...DEFAULT_SETTINGS, workers: Math.max(1, cores - 1) });
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings, loaded]);

  // Edge model status for the chosen rules (localStorage, so only after mount); refreshed when a fit finishes.
  useEffect(() => {
    if (loaded) setModel(findModel(settings.rules));
  }, [settings.rules, loaded, state.model]);

  // Tick the clock while running, for elapsed time.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);

  const strategySteps = useMemo(() => state.steps.filter((s) => s.kind === 'strategy' && (s.result || s.progress)), [state.steps]);
  const current = state.steps[state.current];
  const runningId = running && current?.kind === 'strategy' ? current.strategy : null;

  // Follow the running strategy unless the user picked one.
  const focusId = focus && strategySteps.some((s) => s.strategy === focus) ? focus : (runningId ?? strategySteps[strategySteps.length - 1]?.strategy ?? null);

  const series: ChartSeries[] = useMemo(
    () =>
      state.steps
        .filter((s) => s.kind === 'strategy')
        .map((s) => ({ id: s.strategy, points: s.result?.history ?? s.progress?.history ?? [], live: s.status === 'running' })),
    [state.steps],
  );

  const runRules = state.settings?.rules ?? settings.rules;
  const markdown = useMemo(() => sessionMarkdown(state, 'Simulation results'), [state]);

  const start = () => {
    setFocus(null);
    setCopied(false);
    setNow(Date.now());
    sim.start(settings);
  };
  const copy = async () => {
    if (!markdown) return;
    try {
      await navigator.clipboard.writeText(markdown);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = markdown;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={css.root}>
      <header className={css.pageHead}>
        <div>
          <h1 className={css.title}>Strategy simulator</h1>
          <p className={css.subtitle}>
            Monte Carlo runs in this browser on Web Workers; same numbers as the command line for the same rules, rounds and seed.
          </p>
        </div>
        <div className={css.rulesBadge} title="Rules of the current or last run">
          {describeRules(runRules)}
        </div>
      </header>
      <Sidebar
        settings={settings}
        onChange={setSettings}
        running={running}
        maxWorkers={maxWorkers}
        model={model}
        onRun={start}
        onStop={sim.stop}
        onReset={() => {
          sim.reset();
          setFocus(null);
        }}
        canReset={state.status !== 'idle'}
      />
      <div className={css.main}>
        <StatusBar state={state} now={now} />
        <KpiTiles steps={strategySteps} focus={focusId} onFocus={setFocus} runningId={runningId} />
        <ConvergenceChart series={series} xMax={state.settings?.rounds ?? settings.rounds} />
        <ResultsTable steps={strategySteps} onCopy={copy} copied={copied} canCopy={!!markdown && !running} rulesText={state.settings ? `${describeRules(runRules)} · seed ${state.settings.seed} · ${state.settings.workers} worker${state.settings.workers === 1 ? '' : 's'}` : 'Sorted by any column; live rows update while running.'} />
      </div>
    </div>
  );
}
