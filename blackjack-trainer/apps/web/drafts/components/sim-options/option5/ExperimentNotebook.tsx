'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, formatCompact, STRATEGY_INFO, useSimulator, type SessionState } from '../../../lib/sim';
import { ComparePanel } from './ComparePanel';
import { Composer } from './Composer';
import { ExperimentCard } from './ExperimentCard';
import { LiveCard } from './LiveCard';
import {
  DEFAULT_RATES,
  experimentMarkdown,
  loadDraft,
  loadExperiments,
  loadRates,
  newId,
  saveDraft,
  saveExperiments,
  saveRates,
  shortRules,
  toExperiment,
  type Draft,
  type Experiment,
  type Pending,
  type Rates,
} from './store';
import css from './notebook.module.css';

const BLANK: Draft = {
  name: '',
  note: '',
  settings: { ...DEFAULT_SETTINGS, strategies: ['flat', 'counter', 'perfect'], rounds: 100_000 },
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '') || 'experiment'}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Option 5: every simulation is an experiment kept in a notebook, re-runnable and comparable. */
export function ExperimentNotebook() {
  const sim = useSimulator();
  const [loaded, setLoaded] = useState(false);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [rates, setRates] = useState<Rates>(DEFAULT_RATES);
  const [queue, setQueue] = useState<Pending[]>([]);
  const [active, setActive] = useState<Pending | null>(null);
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [compareOpen, setCompareOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const activeRef = useRef<{ p: Pending; seen: boolean } | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const compareRef = useRef<HTMLDivElement | null>(null);

  // Load the notebook, the draft and measured speeds once on mount.
  useEffect(() => {
    setExperiments(loadExperiments());
    const d = loadDraft();
    setDraft(d ? { ...BLANK, ...d, settings: { ...BLANK.settings, ...d.settings, rules: { ...BLANK.settings.rules, ...d.settings?.rules } } } : { ...BLANK, settings: { ...BLANK.settings, workers: Math.min(2, sim.suggestedWorkers) } });
    setRates(loadRates());
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded) setStorageError(saveExperiments(experiments));
  }, [experiments, loaded]);
  useEffect(() => {
    if (loaded) saveDraft(draft);
  }, [draft, loaded]);

  const learnRates = useCallback((state: SessionState) => {
    const w = Math.max(1, state.settings?.workers ?? 1);
    setRates((prev) => {
      const next = { ...prev };
      for (const step of state.steps) {
        const r = step.result;
        if (!r || r.seconds < 1) continue;
        const perWorker = r.stats.rounds / r.seconds / w;
        const key = step.kind === 'strategy' && STRATEGY_INFO[step.strategy].slow ? 'slow' : 'fast';
        next[key] = prev[key] === DEFAULT_RATES[key] ? perWorker : prev[key] * 0.5 + perWorker * 0.5;
      }
      saveRates(next);
      return next;
    });
  }, []);

  // The run loop: record the experiment that just finished, then start the next one in the queue.
  const { state } = sim;
  useEffect(() => {
    const cur = activeRef.current;
    if (state.status === 'running') {
      if (cur) cur.seen = true;
      return;
    }
    if (cur && cur.seen && state.status !== 'idle') {
      const fittedHere = state.steps.some((s) => s.kind === 'calibrate' && s.status === 'done');
      const exp = toExperiment(cur.p, state, fittedHere);
      activeRef.current = null;
      setActive(null);
      setExperiments((list) => [exp, ...list]);
      learnRates(state);
      if (exp.group && !queue.some((q) => q.group === exp.group)) {
        setExperiments((list) => {
          const ids = list.filter((e) => e.group === exp.group).map((e) => e.id).reverse();
          if (ids.length >= 2) {
            setSelected(ids);
            setCompareOpen(true);
          }
          return list;
        });
      }
      if (state.status === 'stopped' && queue.length) setPaused(true);
      return;
    }
    if (!cur && !paused && queue.length) {
      const next = queue[0]!;
      activeRef.current = { p: next, seen: false };
      setActive(next);
      setQueue((q) => q.slice(1));
      setExpanded(new Set());
      sim.start(next.settings);
    }
  }, [state, queue, paused, sim, learnRates]);

  const enqueue = (items: Pending[]) => {
    setPaused(false);
    setQueue((q) => [...q, ...items]);
  };

  const nextName = (offset = 0) => `Experiment ${experiments.length + queue.length + (active ? 1 : 0) + 1 + offset}`;

  const run = () => {
    enqueue([{ id: newId(), name: draft.name.trim() || nextName(), note: draft.note.trim(), createdAt: Date.now(), settings: draft.settings }]);
    setDraft((d) => ({ ...d, name: '', note: '' }));
  };

  const runPair = () => {
    const group = newId();
    const base = draft.name.trim();
    const mk = (pen: number): Pending => ({
      id: newId(),
      name: `${base || 'Pen study'} · ${pen}% pen`,
      note: draft.note.trim(),
      group,
      createdAt: Date.now(),
      settings: { ...draft.settings, rules: { ...draft.settings.rules, penetration: pen / 100 } },
    });
    enqueue([mk(75), mk(50)]);
    setDraft((d) => ({ ...d, name: '', note: '' }));
  };

  const stop = () => sim.stop();

  const update = (id: string, patch: Partial<Experiment>) => setExperiments((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const toComposer = (e: Experiment) => {
    setDraft({ name: `${e.name} (copy)`, note: e.note, settings: e.settings });
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setFlash(true);
    setTimeout(() => setFlash(false), 1200);
  };

  const copyMd = async (e: Experiment) => {
    if (await copyText(experimentMarkdown(e))) {
      setCopiedId(e.id);
      setTimeout(() => setCopiedId((c) => (c === e.id ? null : c)), 1600);
    }
  };

  const exportAll = () => download('hackjack-experiments', experiments.map(experimentMarkdown).join('\n\n---\n\n'));

  const selectedExps = selected.map((id) => experiments.find((e) => e.id === id)).filter((e): e is Experiment => !!e);
  const showCompare = compareOpen && selectedExps.length >= 2;

  useEffect(() => {
    if (showCompare) compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showCompare]);

  const total = experiments.length;

  return (
    <div className={css.page}>
      <header className={css.pageHead}>
        <div>
          <h1 className={css.h1}>Experiment notebook</h1>
          <p className={css.lede}>
            Each simulation is an experiment you keep: name it, note your hypothesis, run it, then tick two or more to line them up. Results run in this browser on Web
            Workers and match the command line for the same settings and seed.
          </p>
        </div>
        <div className={css.headStats}>
          <span>
            <strong>{total}</strong> kept
          </span>
          {queue.length > 0 && (
            <span>
              <strong>{queue.length}</strong> queued
            </span>
          )}
          {total > 0 && (
            <button type="button" className={css.ghostBtn} onClick={exportAll}>
              ↓ Export all (.md)
            </button>
          )}
        </div>
      </header>

      <div ref={composerRef} className={css.anchor}>
        <Composer
          draft={draft}
          onChange={setDraft}
          onRun={run}
          onRunPair={runPair}
          busy={!!active || queue.length > 0}
          queued={queue.length}
          rates={rates}
          maxWorkers={sim.suggestedWorkers}
          flash={flash}
        />
      </div>

      {storageError && <p className={css.callout}>Could not save the notebook in this browser ({storageError}). Delete some experiments to free space.</p>}

      {active && state.status === 'running' && <LiveCard pending={active} state={state} onStop={stop} rates={rates} />}

      {(queue.length > 0 || paused) && (
        <section className={css.queue} aria-label="Queue">
          <div className={css.queueHead}>
            <h2>Queue</h2>
            {paused && queue.length > 0 && (
              <>
                <span className={css.dim}>Paused after Stop.</span>
                <button type="button" className={css.ghostBtn} onClick={() => setPaused(false)}>
                  ▶ Resume queue
                </button>
              </>
            )}
            {queue.length > 0 && (
              <button type="button" className={css.ghostBtn} onClick={() => setQueue([])}>
                Clear queue
              </button>
            )}
          </div>
          <ol className={css.queueList}>
            {queue.map((q) => (
              <li key={q.id}>
                <span className={css.queuedTag}>queued</span>
                <strong>{q.name}</strong>
                <span className={css.cardMeta}>
                  {shortRules(q.settings)} · {formatCompact(q.settings.rounds)} / strategy · {q.settings.strategies.map((s) => STRATEGY_INFO[s].name).join(', ')}
                </span>
                <button type="button" className={css.iconBtn} aria-label={`Remove ${q.name} from queue`} onClick={() => setQueue((list) => list.filter((x) => x.id !== q.id))}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div ref={compareRef} className={css.anchor}>
        {showCompare && <ComparePanel key={selected.join(',')} exps={selectedExps} onClose={() => setCompareOpen(false)} onClear={() => { setSelected([]); setCompareOpen(false); }} />}
      </div>

      <section className={css.history} aria-label="Experiments">
        <div className={css.historyHead}>
          <h2>Experiments</h2>
          <span className={css.dim}>{total ? 'Newest first · click a row to open it · tick to compare' : ''}</span>
        </div>
        {loaded && total === 0 && !active && (
          <div className={css.empty}>
            <p>
              <strong>No experiments yet.</strong> The composer above is set up for a quick first look: flat bet, Hi-Lo counter and perfect information on 100k rounds.
            </p>
            <p className={css.dim}>
              Your open question: does perfect play gain more EV at 50% penetration than at 75%? Press <em>Run as 75% vs 50% pen pair</em> to queue both and open them side by
              side when they finish. Exact strategies are about 40× slower than counting ones, so start small and scale up.
            </p>
          </div>
        )}
        {experiments.map((e, i) => (
          <ExperimentCard
            key={e.id}
            exp={e}
            index={total - i}
            selected={selected.includes(e.id)}
            expanded={expanded.has(e.id)}
            copied={copiedId === e.id}
            actions={{
              onSelect: (on) => setSelected((s) => (on ? [...s.filter((x) => x !== e.id), e.id] : s.filter((x) => x !== e.id))),
              onToggle: () =>
                setExpanded((s) => {
                  const n = new Set(s);
                  if (n.has(e.id)) n.delete(e.id);
                  else n.add(e.id);
                  return n;
                }),
              onRerun: (newSeed) =>
                enqueue([
                  {
                    id: newId(),
                    name: `${e.name} (re-run${newSeed ? ', new seed' : ''})`,
                    note: e.note,
                    createdAt: Date.now(),
                    settings: newSeed ? { ...e.settings, seed: Math.floor(Math.random() * 1_000_000) } : e.settings,
                  },
                ]),
              onDuplicate: () => toComposer(e),
              onRename: (name) => update(e.id, { name }),
              onNote: (note) => update(e.id, { note }),
              onDelete: () => {
                setExperiments((list) => list.filter((x) => x.id !== e.id));
                setSelected((s) => s.filter((x) => x !== e.id));
              },
              onCopy: () => void copyMd(e),
              onDownload: () => download(e.name, experimentMarkdown(e)),
            }}
          />
        ))}
      </section>

      {selected.length > 0 && (
        <div className={css.compareBar} role="region" aria-label="Selection">
          <span>
            <strong>{selectedExps.length}</strong> ticked
            {selectedExps.length < 2 && <span className={css.dim}> · tick one more to compare</span>}
          </span>
          <button type="button" className={css.runBtnSm} disabled={selectedExps.length < 2} onClick={() => { setCompareOpen(true); compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
            Compare {selectedExps.length >= 2 ? selectedExps.length : ''}
          </button>
          <button type="button" className={css.ghostBtn} onClick={() => { setSelected([]); setCompareOpen(false); }}>
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
