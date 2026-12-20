'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  LIMITS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  describeRules,
  findModel,
  formatCompact,
  formatDuration,
  formatInt,
  formatSigned,
  planSteps,
  sessionMarkdown,
  sessionResults,
  useSimulator,
  type SessionState,
  type SimSettings,
  type Stats,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';
import { ConvergenceChart, type ChartSeries } from './ConvergenceChart';
import { bar, diffEvents, reportTables, roughEstimate, sessionEta, type LogEntry, type LogKind } from './console';
import { CountInput, Row, Toggle } from './fields';
import { FLAG_HELP, MAX_WORKERS, npmCommands, parseFlags, shortCount, toFlags } from './flags';
import { Sparkline } from './Sparkline';
import styles from './mission.module.css';

const INITIAL: SimSettings = {
  ...DEFAULT_SETTINGS,
  strategies: ['flat', 'counter', 'perfect'],
  rounds: 200_000,
  rules: { ...DEFAULT_SETTINGS.rules, penetration: 0.5 },
};

const PRESETS: { name: string; note: string; flags: (s: SimSettings) => SimSettings }[] = [
  {
    name: 'pen-50 study',
    note: 'Hi-Lo vs perfect play at 50% penetration',
    flags: (s) => ({ ...s, strategies: ['flat', 'counter', 'perfect'], rules: { ...s.rules, decks: 8, dealerHitsSoft17: false, penetration: 0.5 } }),
  },
  {
    name: 'pen-75 study',
    note: 'the same at 75% penetration, for comparison',
    flags: (s) => ({ ...s, strategies: ['flat', 'counter', 'perfect'], rules: { ...s.rules, decks: 8, dealerHitsSoft17: false, penetration: 0.75 } }),
  },
  {
    name: 'cli perfect set',
    note: 'the five strategies npm run perfect runs',
    flags: (s) => ({ ...s, strategies: ['flat', 'counter', 'exact-flat', 'exact-play', 'perfect'] }),
  },
  {
    name: 'counting only',
    note: 'flat, ramp and counter: fast',
    flags: (s) => ({ ...s, strategies: ['flat', 'ramp', 'counter'], rounds: Math.max(s.rounds, 1_000_000) }),
  },
];

