'use client';

import { useState } from 'react';
import { signed } from '../lib/table';
import type { TableState } from '../lib/useTable';
import { chips, explain, gradeLabel, money } from '../lib/format';

/** Count, bet suggestion, feedback on each decision, and session stats. */
export function TrainerPanel({ state }: { state: TableState }) {
  const { table, revealed, mode, showCount, grades } = state;
  const [answer, setAnswer] = useState('');
  const [check, setCheck] = useState<{ correct: boolean; actual: number; answer: number } | null>(null);
  if (!table) return null;

  const seen = table.finished ? Number.POSITIVE_INFINITY : revealed;
  const rc = table.runningCount(seen);
  const decks = table.decksLeft(seen);
  const tc = rc / decks;
  const suggestion = table.betSuggestion();
  const stats = table.stats;
  const accuracy = stats.decisions ? Math.round((100 * stats.correctDecisions) / stats.decisions) : null;

  const submitCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(answer.replace('−', '-'));
    if (!Number.isInteger(n)) return;
    const result = state.checkCount(n);
    if (result) setCheck({ ...result, answer: n });
    setAnswer('');
  };

  return (
    <aside className="panel" aria-label="Trainer">
      <div className="segmented" role="radiogroup" aria-label="Trainer mode">
        {(['coach', 'test'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={mode === m ? 'is-on' : ''}
            onClick={() => state.setMode(m)}
          >
            {m === 'coach' ? 'Coach' : 'Test'}
          </button>
        ))}
      </div>
      <p className="panel-hint">
        {mode === 'coach'
          ? 'The suggested move and bet show before you act.'
          : 'Suggestions stay hidden; each bet and move is graded after you commit.'}
      </p>

      <section className="panel-section">
        <div className="panel-head">
          <h2>Count</h2>
          <button type="button" className="link-button" onClick={() => state.setShowCount(!showCount)}>
            {showCount ? 'Hide' : 'Show'}
          </button>
        </div>
        {showCount ? (
          <dl className="stat-grid">
            <div>
              <dt>Running</dt>
              <dd>{signed(rc)}</dd>
            </div>
            <div>
              <dt>True</dt>
              <dd>{signed(tc, 1)}</dd>
            </div>
            <div>
              <dt>Decks left</dt>
              <dd>{decks}</dd>
            </div>
          </dl>
        ) : (
          <form className="count-check" onSubmit={submitCheck}>
            <label htmlFor="count-answer">Your running count</label>
            <div className="count-check-row">
              <input
                id="count-answer"
                inputMode="numeric"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="e.g. -3"
                disabled={table.inRound}
              />
              <button type="submit" className="btn btn-quiet" disabled={table.inRound || answer.trim() === ''}>
                Check
              </button>
            </div>
            {table.inRound && <p className="panel-hint">Check between rounds.</p>}
            {check && (
              <p className={check.correct ? 'feedback-good' : 'feedback-bad'}>
                {check.correct ? `✓ ${signed(check.actual)} is right` : `✗ You said ${signed(check.answer)}; it is ${signed(check.actual)}`}
              </p>
            )}
          </form>
        )}
      </section>

      {mode === 'coach' && !table.inRound && (
        <section className={`panel-section${suggestion.units > 1 ? ' raise' : ''}`}>
          <h2>Suggested bet</h2>
          <p className="big-number">{chips(suggestion.amount)}</p>
          <p className="panel-hint">
            {suggestion.units > 1
              ? `Raise: ${suggestion.units} units at true count ${signed(suggestion.trueCount, 1)}`
              : `1 unit: true count ${signed(suggestion.trueCount, 1)} is below +2`}
          </p>
        </section>
      )}

      <section className="panel-section">
        <h2>Decisions</h2>
        {grades.length === 0 ? (
          <p className="panel-hint">Your bets and moves will be checked here.</p>
        ) : (
          <ol className="grade-list">
            {grades.map((g, i) => (
              <li key={grades.length - i} className={g.correct ? 'grade-good' : 'grade-bad'}>
                <span className="grade-mark" aria-label={g.correct ? 'correct' : 'wrong'}>
                  {g.correct ? '✓' : '✗'}
                </span>
                <span>
                  {g.correct ? (
                    <strong>{gradeLabel(g, g.chosen)}</strong>
                  ) : (
                    <>
                      <strong>{gradeLabel(g, g.best)}</strong>, not {gradeLabel(g, g.chosen).toLowerCase()}
                    </>
                  )}
                  <span className="grade-reason">
                    {explain(g.reason)}
                    {g.fromCount ? ' · count' : ''}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel-section">
        <h2>Session</h2>
        <dl className="stat-list">
          <div>
            <dt>Bankroll</dt>
            <dd>{chips(table.bankroll)}</dd>
          </div>
          <div>
            <dt>Net</dt>
            <dd className={stats.net > 0 ? 'good' : stats.net < 0 ? 'bad' : ''}>{money(stats.net)}</dd>
          </div>
          <div>
            <dt>Rounds</dt>
            <dd>{stats.rounds}</dd>
          </div>
          <div>
            <dt>Decisions right</dt>
            <dd>{accuracy === null ? '–' : `${accuracy}% of ${stats.decisions}`}</dd>
          </div>
          {stats.countChecks > 0 && (
            <div>
              <dt>Count checks</dt>
              <dd>
                {stats.correctCounts} of {stats.countChecks}
              </dd>
            </div>
          )}
        </dl>
      </section>
    </aside>
  );
}
