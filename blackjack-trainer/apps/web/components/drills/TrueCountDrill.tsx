'use client';

import { useMemo, useState } from 'react';
import { createRng } from '@bj/engine';
import { gradeTrueCount, trueCountQuestion, type TrueCountQuestion } from '../../lib/drills';
import { signed } from '../../lib/table';

/** Running count and a discard-tray estimate in, true count out. Within half a point counts as right. */
export function TrueCountDrill() {
  const rng = useMemo(() => createRng(Math.floor(Math.random() * 2 ** 32)), []);
  const [question, setQuestion] = useState<TrueCountQuestion>(() => trueCountQuestion(rng));
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<{ answer: number; right: boolean } | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0, streak: 0 });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (result) {
      setQuestion(trueCountQuestion(rng));
      setResult(null);
      setAnswer('');
      return;
    }
    const n = Number(answer.replace('−', '-'));
    if (answer.trim() === '' || Number.isNaN(n)) return;
    const right = gradeTrueCount(n, question);
    setResult({ answer: n, right });
    setScore((s) => ({ right: s.right + (right ? 1 : 0), total: s.total + 1, streak: right ? s.streak + 1 : 0 }));
  };

  const dealtShare = 1 - question.decksLeft / question.totalDecks;
  return (
    <div className="drill">
      <div className="drill-settings">
        <p className="panel-hint">8-deck shoe. True count = running count ÷ decks left.</p>
        <p className="drill-score">
          {score.total > 0 && `${score.right} of ${score.total} right · streak ${score.streak}`}
        </p>
      </div>
      <form className="drill-stage" onSubmit={submit}>
        <dl className="stat-grid stat-grid-large">
          <div>
            <dt>Running count</dt>
            <dd>{signed(question.runningCount)}</dd>
          </div>
          <div>
            <dt>Decks left</dt>
            <dd>{question.decksLeft}</dd>
          </div>
        </dl>
        <div className="tray" aria-label={`Discard tray: ${question.totalDecks - question.decksLeft} of ${question.totalDecks} decks dealt`}>
          <div className="tray-fill" style={{ width: `${dealtShare * 100}%` }} />
          <span className="tray-label">discard tray</span>
        </div>
        <label htmlFor="tc-answer">True count?</label>
        <div className="count-check-row">
          <input
            id="tc-answer"
            inputMode="decimal"
            autoFocus
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={result !== null}
          />
          <button type="submit" className="btn btn-primary">
            {result ? 'Next' : 'Check'}
          </button>
        </div>
        {result && (
          <p className={result.right ? 'feedback-good big-feedback' : 'feedback-bad big-feedback'}>
            {result.right ? '✓' : '✗'} {signed(question.runningCount)} ÷ {question.decksLeft} = {signed(question.trueCount, 2)}
            <span className="panel-hint">
              {' '}
              The bet ramp rounds down to {signed(Math.floor(question.trueCount))}; index plays compare the exact figure.
            </span>
          </p>
        )}
      </form>
    </div>
  );
}
