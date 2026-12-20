'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  describeRules,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  sessionMarkdown,
  useSimulator,
  type SimSettings,
  type Stats,
  type StepState,
} from '../../lib/sim';
import { ConvergenceChart, type Series } from './ConvergenceChart';
import { Settings } from './Settings';
import styles from './simulator.module.css';

const STORAGE_KEY = 'hackjack.simulator.settings.v1';

export function SimulatorPage() {
  const sim = useSimulator();
  const { state } = sim;
  const [settings, setSettings] = useState<SimSettings>(DEFAULT_SETTINGS);
  const [copied, setCopied] = useState(false);

  // Restore last settings after mount (never during render, so server and client HTML match).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SimSettings>;
        setSettings((s) => ({ ...s, ...parsed, rules: { ...s.rules, ...parsed.rules } }));
      } else {
        setSettings((s) => ({ ...s, workers: sim.suggestedWorkers }));
      }
    } catch {
      /* ignore bad saved settings */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const updateSettings = (next: SimSettings) => {
    setSettings(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const running = state.status === 'running';
  const strategySteps = state.steps.filter((s) => s.kind === 'strategy');
  const current = state.current >= 0 ? state.steps[state.current] : undefined;
  const maxWorkers = Math.max(sim.suggestedWorkers + 1, settings.workers);

  const series: Series[] = useMemo(
    () => strategySteps.map((s) => ({ strategy: s.strategy, points: s.result?.history ?? s.progress?.history ?? [] })),
    [strategySteps],
  );

  // Overall progress, weighting each step by its expected cost.
  const overall = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const s of state.steps) {
      const w = s.rounds * (STRATEGY_INFO[s.strategy].slow && s.kind === 'strategy' ? 40 : 1);
      total += w;
      done += w * (s.status === 'done' ? 1 : (s.progress?.fraction ?? 0));
    }
    return total ? done / total : 0;
  }, [state.steps]);

  const elapsed = state.startedAt ? ((state.finishedAt ?? Date.now()) - state.startedAt) / 1000 : 0;
  const canRun = settings.strategies.length > 0 && !running;

  const copyReport = async () => {
    const md = sessionMarkdown(state, `Simulation: ${describeRules(state.settings?.rules ?? settings.rules)}`);
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.side}>
        <Settings settings={settings} onChange={updateSettings} disabled={running} maxWorkers={maxWorkers} />
      </aside>

      <div className={styles.main}>
        <div className={`${styles.panel} ${styles.controls}`}>
          <div>
            <h1 className={styles.title}>Simulator</h1>
            <p className={styles.sub}>{describeRules(settings.rules)}</p>
          </div>
          <div className={styles.buttons}>
            {running ? (
              <button type="button" className={styles.stop} onClick={sim.stop}>
                Stop
              </button>
            ) : (
              <button type="button" className={styles.run} onClick={() => sim.start(settings)} disabled={!canRun}>
                {state.status === 'idle' ? 'Run simulation' : 'Run again'}
              </button>
            )}
            {!running && strategySteps.some((s) => s.result) && (
              <button type="button" className={styles.ghost} onClick={copyReport}>
                {copied ? 'Copied' : 'Copy Markdown report'}
              </button>
            )}
          </div>
        </div>

        {settings.strategies.length === 0 && <p className={styles.warn}>Choose at least one strategy.</p>}
        {state.error && <p className={styles.warn}>Error: {state.error}</p>}

        {state.status !== 'idle' && (
          <div className={styles.panel}>
            <div className={styles.statusLine}>
              <span className={`${styles.badge} ${styles[`badge_${state.status}`] ?? ''}`}>{STATUS_TEXT[state.status]}</span>
              <span>
                {current ? (
                  <>
                    Running <strong>{current.label}</strong>
                    {current.progress && (
                      <>
                        {' '}
                        · {formatCompact(current.progress.roundsDone)} of {formatCompact(current.progress.roundsTotal)} rounds · {formatCompact(current.progress.roundsPerSecond)}/s
                        {current.progress.etaSeconds !== null && <> · {formatDuration(current.progress.etaSeconds)} left on this step</>}
                      </>
                    )}
                  </>
                ) : (
                  <>Finished in {formatDuration(elapsed)}</>
                )}
              </span>
              <span className={styles.faint}>{Math.round(overall * 100)}% overall</span>
            </div>
            <div className={styles.bar}>
              <div className={styles.barFill} style={{ width: `${overall * 100}%` }} />
            </div>
            <ol className={styles.pipeline}>
              {state.steps.map((s) => (
                <StepChip key={s.id} step={s} />
              ))}
            </ol>
          </div>
        )}

        {current?.kind === 'strategy' && current.progress && <LiveTiles step={current} stats={current.progress.stats} />}
        {current?.kind === 'calibrate' && (
          <div className={styles.panel}>
            <p className={styles.note}>
              Fitting the exact-composition edge model that perfect play uses to size bets for these rules. It is saved in this browser, so the next run with the same
              rules skips this step.
            </p>
          </div>
        )}

        {strategySteps.length > 0 && (
          <div className={styles.panel}>
            <h2>Edge as rounds are played</h2>
            <ConvergenceChart series={series} roundsTotal={state.settings?.rounds ?? settings.rounds} />
          </div>
        )}

        {strategySteps.length > 0 && (
          <div className={styles.panel}>
            <h2>Results</h2>
            <ResultsTable steps={strategySteps} />
            <p className={styles.note}>
              Edge is the player&apos;s expected return per unit bet (negative = house edge), ± 1 standard error. Amounts are in betting units. Rows marked live are still
              running.
            </p>
          </div>
        )}

        {state.status === 'idle' && (
          <div className={`${styles.panel} ${styles.intro}`}>
            <h2>How it works</h2>
            <p>
              Pick strategies and table rules on the left, then run. Each strategy plays the chosen number of rounds on the same seed, one after another, using this
              computer&apos;s cores. The numbers match <code>npm run perfect</code> exactly for the same settings.
            </p>
            <p>
              Counting strategies play several hundred thousand rounds a second per worker. Exact strategies work out every decision from the cards left and are
              about 40 times slower, so start them at 100k–500k rounds.
            </p>
            <p>
              // I want the rules for the selected strategies to be displayed here
              
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<string, string> = { idle: 'Ready', running: 'Running', done: 'Done', stopped: 'Stopped', error: 'Error' };

function StepChip({ step }: { step: StepState }) {
  const pct = step.status === 'done' ? 100 : Math.round((step.progress?.fraction ?? 0) * 100);
  return (
    <li className={`${styles.step} ${styles[`step_${step.status}`] ?? ''}`}>
      <span className={styles.swatch} style={{ background: step.kind === 'calibrate' ? 'var(--gold)' : STRATEGY_COLOR[step.strategy] }} />
      <span>{step.label}</span>
      <span className={styles.faint}>{step.status === 'queued' ? 'queued' : step.status === 'stopped' ? 'stopped' : `${pct}%`}</span>
      <span className={styles.stepBar}>
        <span style={{ width: `${pct}%` }} />
      </span>
    </li>
  );
}

function LiveTiles({ step, stats }: { step: StepState; stats: Stats }) {
  const tiles: [string, string, string?][] = [
    ['Edge', `${formatSigned(stats.edgePct)}%`, `± ${stats.edgeSePct.toFixed(3)} (1 SE)`],
    ['EV / 100 hands', formatSigned(stats.evPer100, 2), 'units'],
    ['SD / 100 hands', stats.sdPer100.toFixed(1), 'units'],
    ['N0', stats.n0 === null ? '—' : formatCompact(stats.n0), stats.n0 === null ? 'no positive EV' : 'hands to overcome 1 SD'],
    ['Risk of ruin', `${stats.riskOfRuinPct.toFixed(1)}%`, `${formatInt(stats.bankroll)}-unit bankroll`],
    ['Average bet', stats.avgBet.toFixed(2), 'units'],
  ];
  return (
    <div className={styles.panel}>
      <h2>
        Live: <span style={{ color: 'var(--text)' }}>{step.label}</span>
        <span className={styles.faint}> · {formatInt(stats.rounds)} rounds so far</span>
      </h2>
      <div className={styles.tiles}>
        {tiles.map(([label, value, sub]) => (
          <div key={label} className={styles.tile}>
            <span className={styles.tileLabel}>{label}</span>
            <span className={styles.tileValue}>{value}</span>
            {sub && <span className={styles.tileSub}>{sub}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultsTable({ steps }: { steps: StepState[] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Strategy</th>
            <th>Edge ± SE</th>
            <th>EV/100</th>
            <th>SD/100</th>
            <th>N0</th>
            <th>Avg bet</th>
            <th>Risk of ruin</th>
            <th>Session ruin</th>
            <th>Drawdown med / P95</th>
            <th>Rounds</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => {
            const st = s.result?.stats ?? s.progress?.stats;
            return (
              <tr key={s.id} className={s.result ? '' : styles.liveRow}>
                <td>
                  <span className={styles.swatch} style={{ background: STRATEGY_COLOR[s.strategy] }} />
                  {s.label}
                  {!s.result && s.status !== 'queued' && <span className={styles.liveTag}>{s.status === 'running' ? 'live' : s.status}</span>}
                </td>
                {st ? (
                  <>
                    <td className={styles.num}>
                      <span className={st.edgePct >= 0 ? styles.good : styles.bad}>{formatSigned(st.edgePct)}%</span>
                      <span className={styles.faint}> ± {st.edgeSePct.toFixed(3)}</span>
                    </td>
                    <td className={styles.num}>{formatSigned(st.evPer100, 2)}</td>
                    <td className={styles.num}>{st.sdPer100.toFixed(1)}</td>
                    <td className={styles.num}>{st.n0 === null ? '—' : formatCompact(st.n0)}</td>
                    <td className={styles.num}>{st.avgBet.toFixed(2)}</td>
                    <td className={styles.num}>{st.riskOfRuinPct.toFixed(1)}%</td>
                    <td className={styles.num}>{st.sessionRuinPct.toFixed(1)}%</td>
                    <td className={styles.num}>
                      {formatCompact(st.drawdownMedian)} / {formatCompact(st.drawdownP95)}
                    </td>
                    <td className={styles.num}>{formatCompact(st.rounds)}</td>
                  </>
                ) : (
                  <td colSpan={9} className={styles.faint}>
                    queued
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
