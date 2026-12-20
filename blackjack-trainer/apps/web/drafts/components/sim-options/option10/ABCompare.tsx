'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IDLE,
  STRATEGY_COLOR,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  Session,
  browserWorker,
  findModel,
  formatCompact,
  formatDuration,
  type SessionState,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';
import { abMarkdown, computeDiffs } from './compare';
import { DiffPanel } from './DiffPanel';
import { SidePanel } from './SidePanel';
import s from './ab.module.css';
import { SideBadge, VariableGrid } from './VariableGrid';
import {
  PRESETS,
  SLOW_FACTOR,
  VAR_LABEL,
  allLinked,
  clampVars,
  defaultVars,
  estimateSeconds,
  formatVar,
  meaningfulDiffs,
  toRules,
  toSettings,
  type Linked,
  type Side,
  type VarKey,
  type Vars,
} from './vars';

const STORAGE_KEY = 'hackjack.sim.option10.v1';

interface Saved {
  a: Vars;
  b: Vars;
  linked: Linked;
  strategies: StrategyName[];
}

export function ABCompare() {
  const [a, setA] = useState<Vars>(() => defaultVars());
  const [b, setB] = useState<Vars>(() => defaultVars());
  const [linked, setLinked] = useState<Linked>(allLinked);
  const [strategies, setStrategies] = useState<StrategyName[]>(['flat', 'counter']);
  const [maxWorkers, setMaxWorkers] = useState(4);
  const [stateA, setStateA] = useState<SessionState>(IDLE);
  const [stateB, setStateB] = useState<SessionState>(IDLE);
  const [queue, setQueue] = useState<Side[]>([]);
  const [phase, setPhase] = useState<Side | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const sessions = useRef<{ A: Session; B: Session } | null>(null);
  const stopFlag = useRef(false);

  // Sessions, machine limits and saved settings exist only in the browser.
  useEffect(() => {
    sessions.current = { A: new Session(browserWorker, setStateA), B: new Session(browserWorker, setStateB) };
    const cores = navigator.hardwareConcurrency || 4;
    setMaxWorkers(cores);
    const fallbackWorkers = Math.max(1, Math.min(3, cores - 1));
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Saved | null;
      if (saved?.a && saved.b && saved.linked) {
        setA(clampVars({ ...defaultVars(fallbackWorkers), ...saved.a }, cores));
        setB(clampVars({ ...defaultVars(fallbackWorkers), ...saved.b }, cores));
        setLinked({ ...allLinked(), ...saved.linked });
        if (Array.isArray(saved.strategies)) setStrategies(saved.strategies.filter((x) => STRATEGY_ORDER.includes(x)));
      } else {
        setA(defaultVars(fallbackWorkers));
        setB(defaultVars(fallbackWorkers));
      }
    } catch {
      /* ignore broken storage */
    }
    setLoaded(true);
    return () => {
      sessions.current?.A.stop();
      sessions.current?.B.stop();
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ a, b, linked, strategies } satisfies Saved));
  }, [a, b, linked, strategies, loaded]);

  const running = phase !== null;

  const onChange = useCallback(
    (side: Side, key: VarKey, value: Vars[VarKey]) => {
      const patch = (v: Vars) => clampVars({ ...v, [key]: value }, maxWorkers);
      if (linked[key]) {
        setA(patch);
        setB(patch);
      } else if (side === 'A') setA(patch);
      else setB(patch);
    },
    [linked, maxWorkers],
  );

  const onToggleLink = useCallback(
    (key: VarKey) => {
      if (linked[key]) {
        setLinked((l) => ({ ...l, [key]: false }));
      } else {
        setLinked((l) => ({ ...l, [key]: true }));
        setB((v) => ({ ...v, [key]: a[key] }));
      }
    },
    [linked, a],
  );

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id)!;
    const nextA = { ...a, [p.key]: p.a } as Vars;
    setA(nextA);
    setB({ ...nextA, [p.key]: p.b } as Vars);
    setLinked({ ...allLinked(), [p.key]: false });
  };

  const linkAll = () => {
    setB({ ...a });
    setLinked(allLinked());
  };

  const swap = () => {
    setA(b);
    setB(a);
  };

  const toggleStrategy = (k: StrategyName) =>
    setStrategies((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : STRATEGY_ORDER.filter((x) => x === k || cur.includes(x))));

  const run = async (sides: Side[]) => {
    const ss = sessions.current;
    if (!ss || running || strategies.length === 0) return;
    stopFlag.current = false;
    setQueue(sides);
    for (const side of sides) ss[side].reset();
    for (const side of sides) {
      if (stopFlag.current) break;
      setPhase(side);
      const vars = side === 'A' ? a : b;
      try {
        const result = await ss[side].start(toSettings(vars, strategies));
        if (result.status !== 'done') break;
      } catch {
        break;
      }
    }
    setPhase(null);
    setQueue([]);
  };

  const stop = () => {
    stopFlag.current = true;
    sessions.current?.A.stop();
    sessions.current?.B.stop();
  };

  const clear = () => {
    sessions.current?.A.reset();
    sessions.current?.B.reset();
  };

  const diffs = useMemo(() => computeDiffs(stateA, stateB), [stateA, stateB]);
  const changedKeys = meaningfulDiffs(a, b);
  const changedText = changedKeys.length
    ? `Comparing ${changedKeys.map((k) => `${VAR_LABEL[k].toLowerCase()} ${formatVar(k, a)} (A) vs ${formatVar(k, b)} (B)`).join(', ')}.`
    : 'A and B are identical right now: unlink a variable or pick a preset to compare something.';

  const yDomain = useMemo(() => sharedDomain([stateA, stateB]), [stateA, stateB]);

  const staleA = isStale(stateA, a, strategies);
  const staleB = isStale(stateB, b, strategies);

  const copy = async () => {
    const md = abMarkdown(stateA, stateB, a, b);
    try {
      await navigator.clipboard.writeText(md);
      setCopied('Markdown copied');
    } catch {
      setCopied('Copy failed: clipboard blocked');
    }
    setTimeout(() => setCopied(null), 2200);
  };

  const hasResults = stateA.steps.some((x) => x.result) || stateB.steps.some((x) => x.result);
  const slowChosen = strategies.some((k) => STRATEGY_INFO[k].slow);
  const estA = strategies.length ? estimateSeconds(a, strategies) : 0;
  const estB = strategies.length ? estimateSeconds(b, strategies) : 0;
  const activePreset = PRESETS.find((p) => !linked[p.key] && a[p.key] === p.a && b[p.key] === p.b && changedKeys.length === 1);

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div>
          <p className={s.kicker}>Simulator · Option 10</p>
          <h1 className={s.h1}>A/B split comparison</h1>
          <p className={s.lede}>
            Two configurations side by side. Linked variables move together; unlink one to make A and B differ. Both run with the same seed, so the
            gap you see is the rule change, not luck.
          </p>
        </div>
      </header>

      <section className={s.presetBar} aria-label="Presets">
        <span className={s.presetLabel}>Presets</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={activePreset?.id === p.id ? s.presetOn : s.preset}
            onClick={() => applyPreset(p.id)}
            disabled={running}
            title={p.note}
            aria-pressed={activePreset?.id === p.id}
          >
            {p.label}
          </button>
        ))}
        <span className={s.presetSpacer} />
        <button type="button" className={s.ghostBtn} onClick={swap} disabled={running} title="Swap every value between A and B">
          Swap A ⇄ B
        </button>
        <button type="button" className={s.ghostBtn} onClick={linkAll} disabled={running} title="Make B a copy of A and link every variable">
          Reset B to A
        </button>
      </section>
      {activePreset && <p className={s.presetNote}>{activePreset.note}</p>}

      <section className={s.card} aria-label="Strategies">
        <div className={s.cardHead}>
          <h2 className={s.h2}>Strategies · same for A and B</h2>
          <span className={s.muted}>Run in this order on each side</span>
        </div>
        <div className={s.stratGrid}>
          {STRATEGY_ORDER.map((k) => {
            const info = STRATEGY_INFO[k];
            const on = strategies.includes(k);
            return (
              <label key={k} className={on ? s.stratOn : s.strat}>
                <input type="checkbox" checked={on} onChange={() => toggleStrategy(k)} disabled={running} className={s.srOnly} />
                <span className={s.stratTop}>
                  <span className={s.check} aria-hidden>
                    {on && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    )}
                  </span>
                  <span className={s.dot} style={{ background: STRATEGY_COLOR[k] }} />
                  <span className={s.stratName}>{info.name}</span>
                  {info.slow && <span className={s.slowTag}>~{SLOW_FACTOR}× slower</span>}
                </span>
                <span className={s.stratDesc}>{info.description}</span>
                <span className={s.stratMeta}>
                  Play: {info.play} · Bet: {info.bet}
                </span>
              </label>
            );
          })}
        </div>
        {slowChosen && (
          <p className={s.note}>
            Exact strategies work out every decision from the cards left, so they run about {SLOW_FACTOR} times slower than counting ones. Keep
            their rounds lower (100k–1M) or expect a long wait.
          </p>
        )}
        {strategies.includes('perfect') && <ModelNote a={a} b={b} />}
      </section>

      <section className={s.card} aria-label="Variables">
        <div className={s.cardHead}>
          <h2 className={s.h2}>Variables</h2>
          <span className={s.muted}>
            {changedKeys.length
              ? `${changedKeys.length} variable${changedKeys.length === 1 ? '' : 's'} differ${changedKeys.length === 1 ? 's' : ''}`
              : 'B is a copy of A'}
          </span>
        </div>
        <VariableGrid a={a} b={b} linked={linked} disabled={running} maxWorkers={maxWorkers} onChange={onChange} onToggleLink={onToggleLink} />
      </section>

      <section className={s.runBar} aria-label="Run controls">
        <div className={s.runButtons}>
          {running ? (
            <button type="button" className={s.stopBtn} onClick={stop}>
              <span className={s.stopSq} aria-hidden /> Stop
            </button>
          ) : (
            <button type="button" className={s.primaryBtn} onClick={() => run(['A', 'B'])} disabled={strategies.length === 0}>
              <PlayIcon /> Run A then B
            </button>
          )}
          <button type="button" className={s.ghostBtn} onClick={() => run(['A'])} disabled={running || strategies.length === 0}>
            Run A only
          </button>
          <button type="button" className={s.ghostBtn} onClick={() => run(['B'])} disabled={running || strategies.length === 0}>
            Run B only
          </button>
          <button type="button" className={s.ghostBtn} onClick={copy} disabled={!hasResults}>
            Copy Markdown report
          </button>
          <button type="button" className={s.ghostBtn} onClick={clear} disabled={running || !hasResults}>
            Clear results
          </button>
          {copied && (
            <span className={s.copied} role="status">
              {copied}
            </span>
          )}
        </div>
        <RunTrack stateA={stateA} stateB={stateB} queue={queue} phase={phase} estA={estA} estB={estB} />
      </section>

      {(staleA || staleB) && !running && (
        <p className={s.staleNote} role="note">
          Settings changed since {staleA && staleB ? 'A and B were' : staleA ? 'A was' : 'B was'} run: the results below are for the earlier
          settings. Run again to update.
        </p>
      )}

      <div className={s.sides}>
        <SidePanel side="A" state={stateA} vars={a} other={b} strategies={strategies} waiting={false} yDomain={yDomain} />
        <SidePanel
          side="B"
          state={stateB}
          vars={b}
          other={a}
          strategies={strategies}
          waiting={phase === 'A' && queue.includes('B')}
          yDomain={yDomain}
        />
      </div>

      <DiffPanel diffs={diffs} changed={changedText} running={running} />
    </div>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15l13-7.5z" />
    </svg>
  );
}