const KIND_TAG: Record<LogKind, string> = { info: 'INFO', cmd: ' CMD', step: 'STEP', prog: 'PROG', done: 'DONE', model: 'MODL', warn: 'WARN', err: ' ERR' };

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour12: false });
const stepStats = (s: StepState): Stats | undefined => s.result?.stats ?? s.progress?.stats;
const signClass = (v: number) => (v > 0 ? styles.pos : v < 0 ? styles.neg : '');

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function MissionControl() {
  const sim = useSimulator();
  const { state } = sim;
  const running = state.status === 'running';

  const [settings, setSettings] = useState<SimSettings>(INITIAL);
  const [cmd, setCmd] = useState(() => toFlags(INITIAL));
  const [cmdError, setCmdError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [pinned, setPinned] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const histPos = useRef(-1);
  const logId = useRef(0);
  const workersTouched = useRef(false);

  const pushLog = useCallback((items: { kind: LogKind; text: string }[]) => {
    if (!items.length) return;
    const at = Date.now();
    setLog((l) => [...l, ...items.map((i) => ({ ...i, at, id: ++logId.current }))].slice(-600));
  }, []);

  // ── settings ⇄ command line ────────────────────────────────────────────
  const update = useCallback((next: SimSettings) => {
    setSettings(next);
    setCmd(toFlags(next));
    setCmdError(null);
  }, []);
  const setRules = (patch: Partial<SimSettings['rules']>) => update({ ...settings, rules: { ...settings.rules, ...patch } });

  const onCmd = (text: string) => {
    setCmd(text);
    if (/^\s*(--help|-h|help)\s*$/.test(text)) {
      setCmdError(null);
      return;
    }
    const r = parseFlags(text);
    if (r.ok) {
      setSettings(r.settings);
      setCmdError(null);
    } else setCmdError(r.error);
  };

  useEffect(() => {
    setMounted(true);
    pushLog([
      { kind: 'info', text: 'hackjack sim console ready · Web Workers, same numbers as the CLI for the same flags and seed' },
      { kind: 'info', text: 'Enter in the command line or Ctrl+Enter anywhere runs · Esc stops · Alt+↑/↓ recalls earlier commands · --help lists flags' },
    ]);
  }, [pushLog]);

  useEffect(() => {
    if (workersTouched.current) return;
    const workers = sim.suggestedWorkers;
    setSettings((s) => ({ ...s, workers }));
    setCmd((c) => {
      const r = parseFlags(c);
      return r.ok ? toFlags({ ...r.settings, workers }) : c;
    });
  }, [sim.suggestedWorkers]);

  // ── event log from state changes ─────────────────────────────────────────
  const prevState = useRef<SessionState>(state);
  const deciles = useRef(new Map<string, number>());
  useEffect(() => {
    const prev = prevState.current;
    prevState.current = state;
    pushLog(diffEvents(prev, state, deciles.current));
  }, [state, pushLog]);

  // Elapsed clock while running.
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);

  // ── run / stop ─────────────────────────────────────────────────────────
  const run = useCallback(() => {
    if (running) return;
    if (/^\s*(--help|-h|help)\s*$/.test(cmd)) {
      setShowHelp((v) => !v);
      return;
    }
    if (cmdError) {
      pushLog([{ kind: 'err', text: `cannot run: ${cmdError}` }]);
      return;
    }
    if (!settings.strategies.length) {
      pushLog([{ kind: 'err', text: 'cannot run: choose at least one --strategy' }]);
      return;
    }
    const flags = toFlags(settings);
    const model = findModel(settings.rules);
    const lines: { kind: LogKind; text: string }[] = [
      { kind: 'cmd', text: `$ sim ${flags}` },
      { kind: 'info', text: `rules: ${describeRules(settings.rules)}` },
    ];
    if (settings.strategies.includes('perfect')) {
      lines.push(
        model
          ? { kind: 'model', text: `edge model: ${model.source === 'bundled' ? 'bundled with the app (CLI fit)' : 'fitted earlier in this browser'}, ${formatCompact(model.model.rounds)} rounds` }
          : { kind: 'warn', text: `no edge model for these rules: perfect play will fit one first on ${formatCompact(settings.fitRounds)} rounds (--fit-rounds)` },
      );
    }
    pushLog(lines);
    setCmd(flags);
    setCmdHistory((h) => (h.at(-1) === flags ? h : [...h, flags].slice(-30)));
    histPos.current = -1;
    setPinned(null);
    sim.start(settings);
  }, [running, cmd, cmdError, settings, pushLog, sim]);

  const stop = useCallback(() => {
    if (!running) return;
    pushLog([{ kind: 'warn', text: 'stop requested (Esc): terminating workers' }]);
    sim.stop();
  }, [running, pushLog, sim]);

  const keys = useRef({ run, stop });
  keys.current = { run, stop };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        keys.current.run();
      } else if (e.key === 'Escape') {
        keys.current.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onCmdKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      run();
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && cmdHistory.length) {
      e.preventDefault();
      let p = histPos.current < 0 ? cmdHistory.length : histPos.current;
      p = e.key === 'ArrowUp' ? Math.max(0, p - 1) : Math.min(cmdHistory.length - 1, p + 1);
      histPos.current = p;
      onCmd(cmdHistory[p]!);
    }
  };

  // ── derived view state ───────────────────────────────────────────────────
  const plan = useMemo(() => (mounted ? planSteps(settings) : []), [mounted, settings]);
  const steps = state.status === 'idle' ? plan : state.steps;
  const runSettings = state.settings ?? settings;
  const results = sessionResults(state);
  const focus =
    steps.find((s) => s.id === pinned && (s.progress || s.result)) ??
    (state.current >= 0 ? steps[state.current] : undefined) ??
    [...steps].reverse().find((s) => s.result || s.progress);
  const eta = sessionEta(state);
  const elapsed = state.startedAt ? ((running ? now || Date.now() : (state.finishedAt ?? Date.now())) - state.startedAt) / 1000 : 0;
  const currentStep = state.current >= 0 ? state.steps[state.current] : undefined;
  const modelHere = mounted ? findModel(settings.rules) : undefined;

  const series: ChartSeries[] = steps
    .filter((s) => s.kind === 'strategy')
    .map((s) => ({
      id: s.strategy,
      label: STRATEGY_INFO[s.strategy].name,
      color: STRATEGY_COLOR[s.strategy],
      points: s.result?.history ?? s.progress?.history ?? [],
    }));

  const toggleStrategy = (id: StrategyName, on: boolean) => {
    const set = new Set(settings.strategies);
    if (on) set.add(id);
    else set.delete(id);
    update({ ...settings, strategies: STRATEGY_ORDER.filter((x) => set.has(x)) });
  };

  const title = runSettings.strategies.includes('perfect') ? 'Hi-Lo against perfect information' : 'Simulation results';
  const copyMarkdown = async () => {
    const md = sessionMarkdown(state, title);
    if (!md) return;
    const ok = await copyText(`${md}\n`);
    pushLog([{ kind: ok ? 'info' : 'err', text: ok ? `copied Markdown report (${md.split('\n').length} lines) to the clipboard` : 'clipboard unavailable: select the table and copy it by hand' }]);
  };
  const copyNpm = async () => {
    const c = npmCommands(runSettings);
    const ok = await copyText(c);
    pushLog([{ kind: ok ? 'info' : 'err', text: ok ? `copied npm command: ${c.split('\n').at(-1)}` : 'clipboard unavailable' }]);
  };

  const statusLabel = { idle: 'IDLE', running: 'RUNNING', done: 'DONE', stopped: 'STOPPED', error: 'ERROR' }[state.status];
  const estimate = plan.length ? roughEstimate(settings, plan) : 0;
  const slowChosen = settings.strategies.some((s) => STRATEGY_INFO[s].slow);

  return (
    <div className={styles.root}>
      <header className={styles.titlebar}>
        <div className={styles.titleLeft}>
          <span className={styles.prompt}>hackjack@sim</span>
          <span className={styles.faint}>:~/mission-control$</span>
          <span className={styles.titleName}>Simulator · Option 3</span>
        </div>
        <div className={styles.titleRight}>
          <span className={`${styles.statusPill} ${styles[`st_${state.status}`]}`} role="status" aria-live="polite">
            <span className={styles.statusDot} aria-hidden="true" />
            {statusLabel}
          </span>
          <span className={styles.keys}>
            <kbd>⏎</kbd> run <kbd>Ctrl ⏎</kbd> run <kbd>Esc</kbd> stop
          </span>
        </div>
      </header>

      <div className={styles.grid}>
        {/* ── CONFIG ───────────────────────────────────────────── */}
        <section className={styles.config} aria-label="Configuration">
          <div className={styles.panel}>
            <h2 className={styles.ph}>command</h2>
            <div className={`${styles.cmdBox} ${cmdError ? styles.cmdBad : ''}`}>
              <span className={styles.cmdPrompt} aria-hidden="true">
                $ sim
              </span>
              <textarea
                className={styles.cmd}
                value={cmd}
                onChange={(e) => onCmd(e.target.value)}
                onKeyDown={onCmdKey}
                onBlur={() => !cmdError && !/help/.test(cmd) && setCmd(toFlags(settings))}
                readOnly={running}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                rows={5}
                aria-label="Simulation flags"
                aria-invalid={!!cmdError}
                aria-describedby="o3-cmd-status"
              />
            </div>
            <div id="o3-cmd-status" className={styles.cmdStatus}>
              {cmdError ? (
                <span className={styles.neg}>✗ {cmdError}</span>
              ) : (
                <span className={styles.muted}>
                  <span className={styles.pos}>✓</span> parsed · edits here and in the form below stay in sync
                </span>
              )}
              <button type="button" className={styles.linkBtn} onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp}>
                {showHelp ? 'hide --help' : '--help'}
              </button>
            </div>
            {showHelp && (
              <dl className={styles.help}>
                {FLAG_HELP.map((f) => (
                  <div key={f.flag}>
                    <dt>
                      {f.flag}
                      {f.arg && <span className={styles.faint}> {f.arg}</span>}
                    </dt>
                    <dd>{f.help}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className={styles.presets} aria-label="Presets">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" className={styles.chip} title={p.note} disabled={running} onClick={() => update(p.flags(settings))}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <fieldset className={styles.fieldset} disabled={running}>
            <div className={styles.panel}>
              <h2 className={styles.ph}>--strategy</h2>
              <ul className={styles.strategies}>
                {STRATEGY_ORDER.map((id) => {
                  const info = STRATEGY_INFO[id];
                  const on = settings.strategies.includes(id);
                  return (
                    <li key={id}>
                      <label className={`${styles.strat} ${on ? styles.stratOn : ''}`}>
                        <input type="checkbox" checked={on} onChange={(e) => toggleStrategy(id, e.target.checked)} />
                        <span className={styles.stratBox} aria-hidden="true">
                          {on ? '[x]' : '[ ]'}
                        </span>
                        <span className={styles.stratKey} style={{ background: STRATEGY_COLOR[id] }} aria-hidden="true" />
                        <span className={styles.stratMain}>
                          <span className={styles.stratName}>
                            {info.name} <code className={styles.faint}>{id}</code>
                            {info.slow && <span className={styles.badgeSlow}>exact · ~40× slower</span>}
                            {info.needsEdgeModel && mounted && (
                              <span className={modelHere ? styles.badgeOk : styles.badgeWarn}>
                                {modelHere ? `model: ${modelHere.source}` : 'model: will fit first'}
                              </span>
                            )}
                          </span>
                          <span className={styles.stratDesc}>{info.description}</span>
                          <span className={styles.stratMeta}>
                            play: {info.play} · bet: {info.bet}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {slowChosen && (
                <p className={styles.note}>
                  Exact strategies work out every decision from the cards left, so they run about 40 times slower than counting
                  ones. Try ≤ 20k–200k rounds first.
                </p>
              )}
            </div>

            <div className={styles.panel}>
              <h2 className={styles.ph}>rules</h2>
              <Row flag="--decks" htmlFor="o3-decks">
                <select id="o3-decks" className={styles.input} value={settings.rules.decks} onChange={(e) => setRules({ decks: Number(e.target.value) })}>
                  {LIMITS.decks.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Row>
              <Row
                flag="--penetration"
                htmlFor="o3-pen"
                note={
                  <>
                    {Math.round(settings.rules.penetration * 100)}% of the shoe dealt before the cut card
                    {settings.strategies.includes('perfect') && mounted && (
                      <> · edge model {modelHere ? `ready (${modelHere.source})` : 'missing: will be fitted'}</>
                    )}
                  </>
                }
              >
                <div className={styles.penRow}>
                  <input
                    id="o3-pen"
                    type="range"
                    min={LIMITS.penetration.min}
                    max={LIMITS.penetration.max}
                    step={0.05}
                    value={settings.rules.penetration}
                    onChange={(e) => setRules({ penetration: Math.round(Number(e.target.value) * 100) / 100 })}
                    className={styles.range}
                  />
                  <output className={styles.penVal}>{settings.rules.penetration.toFixed(2)}</output>
                  {[0.5, 0.75].map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`${styles.chip} ${settings.rules.penetration === p ? styles.chipOn : ''}`}
                      aria-pressed={settings.rules.penetration === p}
                      onClick={() => setRules({ penetration: p })}
                    >
                      {p.toFixed(2)}
                    </button>
                  ))}
                </div>
              </Row>
              <Row flag="--h17" htmlFor="o3-h17">
                <Toggle id="o3-h17" checked={settings.rules.dealerHitsSoft17} onChange={(v) => setRules({ dealerHitsSoft17: v })} on="dealer hits soft 17 (H17)" off="dealer stands on soft 17 (S17)" />
              </Row>
              <Row flag="--das" htmlFor="o3-das">
                <Toggle id="o3-das" checked={settings.rules.doubleAfterSplit} onChange={(v) => setRules({ doubleAfterSplit: v })} on="double after split" off="no double after split" />
              </Row>
              <Row flag="--resplit" htmlFor="o3-resplit">
                <select
                  id="o3-resplit"
                  className={styles.input}
                  value={settings.rules.resplit}
                  onChange={(e) => setRules({ resplit: e.target.value as SimSettings['rules']['resplit'] })}
                >
                  <option value="none">none (one split)</option>
                  <option value="four">four (up to 4 hands)</option>
                  <option value="unlimited">unlimited</option>
                </select>
              </Row>
              <Row flag="--rsa" htmlFor="o3-rsa">
                <Toggle id="o3-rsa" checked={settings.rules.resplitAces} onChange={(v) => setRules({ resplitAces: v })} on="resplit aces" off="no resplitting aces" />
              </Row>
              <Row flag="--hsa" htmlFor="o3-hsa">
                <Toggle id="o3-hsa" checked={settings.rules.hitSplitAces} onChange={(v) => setRules({ hitSplitAces: v })} on="hit split aces" off="one card on split aces" />
              </Row>
              <Row flag="--surrender" htmlFor="o3-sur">
                <Toggle id="o3-sur" checked={settings.rules.surrender === 'late'} onChange={(v) => setRules({ surrender: v ? 'late' : 'none' })} on="late surrender" off="no surrender" />
              </Row>
              <Row flag="--payout" htmlFor="o3-pay">
                <select
                  id="o3-pay"
                  className={styles.input}
                  value={settings.rules.blackjackPayout}
                  onChange={(e) => setRules({ blackjackPayout: Number(e.target.value) === 1.2 ? 1.2 : 1.5 })}
                >
                  <option value={1.5}>3:2</option>
                  <option value={1.2}>6:5</option>
                </select>
              </Row>
            </div>

            <div className={styles.panel}>
              <h2 className={styles.ph}>run</h2>
              <Row flag="--rounds" htmlFor="o3-rounds" note="per strategy">
                <div className={styles.inline}>
                  <CountInput id="o3-rounds" label="Rounds per strategy" value={settings.rounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} onChange={(rounds) => update({ ...settings, rounds })} />
                  {[20_000, 200_000, 1_000_000, 10_000_000].map((r) => (
                    <button key={r} type="button" className={`${styles.chip} ${settings.rounds === r ? styles.chipOn : ''}`} aria-pressed={settings.rounds === r} onClick={() => update({ ...settings, rounds: r })}>
                      {shortCount(r)}
                    </button>
                  ))}
                </div>
              </Row>
              <Row flag="--seed" htmlFor="o3-seed" note="same seed, same numbers">
                <input
                  id="o3-seed"
                  className={styles.input}
                  type="number"
                  min={0}
                  step={1}
                  value={settings.seed}
                  onChange={(e) => {
                    const v = Math.floor(Number(e.target.value));
                    if (Number.isFinite(v) && v >= 0) update({ ...settings, seed: v });
                  }}
                />
              </Row>
              <Row flag="--bankroll" htmlFor="o3-bank" note="units, for risk of ruin">
                <CountInput id="o3-bank" label="Bankroll in units" value={settings.bankroll} min={LIMITS.bankroll.min} max={LIMITS.bankroll.max} onChange={(bankroll) => update({ ...settings, bankroll })} />
              </Row>
              <Row flag="--session" htmlFor="o3-sess" note="rounds per session, for drawdown">
                <CountInput id="o3-sess" label="Session length in rounds" value={settings.sessionLength} min={LIMITS.sessionLength.min} max={LIMITS.sessionLength.max} onChange={(sessionLength) => update({ ...settings, sessionLength })} />
              </Row>
              <Row flag="--workers" htmlFor="o3-workers" note={`suggested ${sim.suggestedWorkers} (cores − 1)`}>
                <input
                  id="o3-workers"
                  className={styles.input}
                  type="number"
                  min={1}
                  max={MAX_WORKERS}
                  value={settings.workers}
                  onChange={(e) => {
                    const v = Math.floor(Number(e.target.value));
                    if (v >= 1 && v <= MAX_WORKERS) {
                      workersTouched.current = true;
                      update({ ...settings, workers: v });
                    }
                  }}
                />
              </Row>
              <Row flag="--fit-rounds" htmlFor="o3-fit" note="only used when perfect play has no edge model">
                <CountInput id="o3-fit" label="Edge-model fit rounds" value={settings.fitRounds} min={LIMITS.fitRounds.min} max={LIMITS.fitRounds.max} onChange={(fitRounds) => update({ ...settings, fitRounds })} />
              </Row>
            </div>
          </fieldset>

          <div className={`${styles.panel} ${styles.runBar}`}>
            <div className={styles.planLine}>
              {running ? (
                <>running {state.steps.length} step{state.steps.length === 1 ? '' : 's'} · config locked until it ends</>
              ) : plan.length ? (
                <>
                  plan: {plan.length} step{plan.length === 1 ? '' : 's'} · {formatCompact(plan.reduce((t, s) => t + s.rounds, 0))} rounds · est. ~{formatDuration(estimate)} at typical speed
                </>
              ) : (
                <>choose at least one strategy</>
              )}
            </div>
            <div className={styles.runBtns}>
              <button type="button" className={styles.runBtn} onClick={run} disabled={running || !!cmdError || !settings.strategies.length}>
                ▶ run <kbd>Ctrl ⏎</kbd>
              </button>
              <button type="button" className={styles.stopBtn} onClick={stop} disabled={!running}>
                ■ stop <kbd>Esc</kbd>
              </button>
              <button type="button" className={styles.ghostBtn} onClick={() => sim.reset()} disabled={running || state.status === 'idle'}>
                clear
              </button>
            </div>
          </div>
        </section>

        {/* ── TELEMETRY ─────────────────────────────────────────── */}
        <section className={styles.telemetry} aria-label="Simulation status and results">
          <div className={styles.strip}>
            <Cell k="status" v={statusLabel} />
            <Cell
              k="step"
              v={currentStep ? `${state.current + 1}/${state.steps.length} ${currentStep.kind === 'calibrate' ? 'fit edge model' : currentStep.strategy}` : state.steps.length ? `${state.steps.filter((s) => s.status === 'done').length}/${state.steps.length} done` : '—'}
            />
            <Cell k="elapsed" v={state.startedAt ? formatDuration(elapsed) : '—'} />
            <Cell k="eta (all)" v={running ? (eta === null ? 'estimating…' : `~${formatDuration(eta)}`) : '—'} />
            <Cell k="speed" v={currentStep?.progress ? `${formatCompact(currentStep.progress.roundsPerSecond)} r/s` : '—'} />
            <Cell k="workers" v={String(runSettings.workers)} />
            <Cell k="pen" v={runSettings.rules.penetration.toFixed(2)} />
          </div>

          <div className={styles.panel}>
            <h2 className={styles.ph}>progress</h2>
            {steps.length === 0 ? (
              <p className={styles.muted}>No steps planned. Pick a strategy.</p>
            ) : (
              <ol className={styles.progress}>
                {steps.map((s, i) => {
                  const p = s.progress;
                  const f = s.status === 'done' ? 1 : (p?.fraction ?? 0);
                  const b = bar(f, 24);
                  const color = s.kind === 'calibrate' ? 'var(--muted)' : STRATEGY_COLOR[s.strategy];
                  const icon = { queued: '·', running: '▶', done: '✓', stopped: '■', error: '✗' }[s.status];
                  const isFocus = focus?.id === s.id;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={`${styles.pRow} ${isFocus ? styles.pRowFocus : ''} ${styles[`ps_${s.status}`]}`}
                        onClick={() => setPinned(s.id)}
                        aria-pressed={isFocus}
                        title="Show this step in the live readout"
                      >
                        <span className={styles.pIcon}>{icon}</span>
                        <span className={styles.pName}>
                          [{i + 1}/{steps.length}] {s.kind === 'calibrate' ? 'fit-model' : s.strategy}
                        </span>
                        <span className={styles.pBar} aria-hidden="true">
                          [<span style={{ color }}>{b.done}</span>
                          <span className={styles.pLeft}>{b.left}</span>]
                        </span>
                        <span className={styles.pPct}>{(f * 100).toFixed(1).padStart(5)}%</span>
                        <span className={styles.pMeta}>
                          {s.status === 'queued' && (
                            <>
                              queued · {formatCompact(s.rounds)}
                              {s.kind === 'strategy' && STRATEGY_INFO[s.strategy].slow ? ' · slow' : ''}
                            </>
                          )}
                          {s.status !== 'queued' && p && (
                            <>
                              {formatCompact(p.roundsDone)}/{formatCompact(p.roundsTotal)} · {formatCompact(s.result ? s.result.stats.rounds / Math.max(1e-6, s.result.seconds) : p.roundsPerSecond)} r/s ·{' '}
                              {s.status === 'running' ? `ETA ${p.etaSeconds == null ? '…' : formatDuration(p.etaSeconds)}` : s.status === 'done' ? `${formatDuration(s.result?.seconds ?? p.seconds)}` : s.status}
                              {' · '}chunk {p.chunksDone}/{p.chunksTotal}
                            </>
                          )}
                          {s.status === 'running' && !p && 'starting workers…'}
                        </span>
                        <span className={styles.pSpark}>
                          {s.kind === 'strategy' ? (
                            <Sparkline points={s.result?.history ?? p?.history ?? []} color={STRATEGY_COLOR[s.strategy]} roundsTotal={s.rounds} label={STRATEGY_INFO[s.strategy].name} />
                          ) : (
                            <span className={styles.faint}>{s.status === 'done' ? 'model fitted' : 'flat-bet calibration'}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {currentStep?.kind === 'calibrate' && (
              <p className={styles.note}>
                Fitting the exact-composition edge model for these rules (needed to size perfect-play bets). It is saved in this
                browser, so the next run with the same rules skips this step.
              </p>
            )}
          </div>

          <div className={styles.twoCol}>
            <div className={styles.panel}>
              <h2 className={styles.ph}>
                live readout{focus ? ` · ${focus.kind === 'calibrate' ? 'fit-model' : focus.strategy}` : ''}
              </h2>
              <Readout step={focus} />
            </div>
            <div className={`${styles.panel} ${styles.logPanel}`}>
              <h2 className={styles.ph}>
                event log
                <button type="button" className={styles.linkBtn} onClick={() => setLog([])}>
                  clear
                </button>
              </h2>
              <EventLog entries={log} />
            </div>
          </div>

          <div className={styles.panel}>
            <h2 className={styles.ph}>all strategies · live</h2>
            <LiveTable steps={steps.filter((s) => s.kind === 'strategy')} focusId={focus?.id} onPick={setPinned} />
          </div>

          <div className={styles.panel}>
            <h2 className={styles.ph}>edge convergence · % of initial bets, ± 1 SE</h2>
            <ConvergenceChart series={series} roundsTotal={runSettings.rounds} />
          </div>

          {results.length > 0 && !running && (
            <Report state={state} title={title} onCopyMd={copyMarkdown} onCopyNpm={copyNpm} />
          )}
        </section>
      </div>
    </div>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div className={styles.cell}>
      <span className={styles.cellK}>{k}</span>
      <span className={styles.cellV}>{v}</span>
    </div>
  );
}

/** The fixed-width key/value readout for one step, updating in place. */
function Readout({ step }: { step: StepState | undefined }) {
  const s = step ? stepStats(step) : undefined;
  if (!step || !s) {
    return <pre className={styles.readoutEmpty}>{'no data yet\n\nrun a simulation to see edge, EV, SD,\nN0, risk of ruin and drawdown here,\nupdating live while it runs.'}</pre>;
  }
  const p = step.progress;
  const rows: [string, React.ReactNode][] = [
    ['strategy', step.kind === 'calibrate' ? 'flat bet (edge-model fit)' : STRATEGY_INFO[step.strategy].name],
    ['state', `${step.status}${step.status === 'running' ? ' · live' : ''}`],
    ['rounds', `${formatInt(s.rounds)} / ${formatInt(step.rounds)}`],
    [
      'edge',
      <>
        <b className={signClass(s.edgePct)}>{formatSigned(s.edgePct)}%</b> ± {s.edgeSePct.toFixed(3)} <span className={styles.faint}>(1 SE)</span>
      </>,
    ],
    [
      'ev / 100',
      <>
        <b className={signClass(s.evPer100)}>{formatSigned(s.evPer100, 2)}</b> units
      </>,
    ],
    ['sd / 100', `${s.sdPer100.toFixed(1)} units`],
    ['n0', s.n0 === null ? 'no edge (EV ≤ 0)' : `${formatInt(s.n0)} rounds`],
    ['risk of ruin', `${s.riskOfRuinPct.toFixed(2)}% · bankroll ${formatInt(s.bankroll)} u`],
    ['session ruin', `${s.sessionRuinPct.toFixed(2)}% · ${formatInt(s.sessions)} × ${formatCompact(s.sessionLength)}`],
    ['drawdown', `median ${formatInt(s.drawdownMedian)} u · p95 ${formatInt(s.drawdownP95)} u`],
    ['avg bet', `${s.avgBet.toFixed(2)} units`],
    [
      'speed',
      step.result
        ? `${formatCompact(s.rounds / Math.max(1e-6, step.result.seconds))} r/s · took ${formatDuration(step.result.seconds)}`
        : p
          ? `${formatCompact(p.roundsPerSecond)} r/s · ETA ${p.etaSeconds == null ? '…' : formatDuration(p.etaSeconds)}`
          : '—',
    ],
  ];
  return (
    <dl className={styles.readout} aria-live="off">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function EventLog({ entries }: { entries: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [entries]);
  return (
    <div
      ref={ref}
      className={styles.log}
      role="log"
      aria-label="Event log"
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
    >
      {entries.map((e) => (
        <div key={e.id} className={`${styles.logLine} ${styles[`lk_${e.kind}`]}`}>
          <span className={styles.logTime}>{clock(e.at)}</span>
          <span className={styles.logTag}>{KIND_TAG[e.kind]}</span>
          <span className={styles.logText}>{e.text}</span>
        </div>
      ))}
    </div>
  );
}

function LiveTable({ steps, focusId, onPick }: { steps: StepState[]; focusId?: string | undefined; onPick: (id: string) => void }) {
  return (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>strategy</th>
            <th>rounds</th>
            <th>edge % ± SE</th>
            <th>EV/100 u</th>
            <th>SD/100 u</th>
            <th>N0</th>
            <th>RoR %</th>
            <th>sess ruin %</th>
            <th>DD med u</th>
            <th>DD p95 u</th>
            <th>avg bet</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((st) => {
            const s = stepStats(st);
            return (
              <tr key={st.id} className={st.id === focusId ? styles.trFocus : ''} onClick={() => onPick(st.id)}>
                <td>
                  <span className={styles.lineKey} style={{ background: STRATEGY_COLOR[st.strategy] }} aria-hidden="true" />
                  {STRATEGY_INFO[st.strategy].name}
                  {st.status === 'running' && <span className={styles.liveTag}>live</span>}
                  {st.status === 'stopped' && <span className={styles.faint}> (stopped)</span>}
                </td>
                {s ? (
                  <>
                    <td>{formatCompact(s.rounds)}</td>
                    <td className={signClass(s.edgePct)}>
                      {formatSigned(s.edgePct)} <span className={styles.faint}>± {s.edgeSePct.toFixed(3)}</span>
                    </td>
                    <td className={signClass(s.evPer100)}>{formatSigned(s.evPer100, 2)}</td>
                    <td>{s.sdPer100.toFixed(1)}</td>
                    <td>{s.n0 === null ? 'no edge' : formatCompact(s.n0)}</td>
                    <td>{s.riskOfRuinPct.toFixed(2)}</td>
                    <td>{s.sessionRuinPct.toFixed(2)}</td>
                    <td>{formatInt(s.drawdownMedian)}</td>
                    <td>{formatInt(s.drawdownP95)}</td>
                    <td>{s.avgBet.toFixed(2)}</td>
                  </>
                ) : (
                  <td colSpan={10} className={styles.faint}>
                    {st.status}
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

function Report({ state, title, onCopyMd, onCopyNpm }: { state: SessionState; title: string; onCopyMd: () => void; onCopyNpm: () => void }) {
  const results = sessionResults(state);
  const tables = reportTables(results);
  const settings = state.settings!;
  const byId = new Map(results.map((r) => [r.config.strategy, r.stats]));
  const base = byId.get('counter');
  const deltas = base
    ? results
        .filter((r) => STRATEGY_INFO[r.config.strategy].slow)
        .map((r) => {
          const s = r.stats;
          const dEdge = s.edgePct - base.edgePct;
          const se = Math.hypot(s.edgeSePct, base.edgeSePct);
          return { id: r.config.strategy, dEdge, se, dEv: s.evPer100 - base.evPer100 };
        })
    : [];
  return (
    <div className={`${styles.panel} ${styles.report}`}>
      <h2 className={styles.ph}>report · {title.toLowerCase()}</h2>
      <p className={styles.reportMeta}>
        {formatInt(settings.rounds)} rounds per strategy, seed {settings.seed}. Rules: {describeRules(settings.rules)}. Edge in percent of initial bets (± 1 SE).
        {state.model && settings.strategies.includes('perfect') && (
          <> Edge model: {state.model.source}, fitted on {formatCompact(state.model.model.rounds)} rounds.</>
        )}
        {state.status === 'stopped' && <span className={styles.neg}> Stopped early: only finished strategies are listed.</span>}
      </p>
      <pre className={styles.pre} aria-label="Results table">
        {tables.main}
      </pre>
      <pre className={styles.pre} aria-label="Risk table">
        {tables.risk}
      </pre>
      {deltas.length > 0 && (
        <div className={styles.deltas}>
          <div className={styles.faint}>vs Hi-Lo counter (same seed and shoes; ± is a conservative combined SE)</div>
          {deltas.map((d) => (
            <div key={d.id} className={styles.delta}>
              <span className={styles.lineKey} style={{ background: STRATEGY_COLOR[d.id] }} aria-hidden="true" />
              <span className={styles.deltaName}>{STRATEGY_INFO[d.id].name}</span>
              <span>
                edge <b className={signClass(d.dEdge)}>{formatSigned(d.dEdge)} pts</b> ± {d.se.toFixed(3)}
              </span>
              <span>
                EV/100 <b className={signClass(d.dEv)}>{formatSigned(d.dEv, 2)} u</b>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className={styles.reportBtns}>
        <button type="button" className={styles.runBtn} onClick={onCopyMd}>
          copy as Markdown
        </button>
        <button type="button" className={styles.ghostBtn} onClick={onCopyNpm}>
          copy npm run command
        </button>
      </div>
      <pre className={`${styles.pre} ${styles.npm}`} aria-label="Equivalent CLI command">
        {npmCommands(settings)
          .split('\n')
          .map((l) => (l.startsWith('#') ? l : `$ ${l}`))
          .join('\n')}
      </pre>
    </div>
  );
}
