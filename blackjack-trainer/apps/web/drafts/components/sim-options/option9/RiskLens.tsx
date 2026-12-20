'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STRATEGY_INFO,
  STRATEGY_ORDER,
  describeRules,
  formatSigned,
  sessionMarkdown,
  useSimulator,
} from '../../../lib/sim';
import { bankrollUnits, DEFAULT_PLAN, gbp, lenses as toLenses, type Plan } from './derive';
import { DrawdownBars } from './DrawdownBars';
import { FanChart } from './FanChart';
import { ProgressPanel } from './ProgressPanel';
import { ResultsTable } from './ResultsTable';
import { RiskScatter } from './RiskScatter';
import { SettingsPanel, type Form } from './SettingsPanel';
import { StrategyCards } from './StrategyCards';
import s from './lens.module.css';

const STORE = 'hackjack.sim.option9.v1';

const DEFAULT_FORM: Form = {
  rules: DEFAULT_SETTINGS.rules,
  strategies: ['flat', 'counter'],
  rounds: DEFAULT_SETTINGS.rounds,
  seed: DEFAULT_SETTINGS.seed,
  sessionLength: DEFAULT_SETTINGS.sessionLength,
  workers: 2,
  fitRounds: DEFAULT_SETTINGS.fitRounds,
};

function PlanField({ label, prefix, suffix, value, onChange, step, min, id, hint }: { label: string; prefix?: string; suffix?: string; value: number; onChange: (n: number) => void; step: number; min: number; id: string; hint?: string }) {
  return (
    <div className={s.planField}>
      <label htmlFor={id}>{label}</label>
      <div className={s.affix}>
        {prefix && <span>{prefix}</span>}
        <input id={id} type="number" min={min} step={step} value={value} onChange={(e) => onChange(Math.max(min, Number(e.target.value) || min))} />
        {suffix && <span>{suffix}</span>}
      </div>
      {hint && <span className={s.planHint}>{hint}</span>}
    </div>
  );
}