function ModelNote({ a, b }: { a: Vars; b: Vars }) {
  const line = (side: Side, v: Vars) => {
    const m = findModel(toRules(v));
    return (
      <li key={side}>
        <SideBadge side={side} />{' '}
        {m
          ? `Edge model ready (${m.source === 'bundled' ? 'bundled with the app' : 'fitted in this browser'}).`
          : `No edge model for these rules: a ${formatCompact(v.fitRounds)}-round fit runs first.`}
      </li>
    );
  };
  return (
    <ul className={s.modelNote} aria-label="Perfect play edge models">
      {line('A', a)}
      {line('B', b)}
    </ul>
  );
}

/** Overall work fraction of a side, weighting exact steps by their slowness. */
function sideFraction(st: SessionState): number {
  const w = (x: StepState) => x.rounds * (x.kind === 'strategy' && STRATEGY_INFO[x.strategy].slow ? SLOW_FACTOR : 1);
  const total = st.steps.reduce((acc, x) => acc + w(x), 0);
  if (!total) return st.status === 'done' ? 1 : 0;
  let done = 0;
  for (const x of st.steps) done += x.status === 'done' ? w(x) : w(x) * (x.progress?.fraction ?? 0);
  return Math.min(1, done / total);
}

function RunTrack({
  stateA,
  stateB,
  queue,
  phase,
  estA,
  estB,
}: {
  stateA: SessionState;
  stateB: SessionState;
  queue: Side[];
  phase: Side | null;
  estA: number;
  estB: number;
}) {
  const seg = (side: Side, st: SessionState, est: number) => {
    const f = sideFraction(st);
    const cur = st.current >= 0 ? st.steps[st.current] : undefined;
    const active = phase === side;
    const queued = queue.includes(side) && !active && st.status === 'idle';
    const text = active
      ? `${cur?.kind === 'calibrate' ? 'Fitting edge model' : (cur?.label ?? 'Starting')} · ${(f * 100).toFixed(0)}%`
      : queued
        ? 'Queued'
        : st.status === 'done'
          ? 'Done'
          : st.status === 'stopped'
            ? 'Stopped'
            : st.status === 'error'
              ? 'Error'
              : `≈ ${formatDuration(est)}`;
    return (
      <div className={`${s.trackSeg} ${active ? s.trackActive : ''}`}>
        <div className={s.trackTop}>
          <SideBadge side={side} />
          <span className={s.trackText}>{text}</span>
        </div>
        <div className={s.barThin} role="progressbar" aria-label={`Config ${side} progress`} aria-valuenow={Math.round(f * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className={s.barFill} style={{ width: `${f * 100}%` }} />
        </div>
      </div>
    );
  };
  return (
    <div className={s.track} aria-live="polite">
      {seg('A', stateA, estA)}
      <span className={s.trackArrow} aria-hidden>
        →
      </span>
      {seg('B', stateB, estB)}
    </div>
  );
}

/** One y-domain for both convergence charts, ignoring the noisy first tenth of each run. */
function sharedDomain(states: SessionState[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const st of states) {
    for (const step of st.steps) {
      if (step.kind !== 'strategy') continue;
      const hist = step.result?.history ?? step.progress?.history ?? [];
      const settled = hist.filter((p) => p.rounds >= step.rounds * 0.1);
      for (const p of settled.length ? settled : hist.slice(-1)) {
        lo = Math.min(lo, p.edgePct);
        hi = Math.max(hi, p.edgePct);
      }
    }
  }
  if (!Number.isFinite(lo)) return [-1, 1];
  lo = Math.min(lo, 0);
  hi = Math.max(hi, 0);
  const pad = Math.max(0.1, (hi - lo) * 0.12);
  return [lo - pad, hi + pad];
}

function isStale(st: SessionState, v: Vars, strategies: StrategyName[]): boolean {
  if (!st.settings || st.status === 'running' || st.status === 'idle') return false;
  const now = toSettings(v, strategies);
  const was = st.settings;
  const keys: (keyof typeof now)[] = ['rounds', 'seed', 'bankroll', 'sessionLength', 'fitRounds'];
  if (keys.some((k) => was[k] !== now[k])) return true;
  if (JSON.stringify(was.rules) !== JSON.stringify(now.rules)) return true;
  return [...was.strategies].sort().join() !== [...strategies].sort().join();
}

