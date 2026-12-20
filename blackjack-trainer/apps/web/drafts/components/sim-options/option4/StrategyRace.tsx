'use client';

import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  defaultWorkers,
  describeRules,
  formatDuration,
  formatSigned,
  sessionMarkdown,
  useSimulator,
  type SimSettings,
} from '../../../lib/sim';
import { Convergence } from './Convergence';
import { DetailTable } from './DetailTable';
import { GapPanel } from './GapPanel';
import { RaceTrack } from './RaceTrack';
import { SettingsBar } from './SettingsBar';
import { StatusStrip } from './StatusStrip';
import { buildLanes, gapOf, loadSettings, niceDomain, rankLanes, saveSettings, totalEstimate, viewSteps, type Domain } from './model';
import styles from './race.module.css';

/** Keeps the shared edge axis still unless the data outgrows it or shrinks to under half of it. */
function useStableDomain(next: Domain, hasData: boolean): Domain {
  const ref = useRef<Domain>(next);
  const prev = ref.current;
  let out = next;
  if (hasData) {
    const inside = next.min >= prev.min && next.max <= prev.max;
    if (inside && next.max - next.min >= 0.5 * (prev.max - prev.min)) out = prev;
  }
  useEffect(() => {
    ref.current = out;
  });
  return out;
}

export function StrategyRace() {
  const sim = useSimulator();
  const { state } = sim;
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<SimSettings>({ ...DEFAULT_SETTINGS, strategies: ['flat', 'counter', 'perfect'], rounds: 200_000 });
  const [open, setOpen] = useState(true);
  const [maxWorkers, setMaxWorkers] = useState(8);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');

  useEffect(() => {
    setSettings(loadSettings(defaultWorkers()));
    setMaxWorkers(Math.max(2, Math.min(16, navigator.hardwareConcurrency || 8)));
    setMounted(true);
  }, []);
  useEffect(() => {
    if (mounted) saveSettings(settings);
  }, [settings, mounted]);

  const running = state.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  const steps = viewSteps(state, settings);
  const workers = state.settings?.workers ?? settings.workers;
  const lanes = buildLanes(steps, workers);
  const withData = lanes.filter((l) => l.stats);
  const raw = niceDomain(Math.min(0, ...withData.map((l) => l.stats!.edgePct - 2 * l.stats!.edgeSePct)), Math.max(0, ...withData.map((l) => l.stats!.edgePct + 2 * l.stats!.edgeSePct)));
  const domain = useStableDomain(withData.length ? raw : niceDomain(-1, 1), withData.length > 0);
  const totalLeft = totalEstimate(steps, workers);
  const planEstimate = state.settings ? null : totalEstimate(steps, settings.workers);

  const start = () => {
    setOpen(false);
    setCopied('idle');
    sim.start(settings);
  };

  const finished = state.status === 'done' || state.status === 'stopped';
  const settingsChanged = state.settings && !running && JSON.stringify(state.settings) !== JSON.stringify(settings);
  const leader = finished ? rankLanes(lanes).find((l) => l.stats) : undefined;
  const runnerUp = leader ? rankLanes(lanes).filter((l) => l.stats)[1] : undefined;
  const leadGap = leader && runnerUp ? gapOf(leader, runnerUp, 'edge') : null;

  const copyReport = async () => {
    const rules = state.settings?.rules ?? settings.rules;
    const md = sessionMarkdown(state, `Strategy race: ${describeRules(rules)}`);
    try {
      await navigator.clipboard.writeText(md);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    setTimeout(() => setCopied('idle'), 2500);
  };

  return (
    <div className={styles.page}>
      <SettingsBar
        settings={settings}
        onChange={setSettings}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        running={running}
        mounted={mounted}
        maxWorkers={maxWorkers}
        estimateSeconds={planEstimate}
        onStart={start}
        onStop={sim.stop}
        canStart={mounted && settings.strategies.length > 0}
      />

      <StatusStrip state={state} steps={steps} totalLeft={totalLeft} now={now} />

      {settingsChanged && (
        <div className={styles.notice}>
          <span>
            Showing the last race ({describeRules(state.settings!.rules)}, {state.settings!.rounds.toLocaleString('en-GB')} rounds each). Your settings have changed since.
          </span>
          <button type="button" className={styles.quick} onClick={sim.reset}>
            Clear results
          </button>
        </div>
      )}

      {finished && leader?.stats && (
        <section className={styles.result} aria-label="Race result">
          <div className={styles.resultMain}>
            <span className={styles.statLabel}>{state.status === 'done' ? 'Race result' : 'Result so far (stopped)'}</span>
            <span className={styles.resultLine}>
              <span className={styles.swatchLg} style={{ background: STRATEGY_COLOR[leader.strategy] }} aria-hidden />
              <strong>{STRATEGY_INFO[leader.strategy].name}</strong> leads at <strong>{formatSigned(leader.stats.edgePct, 3)}%</strong>
              <span className={styles.pm}> ± {leader.stats.edgeSePct.toFixed(3)}</span>, EV {formatSigned(leader.stats.evPer100, 2)} units per 100 hands
            </span>
            {leadGap && runnerUp && (
              <span className={styles.resultSub}>
                {formatSigned(leadGap.diff, 3)} pp ahead of {STRATEGY_INFO[runnerUp.strategy].name} (z {leadGap.z.toFixed(1)}):{' '}
                {leadGap.z >= 2 ? 'a clear lead.' : leadGap.z >= 1 ? 'probably ahead, but not conclusive. More rounds would settle it.' : 'within noise. Run more rounds to separate them.'}
              </span>
            )}
            {leader.stats.edgePct < 0 && <span className={styles.resultSub}>Every strategy is below break-even under these rules: the house keeps an edge.</span>}
          </div>
          <div className={styles.resultActions}>
            <button type="button" className={styles.btn} onClick={copyReport}>
              {copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy Markdown report'}
            </button>
            <button type="button" className={styles.quick} onClick={start}>
              Run again
            </button>
          </div>
        </section>
      )}

      <section className={styles.panel} aria-labelledby="o4-race-h">
        <div className={styles.panelHead}>
          <h2 id="o4-race-h">Leaderboard: player edge, best first</h2>
          <span className={styles.panelNote}>
            {state.settings ? describeRules(state.settings.rules) : describeRules(settings.rules)} · strategies run one after another; finished lanes lock in.
          </span>
        </div>
        {lanes.length === 0 ? (
          <p className={styles.empty}>Choose at least one strategy in the settings to start a race.</p>
        ) : (
          <RaceTrack lanes={lanes} domain={domain} idle={!state.settings} />
        )}
      </section>

      <div className={styles.twoCol}>
        <GapPanel lanes={lanes} />
        <Convergence steps={steps} />
      </div>

      {lanes.length > 0 && <DetailTable lanes={lanes} />}

      <p className={styles.footnote}>
        Runs in this browser on Web Workers and matches the command line for the same rules, strategy, rounds and seed. Exact strategies (exact play and perfect
        information) work out each decision from the cards left and are about 40× slower than counting ones. Times include worker start-up.
      </p>
    </div>
  );
}