export function RiskLens() {
  const sim = useSimulator();
  const [form, setForm] = useState<Form>(DEFAULT_FORM);
  const [plan, setPlan] = useState<Plan>(DEFAULT_PLAN);
  const [mounted, setMounted] = useState(false);
  const [maxWorkers, setMaxWorkers] = useState(4);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<string | null>(null);

  // Restore saved inputs once on the client.
  useEffect(() => {
    const cores = navigator.hardwareConcurrency || 4;
    setMaxWorkers(Math.max(1, cores));
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { form?: Form; plan?: Plan } | null;
      if (saved?.form) setForm({ ...DEFAULT_FORM, ...saved.form, rules: { ...DEFAULT_FORM.rules, ...saved.form.rules } });
      else setForm((f) => ({ ...f, workers: Math.max(1, cores - 1) }));
      if (saved?.plan) setPlan({ ...DEFAULT_PLAN, ...saved.plan });
    } catch {
      /* ignore bad storage */
    }
    setMounted(true);
  }, []);
  useEffect(() => {
    if (mounted) localStorage.setItem(STORE, JSON.stringify({ form, plan }));
  }, [form, plan, mounted]);

  const running = sim.state.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);

  const units = bankrollUnits(plan);
  const lensList = useMemo(() => toLenses(sim.state, plan), [sim.state, plan]);
  const order = sim.state.steps.length
    ? sim.state.steps.filter((st) => st.kind === 'strategy').map((st) => st.strategy)
    : STRATEGY_ORDER.filter((st) => form.strategies.includes(st));
  const runUnits = sim.state.settings?.bankroll ?? null;
  const runSession = sim.state.settings?.sessionLength ?? null;
  const bankMismatch = runUnits != null && runUnits !== units;

  const run = () => {
    if (!form.strategies.length) return;
    sim.start({ ...form, bankroll: units, workers: Math.max(1, Math.min(maxWorkers, form.workers)) });
  };

  const finals = lensList.filter((l) => l.phase === 'final');
  const best = [...finals].sort((a, b) => b.hourlyWin - a.hourlyWin)[0];
  const worst = [...finals].sort((a, b) => a.hourlyWin - b.hourlyWin)[0];

  const copy = async () => {
    const r = sim.state.settings?.rules;
    const md = sessionMarkdown(sim.state, r ? `Simulation results: ${describeRules(r)}` : 'Simulation results');
    if (!md) return;
    try {
      await navigator.clipboard.writeText(md);
      setCopied('Copied Markdown report');
    } catch {
      setCopied('Clipboard blocked by the browser');
    }
    setTimeout(() => setCopied(null), 2500);
  };

  return (
    <div className={s.shell}>
      <aside id="o9-variables" className={s.side} aria-label="Simulation variables">
        <SettingsPanel form={form} setForm={setForm} plan={plan} maxWorkers={maxWorkers} disabled={running} mounted={mounted} />
      </aside>

      <div className={s.main}>
        <section className={`${s.card} ${s.planBar}`}>
          <div className={s.planTitle}>
            <h1>Bankroll &amp; risk lens</h1>
            <p>
              Every result in pounds and hours, at your stakes and pace. <a className={s.jump} href="#o9-variables">Rules &amp; run variables ↓</a>
            </p>
          </div>
          <div className={s.planFields}>
            <PlanField id="o9-unit" label="Unit size" prefix="£" value={plan.unit} min={0.5} step={1} onChange={(n) => setPlan({ ...plan, unit: n })} />
            <PlanField id="o9-hph" label="Hands per hour" suffix="/h" value={plan.handsPerHour} min={10} step={10} onChange={(n) => setPlan({ ...plan, handsPerHour: Math.round(n) })} />
            <PlanField
              id="o9-bank"
              label="Bankroll"
              prefix="£"
              value={plan.bankroll}
              min={10}
              step={500}
              onChange={(n) => setPlan({ ...plan, bankroll: n })}
              hint={`= ${units.toLocaleString('en-GB')} units`}
            />
          </div>
          <div className={s.actions}>
            {running ? (
              <button type="button" className={`${s.btn} ${s.btnStop}`} onClick={sim.stop}>
                ■ Stop
              </button>
            ) : (
              <button type="button" className={`${s.btn} ${s.btnRun}`} onClick={run} disabled={!form.strategies.length || !mounted}>
                ▶ Run simulation
              </button>
            )}
            <div className={s.actionsSub}>
              <button type="button" className={s.linkBtn} onClick={copy} disabled={!finals.length}>
                Copy Markdown report
              </button>
              {!running && sim.state.status !== 'idle' && (
                <button type="button" className={s.linkBtn} onClick={sim.reset}>
                  Clear
                </button>
              )}
            </div>
            {copied && (
              <span className={s.toast} role="status">
                {copied}
              </span>
            )}
          </div>
        </section>

        {form.sessionLength > form.rounds && !running && (
          <p className={`${s.callout} ${s.calloutWarn}`}>Session length is longer than the rounds per strategy, so no full session is played and drawdown and session ruin will be zero.</p>
        )}
        {bankMismatch && (
          <p className={s.callout}>
            Risk of ruin and session ruin below were simulated for a {runUnits!.toLocaleString('en-GB')}-unit bankroll; your plan is now {units.toLocaleString('en-GB')} units. Run again to
            update them. £ figures already use your current unit size and pace.
          </p>
        )}

        <ProgressPanel state={sim.state} now={now} />

        {sim.state.settings && (
          <p className={s.runRules}>
            Rules this run: <strong>{describeRules(sim.state.settings.rules)}</strong> · seed {sim.state.settings.seed} · {sim.state.settings.workers} worker
            {sim.state.settings.workers === 1 ? '' : 's'}
            {sim.state.model && sim.state.settings.strategies.includes('perfect') && ` · edge model: ${sim.state.model.source}`}
          </p>
        )}

        {best && worst && sim.state.status !== 'running' && (
          <section className={`${s.card} ${s.verdict}`}>
            <h2>Bottom line</h2>
            <p>
              <strong>{STRATEGY_INFO[best.strategy].name}</strong> {best.hourlyWin >= 0 ? 'wins' : 'loses'} <strong>{gbp(Math.abs(best.hourlyWin))} per hour</strong> on average (edge{' '}
              {formatSigned(best.stats.edgePct)}% ± {best.stats.edgeSePct.toFixed(3)}), with {best.stats.riskOfRuinPct.toFixed(1)}% risk of ruin on {gbp(plan.bankroll)}
              {best.hoursToN0 != null ? ` and needs about ${Math.round(best.hoursToN0).toLocaleString('en-GB')} hours to be one SD ahead` : ''}.
              {worst.strategy !== best.strategy && (
                <>
                  {' '}
                  {STRATEGY_INFO[worst.strategy].name} {worst.hourlyWin >= 0 ? 'wins' : 'loses'} {gbp(Math.abs(worst.hourlyWin))} per hour.
                </>
              )}
              {finals.some((l) => Math.abs(l.stats.edgePct) < 2 * l.stats.edgeSePct) && <span className={s.mutedText}> Some edges are within 2 SE of zero: run more rounds before relying on them.</span>}
            </p>
          </section>
        )}

        <h2 className={s.sectionTitle}>Per strategy, at {gbp(plan.unit)} a unit and {plan.handsPerHour} hands an hour</h2>
        <StrategyCards order={order} lenses={lensList} plan={plan} runBankrollUnits={runUnits ?? units} />

        <div className={s.chartGrid}>
          <RiskScatter lenses={lensList} plan={plan} />
          <DrawdownBars lenses={lensList} plan={plan} sessionHands={runSession} />
        </div>

        <FanChart lenses={lensList} plan={plan} setHorizon={(h) => setPlan({ ...plan, horizonHours: h })} />

        {lensList.length > 0 && (
          <section className={s.card}>
            <h2>All figures</h2>
            <p className={s.chartSub}>Simulator output in units, with the £ and hours conversions for your plan.</p>
            <ResultsTable lenses={lensList} />
          </section>
        )}
      </div>
    </div>
  );
}
