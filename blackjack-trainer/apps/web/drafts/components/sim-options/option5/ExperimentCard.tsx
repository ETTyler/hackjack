'use client';

import { useState } from 'react';
import { formatCompact, formatDuration, formatSigned, STRATEGY_COLOR, STRATEGY_INFO } from '../../../lib/sim';
import { ConvergenceChart } from './ConvergenceChart';
import { StatsTable } from './StatsTable';
import { settingRows, shortRules, type Experiment } from './store';
import css from './notebook.module.css';

export interface CardActions {
  onSelect: (on: boolean) => void;
  onToggle: () => void;
  onRerun: (newSeed: boolean) => void;
  onDuplicate: () => void;
  onRename: (name: string) => void;
  onNote: (note: string) => void;
  onDelete: () => void;
  onCopy: () => void;
  onDownload: () => void;
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ExperimentCard({ exp, index, selected, expanded, copied, actions }: { exp: Experiment; index: number; selected: boolean; expanded: boolean; copied: boolean; actions: CardActions }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(exp.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const noSessions = exp.results.some((r) => r.stats.sessions === 0);

  const commitName = () => {
    setEditing(false);
    const n = name.trim();
    if (n && n !== exp.name) actions.onRename(n);
    else setName(exp.name);
  };

  return (
    <article className={`${css.card} ${selected ? css.cardSelected : ''}`}>
      <div className={css.summary}>
        <label className={css.pick} title="Tick two or more to compare">
          <input type="checkbox" checked={selected} onChange={(e) => actions.onSelect(e.target.checked)} aria-label={`Compare ${exp.name}`} />
        </label>
        <button type="button" className={css.summaryMain} onClick={actions.onToggle} aria-expanded={expanded}>
          <span className={css.expNo}>#{index}</span>
          <span className={css.summaryText}>
            <span className={css.summaryName}>
              {exp.name}
              {exp.status !== 'done' && <span className={exp.status === 'error' ? css.errTag : css.queuedTag}>{exp.status === 'error' ? 'error' : 'stopped early'}</span>}
            </span>
            <span className={css.cardMeta}>
              {when(exp.finishedAt)} · {shortRules(exp.settings)} · {formatCompact(exp.settings.rounds)} / strategy · seed {exp.settings.seed} · {formatDuration(exp.seconds)}
            </span>
          </span>
          <span className={css.headline}>
            {exp.results.map((r) => (
              <span key={r.strategy} className={css.headItem} title={`${STRATEGY_INFO[r.strategy].name}: edge ${formatSigned(r.stats.edgePct)}% ± ${r.stats.edgeSePct.toFixed(3)}, EV/100 ${formatSigned(r.stats.evPer100, 2)}`}>
                <span className={css.swatch} style={{ background: STRATEGY_COLOR[r.strategy] }} aria-hidden />
                <span className={css.headName}>{STRATEGY_INFO[r.strategy].name}</span>
                <strong className={r.stats.edgePct >= 0 ? css.pos : css.neg}>{formatSigned(r.stats.edgePct)}%</strong>
                <span className={css.dim}>±{r.stats.edgeSePct.toFixed(2)}</span>
                {r.partial && <span className={css.dim}>*</span>}
              </span>
            ))}
            {!exp.results.length && <span className={css.dim}>No results</span>}
          </span>
          <span className={css.chev} aria-hidden>
            {expanded ? '▴' : '▾'}
          </span>
        </button>
      </div>

      {expanded && (
        <div className={css.detail}>
          <div className={css.detailHead}>
            {editing ? (
              <input
                className={css.renameInput}
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitName();
                  if (e.key === 'Escape') {
                    setName(exp.name);
                    setEditing(false);
                  }
                }}
                aria-label="Experiment name"
              />
            ) : null}
            <div className={css.actions}>
              <button type="button" onClick={() => actions.onRerun(false)} title="Run again with exactly these settings (same seed gives identical numbers)">
                ↻ Re-run
              </button>
              <button type="button" onClick={() => actions.onRerun(true)} title="Run again with a new random seed: an independent check">
                ↻ Re-run, new seed
              </button>
              <button type="button" onClick={actions.onDuplicate} title="Copy these settings into the composer to change them">
                ⧉ Duplicate to composer
              </button>
              <button type="button" onClick={() => setEditing(true)}>✎ Rename</button>
              <button type="button" onClick={actions.onCopy} title="Copy a Markdown report to the clipboard">
                {copied ? '✓ Copied' : 'Copy Markdown'}
              </button>
              <button type="button" onClick={actions.onDownload}>↓ .md</button>
              {confirmDelete ? (
                <span className={css.confirm}>
                  Delete?
                  <button type="button" className={css.danger} onClick={actions.onDelete}>
                    Yes, delete
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className={css.dangerQuiet} onClick={() => setConfirmDelete(true)}>
                  🗑 Delete
                </button>
              )}
            </div>
          </div>

          <NoteEditor note={exp.note} onSave={actions.onNote} />
          {exp.error && <p className={css.callout}>Error: {exp.error}</p>}

          <StatsTable rows={exp.results.map((r) => ({ strategy: r.strategy, stats: r.stats, partial: r.partial }))} caption="Final results" />
          {(exp.results.some((r) => r.partial) || noSessions) && (
            <p className={css.footnote}>
              {exp.results.some((r) => r.partial) && '* Stopped part-way: figures from the rounds played before Stop. '}
              {noSessions && '— Session figures need at least one full session (rounds ≥ session length).'}
            </p>
          )}

          <div className={css.detailGrid}>
            <ConvergenceChart
              series={exp.results.map((r) => ({ strategy: r.strategy, points: r.history }))}
              xMax={exp.settings.rounds}
              title="Convergence"
            />
            <dl className={css.settingsList}>
              {settingRows(exp.settings).map((row) => (
                <div key={row.key}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
              {exp.model && (
                <div>
                  <dt>Edge model</dt>
                  <dd>
                    {exp.model.fittedHere ? 'Fitted in this run' : exp.model.source === 'bundled' ? 'Bundled (CLI fit)' : 'Browser fit'}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </article>
  );
}

function NoteEditor({ note, onSave }: { note: string; onSave: (n: string) => void }) {
  const [text, setText] = useState(note);
  return (
    <textarea
      className={css.noteEdit}
      value={text}
      placeholder="Add a note: what did you learn?"
      rows={Math.min(5, Math.max(1, text.split('\n').length))}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== note && onSave(text)}
      aria-label="Note"
    />
  );
}
