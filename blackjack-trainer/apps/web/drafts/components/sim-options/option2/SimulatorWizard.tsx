'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, LIMITS, findModel, planSteps, useSimulator, describeRules, type SimSettings } from '../../../lib/sim';
import { DEFAULT_RATES, loadRates, recordRate, type Rates } from './helpers';
import { StepRules } from './StepRules';
import { StepStrategies } from './StepStrategies';
import { StepSize } from './StepSize';
import { StepReview } from './StepReview';
import { RunScreen } from './RunScreen';
import { Verdict } from './Verdict';
import s from './wizard.module.css';

const STEPS = ['Rules', 'Strategies', 'Run size', 'Review'];

export function SimulatorWizard() {
  const sim = useSimulator();
  const [settings, setSettings] = useState<SimSettings>(DEFAULT_SETTINGS);
  const [step, setStep] = useState(0);
  const [view, setView] = useState<'setup' | 'run' | 'verdict'>('setup');
  const [rates, setRates] = useState<Rates>(DEFAULT_RATES);
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  const [workersInit, setWorkersInit] = useState(false);

  useEffect(() => setRates(loadRates()), []);
  useEffect(() => {
    if (!workersInit && sim.suggestedWorkers > 0) {
      setSettings((x) => ({ ...x, workers: sim.suggestedWorkers }));
      setWorkersInit(true);
    }
  }, [sim.suggestedWorkers, workersInit]);

  // Remember measured speeds of finished steps.
  const doneKey = sim.state.steps.map((x) => x.status).join();
  useEffect(() => {
    const st = sim.state;
    if (!st.settings) return;
    for (const x of st.steps) {
      if (x.status === 'done' && x.progress && x.progress.roundsPerSecond > 0) {
        const cls = x.kind === 'calibrate' ? 'calibrate' : x.strategy === 'exact-flat' || x.strategy === 'exact-play' || x.strategy === 'perfect' ? 'exact' : 'fast';
        setRates(recordRate(cls, x.progress.roundsPerSecond, st.settings.workers));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKey]);

  const plan = useMemo(() => planSteps(settings), [settings]);
  const perfectNeedsModel = settings.strategies.includes('perfect') && !findModel(settings.rules);
  const onValid = useCallback((field: string, ok: boolean) => setInvalid((p) => (p[field] === !ok ? p : { ...p, [field]: !ok })), []);
  const patch = (p: Partial<SimSettings>) => setSettings((x) => ({ ...x, ...p }));

  const problems: { step: number; text: string }[] = [];
  if (settings.strategies.length === 0) problems.push({ step: 1, text: 'Pick at least one strategy.' });
  for (const [k, bad] of Object.entries(invalid)) if (bad) problems.push({ step: 2, text: `The "${k}" value is out of range.` });

  const start = () => {
    setView('run');
    sim.start(settings);
  };
  const running = sim.state.status === 'running';

  if (view === 'run') {
    return (
      <main className={s.page}>
        <RunScreen state={sim.state} rates={rates} onStop={sim.stop} onVerdict={() => setView('verdict')} onSetup={() => { sim.reset(); setView('setup'); }} />
      </main>
    );
  }
  if (view === 'verdict') {
    return (
      <main className={s.page}>
        <Verdict state={sim.state} onSetup={() => setView('setup')} />
      </main>
    );
  }

  const modelNote = findModel(settings.rules) ? (
    <p className={s.modelNote}>Perfect play has an edge model ready for this table ({describeRules(settings.rules)}).</p>
  ) : (
    <p className={s.modelNote}>No bundled edge model for these rules; perfect play would fit one first (extra time).</p>
  );

  return (
    <main className={s.page}>
      <nav className={s.stepper} aria-label="Wizard steps">
        {STEPS.map((n, i) => (
          <button key={n} type="button" className={`${s.stepTab} ${i === step ? s.stepTabOn : ''}`} onClick={() => setStep(i)}>
            <span>{i + 1}</span> {n}
          </button>
        ))}
        {sim.state.status !== 'idle' && (
          <button type="button" className={s.linkBtn} onClick={() => setView(running || sim.state.steps.some((x) => x.result) ? 'run' : 'setup')}>
            Current run →
          </button>
        )}
      </nav>
      {step === 0 && <StepRules rules={settings.rules} onChange={(rules) => patch({ rules })} modelNote={modelNote} />}
      {step === 1 && (
        <StepStrategies chosen={settings.strategies} onChange={(strategies) => patch({ strategies })} rounds={settings.rounds} workers={settings.workers} rates={rates} perfectNeedsModel={perfectNeedsModel} />
      )}
      {step === 2 && (
        <StepSize settings={settings} onChange={patch} plan={plan} rates={rates} maxWorkers={Math.max(sim.suggestedWorkers, 8)} suggestedWorkers={sim.suggestedWorkers} perfectNeedsModel={perfectNeedsModel} onValid={onValid} />
      )}
      {step === 3 && <StepReview settings={settings} plan={plan} rates={rates} problems={problems} goTo={setStep} onStart={start} running={running} />}
      <div className={s.navRow}>
        <button type="button" className={s.ghostBtn} disabled={step === 0} onClick={() => setStep(step - 1)}>← Back</button>
        {step < 3 && <button type="button" className={s.primaryBtn} onClick={() => setStep(step + 1)}>Next →</button>}
      </div>
    </main>
  );
}
void LIMITS;
