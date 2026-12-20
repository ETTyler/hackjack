'use client';

import { useEffect, useMemo, useState } from 'react';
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
  parseCount,
  planSteps,
  sessionMarkdown,
  useSimulator,
  type SimSettings,
  type Stats,
  type StepState,
  type StrategyName,
} from '../../../lib/sim';
import { ConvergenceChart, Spark, type Series } from './ConvergenceChart';
import { ChoiceToken, NumberToken, Token } from './Token';
import css from './option8.module.css';

const CALIBRATE_COLOR = '#8a948f';
/** Rough rounds per second per worker, for the time estimate before a run. */
const RATE_FAST = 450_000;
const RATE_SLOW = 11_000;

const stepColor = (s: StepState) => (s.kind === 'calibrate' ? CALIBRATE_COLOR : STRATEGY_COLOR[s.strategy]);
const stepStats = (s: StepState): Stats | undefined => s.result?.stats ?? s.progress?.stats;
const pct = (v: number, d = 1) => `${v.toFixed(d)}%`;
const parsePercent = (t: string) => {
  const n = Number(t.replace('%', '').trim());
  return t.trim() === '' || !Number.isFinite(n) ? null : Math.round(n);
};
const parseWhole = (t: string) => {
  const n = parseCount(t);
  return n === null ? null : n;
};

function listJoin(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export function SentenceSimulator() {
  const sim = useSimulator();
  const { state } = sim;
  const [settings, setSettings] = useState<SimSettings>(DEFAULT_SETTINGS);
  const [workersTouched, setWorkersTouched] = useState(false);
  const [more, setMore] = useState(false);
  const [details, setDetails] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [maxWorkers, setMaxWorkers] = useState(8);

  useEffect(() => {
    setMaxWorkers(Math.max(1, navigator.hardwareConcurrency || 4));
  }, []);
  useEffect(() => {
    if (!workersTouched) setSettings((s) => ({ ...s, workers: sim.suggestedWorkers }));
  }, [sim.suggestedWorkers, workersTouched]);

  const running = state.status === 'running';
  const rules = settings.rules;
  const setRule = <K extends keyof SimSettings['rules']>(k: K, v: SimSettings['rules'][K]) =>
    setSettings((s) => ({ ...s, rules: { ...s.rules, [k]: v } }));
  const set = <K extends keyof SimSettings>(k: K, v: SimSettings[K]) => setSettings((s) => ({ ...s, [k]: v }));

  const chosen = STRATEGY_ORDER.filter((s) => settings.strategies.includes(s));
  const unchosen = STRATEGY_ORDER.filter((s) => !settings.strategies.includes(s));
  const toggle = (s: StrategyName) =>
    set('strategies', settings.strategies.includes(s) ? settings.strategies.filter((x) => x !== s) : [...settings.strategies, s]);

  // A model is looked up per render (cheap; it reads localStorage) so the note follows the rules being edited.
  const [modelTick, setModelTick] = useState(0);
  useEffect(() => {
    if (state.status !== 'running') setModelTick((t) => t + 1);
  }, [state.status]);
  const model = useMemo(() => (typeof window === 'undefined' ? undefined : findModel(rules)), [rules, modelTick]);
  const plan = useMemo(() => planSteps(settings), [settings, model]);

  const estimate = useMemo(() => {
    const w = Math.max(1, settings.workers);
    let sec = 0;
    for (const s of plan) sec += s.rounds / ((STRATEGY_INFO[s.strategy].slow && s.kind !== 'calibrate' ? RATE_SLOW : RATE_FAST) * w);
    return sec;
  }, [plan, settings.workers]);

  const run = () => {
    if (chosen.length === 0 || running) return;
    setDetails(false);
    sim.start({ ...settings, strategies: chosen });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (state.status === 'running') sim.stop();
        else run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const deckArticle = rules.decks === 8 ? 'an' : 'a';
  const slowChosen = chosen.filter((s) => STRATEGY_INFO[s].slow);

  return (
    <div className={css.page}>
      <ProgressLine steps={state.steps} status={state.status} />

      <section className={css.compose} aria-label="Simulation settings">
        <p className={css.sentence}>
          Simulate{' '}
          <NumberToken
            title="Rounds per strategy"
            value={settings.rounds}
            display={formatCompact(settings.rounds)}
            parse={parseCount}
            format={formatInt}
            min={LIMITS.rounds.min}
            max={LIMITS.rounds.max}
            presets={[
              { value: 20_000, label: '20k' },
              { value: 100_000, label: '100k' },
              { value: 1_000_000, label: '1M' },
              { value: 10_000_000, label: '10M' },
              { value: 100_000_000, label: '100M' },
            ]}
            hint="Accepts 500k, 2M, 1e6 …"
            onChange={(v) => set('rounds', v)}
            disabled={running}
          />{' '}
          rounds each of{' '}
          {chosen.map((s, i) => (
            <span key={s}>
              <Token label={STRATEGY_INFO[s].name} title={STRATEGY_INFO[s].name} swatch={STRATEGY_COLOR[s]} disabled={running}>
                {(close) => (
                  <span className={css.stratPop}>
                    <StrategyAbout id={s} />
                    <button
                      type="button"
                      className={css.removeButton}
                      disabled={chosen.length === 1}
                      onClick={() => {
                        toggle(s);
                        close();
                      }}
                    >
                      Remove from this run
                    </button>
                  </span>
                )}
              </Token>
              {i < chosen.length - 2 ? ', ' : i === chosen.length - 2 ? ' and ' : ''}
            </span>
          ))}
          {unchosen.length > 0 && (
            <>
              {' '}
              <Token label="+ add" title="Add a strategy" variant="add" disabled={running}>
                {(close) => (
                  <span className={css.addList}>
                    <span className={css.popTitle}>Add a strategy</span>
                    {unchosen.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={css.addItem}
                        onClick={() => {
                          toggle(s);
                          close();
                        }}
                      >
                        <StrategyAbout id={s} compact />
                      </button>
                    ))}
                  </span>
                )}
              </Token>
            </>
          )}{' '}
          on {deckArticle}{' '}
          <span className={css.nw}><ChoiceToken<number>
            title="Decks in the shoe"
            value={rules.decks}
            options={LIMITS.decks.map((d) => ({ value: d, label: String(d), ...(d === 1 ? { hint: 'Single deck, hand-held' } : {}) }))}
            onChange={(v) => setRule('decks', v)}
            disabled={running}
          />
          -deck shoe,</span> dealer{' '}
          <ChoiceToken
            title="Dealer on soft 17"
            value={rules.dealerHitsSoft17}
            options={[
              { value: false, label: 'stands', hint: 'S17, better for the player' },
              { value: true, label: 'hits', hint: 'H17, about 0.2% worse' },
            ]}
            onChange={(v) => setRule('dealerHitsSoft17', v)}
            disabled={running}
          />{' '}
          on soft 17,{' '}
          <ChoiceToken
            title="Blackjack pays"
            value={rules.blackjackPayout}
            options={[
              { value: 1.5, label: '3:2', hint: 'Standard payout' },
              { value: 1.2, label: '6:5', hint: 'About 1.4% worse' },
            ]}
            onChange={(v) => setRule('blackjackPayout', v)}
            disabled={running}
          />{' '}
          blackjack,{' '}
          <NumberToken
            title="Penetration"
            value={Math.round(rules.penetration * 100)}
            display={`${Math.round(rules.penetration * 100)}%`}
            parse={parsePercent}
            format={(v) => `${v}%`}
            min={Math.round(LIMITS.penetration.min * 100)}
            max={Math.round(LIMITS.penetration.max * 100)}
            presets={[50, 60, 67, 75, 80, 85].map((v) => ({ value: v, label: `${v}%` }))}
            slider={{ step: 1 }}
            hint="Share of the shoe dealt before the cut card"
            onChange={(v) => setRule('penetration', v / 100)}
            disabled={running}
          />{' '}
          penetration,{' '}
          <span className={css.nw}><ChoiceToken
            title="Double after split"
            value={rules.doubleAfterSplit}
            options={[
              { value: true, label: 'double after split', hint: 'DAS allowed' },
              { value: false, label: 'no double after split', hint: 'No DAS' },
            ]}
            onChange={(v) => setRule('doubleAfterSplit', v)}
            disabled={running}
          />
          ,</span>{' '}
          <span className={css.nw}><ChoiceToken
            title="Surrender"
            value={rules.surrender}
            options={[
              { value: 'none', label: 'no surrender' },
              { value: 'late', label: 'late surrender', hint: 'Give up half the bet after the dealer checks' },
            ]}
            onChange={(v) => setRule('surrender', v)}
            disabled={running}
          />
          ,</span> with a{' '}
          <span className={css.nw}><NumberToken
            title="Bankroll (units)"
            value={settings.bankroll}
            display={formatInt(settings.bankroll)}
            parse={parseWhole}
            format={formatInt}
            min={LIMITS.bankroll.min}
            max={LIMITS.bankroll.max}
            presets={[200, 500, 1_000, 5_000, 10_000].map((v) => ({ value: v, label: formatInt(v) }))}
            hint="Used for risk of ruin and session ruin"
            onChange={(v) => set('bankroll', v)}
            disabled={running}
          />
          -unit bankroll.</span>
        </p>

        <button type="button" className={css.disclosure} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <span className={css.chev} data-open={more} aria-hidden>
            ›
          </span>
          More options
          {!more && (
            <span className={css.disclosureSummary}>
              seed {settings.seed} · {settings.workers} worker{settings.workers === 1 ? '' : 's'} · sessions of{' '}
              {formatCompact(settings.sessionLength)}
            </span>
          )}
        </button>

        {more && (
          <p className={`${css.sentence} ${css.sentenceSmall}`}>
            Use seed{' '}
            <NumberToken
              title="Random seed"
              value={settings.seed}
              display={String(settings.seed)}
              parse={(t) => (/^\s*\d+\s*$/.test(t) ? Number(t) : null)}
              format={String}
              min={0}
              max={2 ** 31 - 1}
              presets={[{ value: 2026, label: '2026 (default)' }, { value: Math.floor(Math.random() * 1e6), label: 'Random' }]}
              hint="Same seed, rules and rounds give the same numbers as the CLI"
              onChange={(v) => set('seed', v)}
              disabled={running}
            />{' '}
            on{' '}
            <NumberToken
              title="Web Workers"
              value={settings.workers}
              display={String(settings.workers)}
              parse={(t) => (/^\s*\d+\s*$/.test(t) ? Number(t) : null)}
              format={String}
              min={1}
              max={Math.max(maxWorkers, 1)}
              presets={Array.from({ length: Math.max(maxWorkers, 1) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
              hint={`This machine has ${maxWorkers} cores; ${sim.suggestedWorkers} leaves one free`}
              onChange={(v) => {
                setWorkersTouched(true);
                set('workers', v);
              }}
              disabled={running}
            />{' '}
            worker{settings.workers === 1 ? '' : 's'}, and measure drawdown over sessions of{' '}
            <NumberToken
              title="Session length (rounds)"
              value={settings.sessionLength}
              display={formatInt(settings.sessionLength)}
              parse={parseCount}
              format={formatInt}
              min={LIMITS.sessionLength.min}
              max={LIMITS.sessionLength.max}
              presets={[1_000, 5_000, 10_000, 50_000, 100_000].map((v) => ({ value: v, label: formatCompact(v) }))}
              hint="Rounds per session, for session ruin and drawdown"
              onChange={(v) => set('sessionLength', v)}
              disabled={running}
            />{' '}
            rounds. Pairs split{' '}
            <span className={css.nw}><ChoiceToken
              title="Resplitting"
              value={rules.resplit}
              options={[
                { value: 'none', label: 'once only', hint: 'No resplit' },
                { value: 'four', label: 'up to four hands', hint: 'Resplit to 4' },
                { value: 'unlimited', label: 'without limit', hint: 'Unlimited resplits' },
              ]}
              onChange={(v) => setRule('resplit', v)}
              disabled={running}
            />
            ,</span> aces{' '}
            <ChoiceToken
              title="Resplit aces"
              value={rules.resplitAces}
              options={[
                { value: false, label: 'cannot be resplit' },
                { value: true, label: 'can be resplit', hint: 'RSA, still capped by the resplit rule' },
              ]}
              onChange={(v) => setRule('resplitAces', v)}
              disabled={running}
            />{' '}
            and split aces{' '}
            <span className={css.nw}><ChoiceToken
              title="Split aces"
              value={rules.hitSplitAces}
              options={[
                { value: false, label: 'get one card each' },
                { value: true, label: 'may be hit or doubled' },
              ]}
              onChange={(v) => setRule('hitSplitAces', v)}
              disabled={running}
            />
            .</span> If perfect play has no edge model for these rules, fit one on{' '}
            <NumberToken
              title="Edge-model fit rounds"
              value={settings.fitRounds}
              display={formatCompact(settings.fitRounds)}
              parse={parseCount}
              format={formatInt}
              min={LIMITS.fitRounds.min}
              max={LIMITS.fitRounds.max}
              presets={[5_000_000, 20_000_000, 50_000_000, 100_000_000].map((v) => ({ value: v, label: formatCompact(v) }))}
              hint="A flat-bet calibration run at counting speed"
              onChange={(v) => set('fitRounds', v)}
              disabled={running}
            />{' '}
            flat-bet rounds first.
          </p>
        )}

        <div className={css.notes}>
          {chosen.map((s) => (
            <p key={s} className={css.note}>
              <span className={css.dot} style={{ background: STRATEGY_COLOR[s] }} aria-hidden />
              <span className={css.noteName}>{STRATEGY_INFO[s].name}</span> {STRATEGY_INFO[s].description}
              {STRATEGY_INFO[s].slow && <span className={css.slowTag}>~40× slower</span>}
            </p>
          ))}
          {chosen.includes('perfect') && (
            <p className={css.noteQuiet}>
              {model
                ? `Perfect play will use the ${model.source === 'bundled' ? 'bundled' : 'browser-fitted'} edge model for ${describeRules(model.rules)}.`
                : `There is no edge model for these rules yet, so the run first fits one on ${formatCompact(settings.fitRounds)} flat-bet rounds (counting speed) and keeps it in this browser.`}
            </p>
          )}
          {slowChosen.length > 0 && settings.rounds > 200_000 && (
            <p className={css.noteQuiet}>
              Exact strategies work out every decision from the cards left, so they run about 40 times slower than counting —
              try 20k–200k rounds for a first look.
            </p>
          )}
        </div>

        <div className={css.runRow}>
          {running ? (
            <button type="button" className={`${css.run} ${css.stop}`} onClick={sim.stop}>
              Stop
            </button>
          ) : (
            <button type="button" className={css.run} onClick={run} disabled={chosen.length === 0}>
              Run
            </button>
          )}
          <span className={css.runHint}>
            {running
              ? 'Ctrl/⌘ + Enter also stops'
              : `About ${formatDuration(Math.max(1, estimate))} on ${settings.workers} worker${settings.workers === 1 ? '' : 's'} · Ctrl/⌘ + Enter`}
          </span>
        </div>
      </section>

      {running && <LiveView steps={state.steps} current={state.current} startedAt={state.startedAt} rounds={settings.rounds} />}

      {(state.status === 'done' || state.status === 'stopped' || state.status === 'error') && (
        <ResultsView
          state={state}
          details={details}
          setDetails={setDetails}
          copied={copied}
          onCopy={async () => {
            const md = sessionMarkdown(state, `Simulation results: ${describeRules(state.settings!.rules)}`);
            try {
              await navigator.clipboard.writeText(md);
              setCopied('Copied');
            } catch {
              setCopied('Copy failed — your browser blocked the clipboard');
            }
            setTimeout(() => setCopied(null), 2200);
          }}
          onClear={sim.reset}
        />
      )}
    </div>
  );
}

function StrategyAbout({ id, compact }: { id: StrategyName; compact?: boolean }) {
  const info = STRATEGY_INFO[id];
  return (
    <span className={css.about}>
      <span className={css.aboutHead}>
        <span className={css.dot} style={{ background: STRATEGY_COLOR[id] }} aria-hidden />
        <span className={css.aboutName}>{info.name}</span>
        {info.slow && <span className={css.slowTag}>~40× slower</span>}
      </span>
      <span className={css.aboutText}>{info.description}</span>
      {!compact && (
        <span className={css.aboutGrid}>
          <span>Play</span>
          <span>{info.play}</span>
          <span>Bet</span>
          <span>{info.bet}</span>
          {info.needsEdgeModel && (
            <>
              <span>Needs</span>
              <span>An edge model for the rules (fitted automatically if missing)</span>
            </>
          )}
        </span>
      )}
    </span>
  );
}

/** One thin line across the top: a segment per step, filled as it runs. */
function ProgressLine({ steps, status }: { steps: StepState[]; status: string }) {
  if (steps.length === 0) return <div className={css.progressLine} aria-hidden />;
  const total = steps.reduce((a, s) => a + s.rounds, 0);
  const done = steps.reduce((a, s) => a + (s.status === 'done' ? s.rounds : (s.progress?.roundsDone ?? 0)), 0);
  return (
    <div
      className={css.progressLine}
      role="progressbar"
      aria-label="Simulation progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((done / Math.max(1, total)) * 100)}
      data-status={status}
    >
      {steps.map((s) => {
        const f = s.status === 'done' ? 1 : (s.progress?.fraction ?? 0);
        return (
          <span key={s.id} className={css.progressSeg} title={`${s.label}: ${Math.round(f * 100)}%`}>
            <span className={css.progressFill} style={{ width: `${f * 100}%`, background: stepColor(s) }} />
          </span>
        );
      })}
    </div>
  );
}

function LiveView({
  steps,
  current,
  startedAt,
  rounds,
}: {
  steps: StepState[];
  current: number;
  startedAt: number | null;
  rounds: number;
}) {
  const step = steps[current];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  if (!step) return null;
  const p = step.progress;
  const st = p?.stats;
  const calibrate = step.kind === 'calibrate';
  const others = steps.filter((s) => s.id !== step.id);
  const strategySteps = steps.filter((s) => s.kind === 'strategy');
  const series: Series[] = strategySteps
    .map((s) => ({ id: s.id, label: s.label, color: STRATEGY_COLOR[s.strategy], points: s.result?.history ?? s.progress?.history ?? [] }))
    .filter((s) => s.points.length > 0);

  return (
    <section className={css.live} aria-live="polite" aria-label="Live results">
      <div className={css.heroWho}>
        <span className={css.dot} style={{ background: stepColor(step) }} aria-hidden />
        {calibrate ? 'Fitting the edge model for perfect play' : step.label}
        <span className={css.heroStep}>
          step {current + 1} of {steps.length}
        </span>
      </div>

      <div className={css.hero}>
        <div className={css.heroMain}>
          <div className={css.heroNumber}>{st ? `${formatSigned(st.edgePct, 2)}%` : '—'}</div>
          <div className={css.heroSub}>
            {st ? `± ${st.edgeSePct.toFixed(3)}% (1 SE) · ${st.edgePct < 0 ? 'house edge' : 'player edge'}` : 'warming up…'}
          </div>
        </div>
        <div className={css.heroSide}>
          <div className={css.heroSideValue}>{st ? formatSigned(st.evPer100, 2) : '—'}</div>
          <div className={css.heroSideLabel}>EV per 100 hands, units</div>
        </div>
      </div>

      <p className={css.status}>
        {calibrate
          ? 'Flat-bet calibration run, then a regression of edge against the remaining shoe · '
          : ''}
        {p ? (
          <>
            {formatInt(p.roundsDone)} of {formatInt(p.roundsTotal)} rounds · {formatCompact(p.roundsPerSecond)} rounds/s ·{' '}
            {p.etaSeconds === null ? 'estimating time left' : `${formatDuration(p.etaSeconds)} left in this step`}
            {current < steps.length - 1 && ` · ${steps.length - 1 - current} more after this`} · {formatDuration((now - (startedAt ?? now)) / 1000)} elapsed
          </>
        ) : (
          'Starting workers…'
        )}
      </p>

      {st && (
        <dl className={css.liveStats}>
          <LiveStat label="SD / 100" value={st.sdPer100.toFixed(1)} />
          <LiveStat label="Average bet" value={st.avgBet.toFixed(2)} />
          <LiveStat label="N0" value={st.n0 === null ? 'never' : formatCompact(st.n0)} />
          <LiveStat label="Risk of ruin" value={pct(st.riskOfRuinPct)} />
          <LiveStat label="Session ruin" value={pct(st.sessionRuinPct)} />
          <LiveStat label="Drawdown median / 95th" value={`${formatInt(st.drawdownMedian)} / ${formatInt(st.drawdownP95)}`} />
        </dl>
      )}

      {others.length > 0 && (
        <div className={css.minis}>
          {others.map((s) => (
            <MiniCard key={s.id} step={s} />
          ))}
        </div>
      )}

      {series.length > 0 && (
        <div className={css.liveChart}>
          <ConvergenceChart series={series} totalRounds={rounds} />
        </div>
      )}
    </section>
  );
}

function LiveStat({ label, value }: { label: string; value: string }) {
  return (
    <div className={css.liveStat}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function MiniCard({ step }: { step: StepState }) {
  const st = stepStats(step);
  const statusText =
    step.status === 'queued'
      ? STRATEGY_INFO[step.strategy].slow && step.kind === 'strategy'
        ? 'queued · exact, ~40× slower'
        : 'queued'
      : step.status === 'done'
        ? `done in ${formatDuration(step.result?.seconds ?? 0)}`
        : step.status;
  return (
    <div className={css.mini} data-status={step.status}>
      <div className={css.miniHead}>
        <span className={css.dot} style={{ background: stepColor(step) }} aria-hidden />
        <span className={css.miniName}>{step.kind === 'calibrate' ? 'Edge-model fit' : step.label}</span>
      </div>
      {step.kind === 'calibrate' ? (
        <div className={css.miniValue}>{step.status === 'done' ? 'Model fitted' : '—'}</div>
      ) : (
        <div className={css.miniValue}>
          {st ? `${formatSigned(st.edgePct, 2)}%` : '—'}
          {st && <span className={css.miniSe}> ± {st.edgeSePct.toFixed(2)}</span>}
        </div>
      )}
      <div className={css.miniMeta}>
        {st && step.kind === 'strategy' ? `${formatSigned(st.evPer100, 2)} EV/100 · ` : ''}
        {statusText}
      </div>
      {step.kind === 'strategy' && (step.result?.history ?? step.progress?.history) && (
        <Spark points={step.result?.history ?? step.progress?.history ?? []} color={STRATEGY_COLOR[step.strategy]} />
      )}
    </div>
  );
}

function summarySentence(rows: { label: string; stats: Stats; partial: boolean }[]): string {
  const complete = rows.filter((r) => !r.partial);
  if (complete.length === 0) return 'No strategy finished, so there are no final results yet.';
  const fmt = (r: { label: string; stats: Stats }) =>
    `${r.label} ${formatSigned(r.stats.edgePct, 2)}% ± ${r.stats.edgeSePct.toFixed(2)} (${formatSigned(r.stats.evPer100, 2)} units per 100 hands)`;
  if (complete.length === 1) {
    const r = complete[0]!;
    return `${fmt(r)}: ${r.stats.edgePct >= 0 ? 'the player has the edge' : 'the house keeps the edge'}.`;
  }
  const sorted = [...complete].sort((a, b) => b.stats.evPer100 - a.stats.evPer100);
  const best = sorted[0]!;
  const runner = sorted[1]!;
  // Compare on EV per 100 hands (what the bet sizes earn); its SE is the edge SE scaled by the average bet.
  const diff = best.stats.evPer100 - runner.stats.evPer100;
  const se = Math.hypot(best.stats.edgeSePct * best.stats.avgBet, runner.stats.edgeSePct * runner.stats.avgBet);
  const z = se > 0 ? diff / se : Infinity;
  const sure =
    z >= 3 ? 'a clear lead' : z >= 2 ? 'a lead of about two standard errors' : 'a lead that is still within the noise — run more rounds to be sure';
  const rest = sorted.slice(2).map(fmt);
  return `${best.stats.evPer100 < 0 ? 'Every strategy lost; the least costly was' : 'Best was'} ${fmt(best)}, ahead of ${fmt(runner)} by ${diff.toFixed(2)} units per 100 hands, ${sure}${rest.length ? `. Then ${listJoin(rest)}` : ''}.`;
}

function ResultsView({
  state,
  details,
  setDetails,
  copied,
  onCopy,
  onClear,
}: {
  state: ReturnType<typeof useSimulator>['state'];
  details: boolean;
  setDetails: (v: boolean) => void;
  copied: string | null;
  onCopy: () => void;
  onClear: () => void;
}) {
  const rows = state.steps
    .filter((s) => s.kind === 'strategy' && stepStats(s))
    .map((s) => ({ step: s, label: s.label, stats: stepStats(s)!, partial: !s.result }));
  const series: Series[] = rows.map((r) => ({
    id: r.step.id,
    label: r.label,
    color: STRATEGY_COLOR[r.step.strategy],
    points: r.step.result?.history ?? r.step.progress?.history ?? [],
  }));
  const settings = state.settings!;
  const elapsed = state.startedAt && state.finishedAt ? (state.finishedAt - state.startedAt) / 1000 : 0;
  const calib = state.steps.find((s) => s.kind === 'calibrate');

  return (
    <section className={css.results} aria-label="Results">
      {state.status === 'error' && <p className={css.error}>The simulation failed: {state.error}</p>}
      {state.status === 'stopped' && (
        <p className={css.stoppedNote}>Stopped early. Unfinished strategies show the rounds played so far and are marked partial.</p>
      )}

      <p className={css.summary}>{summarySentence(rows)}</p>
      <p className={css.summaryMeta}>
        {describeRules(settings.rules)} · {formatCompact(settings.rounds)} rounds per strategy · seed {settings.seed} ·{' '}
        {formatDuration(elapsed)}
      </p>

      {rows.length > 0 && (
        <div className={css.tableScroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th>Strategy</th>
                <th className={css.num}>Edge %</th>
                <th className={css.num}>± 1 SE</th>
                <th className={css.num}>EV / 100</th>
                <th className={css.num}>SD / 100</th>
                <th className={css.num}>N0</th>
                <th className={css.num}>Risk of ruin</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.step.id}>
                  <td>
                    <span className={css.dot} style={{ background: STRATEGY_COLOR[r.step.strategy] }} aria-hidden />
                    {r.label}
                    {r.partial && <span className={css.partialTag}>partial · {formatCompact(r.stats.rounds)}</span>}
                  </td>
                  <td className={`${css.num} ${r.stats.edgePct >= 0 ? css.good : css.bad}`}>{formatSigned(r.stats.edgePct, 3)}</td>
                  <td className={css.num}>{r.stats.edgeSePct.toFixed(3)}</td>
                  <td className={css.num}>{formatSigned(r.stats.evPer100, 2)}</td>
                  <td className={css.num}>{r.stats.sdPer100.toFixed(1)}</td>
                  <td className={css.num}>{r.stats.n0 === null ? '—' : formatInt(r.stats.n0)}</td>
                  <td className={css.num}>{pct(r.stats.riskOfRuinPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {series.some((s) => s.points.length > 0) && <ConvergenceChart series={series} totalRounds={settings.rounds} />}

      <div className={css.resultActions}>
        <button type="button" className={css.disclosure} aria-expanded={details} onClick={() => setDetails(!details)}>
          <span className={css.chev} data-open={details} aria-hidden>
            ›
          </span>
          Show details
        </button>
        <span className={css.spacer} />
        {rows.some((r) => !r.partial) && (
          <button type="button" className={css.quietButton} onClick={onCopy}>
            {copied ?? 'Copy Markdown report'}
          </button>
        )}
        <button type="button" className={css.quietButton} onClick={onClear}>
          Clear
        </button>
      </div>

      {details && (
        <div className={css.details}>
          <div className={css.tableScroll}>
            <table className={css.table}>
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th className={css.num}>Rounds</th>
                  <th className={css.num}>Average bet</th>
                  <th className={css.num}>Sessions</th>
                  <th className={css.num}>Session ruin</th>
                  <th className={css.num}>Drawdown median</th>
                  <th className={css.num}>Drawdown 95th</th>
                  <th className={css.num}>Time</th>
                  <th className={css.num}>Rounds/s</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const secs = r.step.result?.seconds ?? r.step.progress?.seconds ?? 0;
                  return (
                    <tr key={r.step.id}>
                      <td>
                        <span className={css.dot} style={{ background: STRATEGY_COLOR[r.step.strategy] }} aria-hidden />
                        {r.label}
                      </td>
                      <td className={css.num}>{formatInt(r.stats.rounds)}</td>
                      <td className={css.num}>{r.stats.avgBet.toFixed(2)}</td>
                      <td className={css.num}>{formatInt(r.stats.sessions)}</td>
                      <td className={css.num}>{pct(r.stats.sessionRuinPct)}</td>
                      <td className={css.num}>{formatInt(r.stats.drawdownMedian)}</td>
                      <td className={css.num}>{formatInt(r.stats.drawdownP95)}</td>
                      <td className={css.num}>{formatDuration(secs)}</td>
                      <td className={css.num}>{secs > 0 ? formatCompact(r.stats.rounds / secs) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <dl className={css.detailList}>
            <dt>Rules</dt>
            <dd>{describeRules(settings.rules)}</dd>
            <dt>Run</dt>
            <dd>
              {formatInt(settings.rounds)} rounds per strategy, seed {settings.seed}, {settings.workers} worker
              {settings.workers === 1 ? '' : 's'}
            </dd>
            <dt>Bankroll</dt>
            <dd>
              {formatInt(settings.bankroll)} units; sessions of {formatInt(settings.sessionLength)} rounds
            </dd>
            {state.model && (
              <>
                <dt>Edge model</dt>
                <dd>
                  {state.model.source === 'bundled' ? 'Bundled (fitted by the CLI)' : 'Fitted in this browser'} for{' '}
                  {describeRules(state.model.rules)}
                  {calib?.result ? `, from ${formatInt(calib.result.stats.rounds)} flat-bet rounds in ${formatDuration(calib.result.seconds)}` : ''}
                </dd>
              </>
            )}
            <dt>Reading it</dt>
            <dd>
              Edge is net result over initial bets (negative = house edge). N0 is the rounds needed for the expected win to
              equal one standard deviation. Risk of ruin is long-run, for the bankroll above; session ruin is the share of
              sessions that lost the whole bankroll at some point.
            </dd>
          </dl>
        </div>
      )}
    </section>
  );
}
