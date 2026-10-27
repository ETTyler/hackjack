'use client';

import { useEffect, useRef, useState } from 'react';
import type { Card } from '@bj/engine';
import { drillDeck, runningCountOf } from '../../lib/drills';
import { signed } from '../../lib/table';
import { PlayingCard } from '../PlayingCard';

const SPEEDS = [
  { label: '1 card/s', ms: 1000 },
  { label: '2 cards/s', ms: 500 },
  { label: '3 cards/s', ms: 333 },
  { label: '4 cards/s', ms: 250 },
] as const;

type Phase = { kind: 'idle' } | { kind: 'dealing'; index: number } | { kind: 'answer' } | { kind: 'result'; answer: number };

/** Cards flash one at a time; at the end, enter the running count. A full deck always counts to 0. */
export function CountDrill() {
  const [deckSize, setDeckSize] = useState(52);
  const [speed, setSpeed] = useState(1);
  const [deck, setDeck] = useState<Card[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [answer, setAnswer] = useState('');
  const [score, setScore] = useState({ right: 0, total: 0 });
  const started = useRef(0);
  const elapsed = useRef(0);
  const ms = SPEEDS.at(speed)!.ms;

  useEffect(() => {
    if (phase.kind !== 'dealing') return;
    const timer = setTimeout(() => {
      if (phase.index + 1 < deck.length) setPhase({ kind: 'dealing', index: phase.index + 1 });
      else {
        elapsed.current = (Date.now() - started.current) / 1000;
        setPhase({ kind: 'answer' });
      }
    }, ms);
    return () => clearTimeout(timer);
  }, [phase, deck.length, ms]);

  const start = () => {
    setDeck(drillDeck(Math.floor(Math.random() * 2 ** 32), deckSize));
    setAnswer('');
    started.current = Date.now();
    setPhase({ kind: 'dealing', index: 0 });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(answer.replace('−', '-'));
    if (!Number.isInteger(n)) return;
    const right = n === runningCountOf(deck);
    setScore((s) => ({ right: s.right + (right ? 1 : 0), total: s.total + 1 }));
    setPhase({ kind: 'result', answer: n });
  };

  const actual = runningCountOf(deck);
  return (
    <div className="drill">
      <div className="drill-settings">
        <div className="field">
          <label htmlFor="cd-size">Cards</label>
          <select id="cd-size" value={deckSize} onChange={(e) => setDeckSize(Number(e.target.value))} disabled={phase.kind === 'dealing'}>
            <option value={52}>Full deck (52)</option>
            <option value={26}>Half deck (26)</option>
            <option value={13}>13 cards</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="cd-speed">Speed</label>
          <select id="cd-speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={phase.kind === 'dealing'}>
            {SPEEDS.map((s, i) => (
              <option key={s.label} value={i}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <p className="drill-score">
          {score.total > 0 && `${score.right} of ${score.total} right`}
        </p>
      </div>

      <div className="drill-stage">
        {phase.kind === 'idle' && (
          <div className="drill-prompt">
            <p>Keep the Hi-Lo running count as the cards flash past: +1 for 2–6, 0 for 7–9, −1 for 10s and aces.</p>
            <button type="button" className="btn btn-primary" onClick={start}>
              Start
            </button>
          </div>
        )}
        {phase.kind === 'dealing' && (
          <div className="drill-flash">
            <PlayingCard key={phase.index} card={deck.at(phase.index)!} size="lg" />
            <progress max={deck.length} value={phase.index + 1} aria-label="Cards dealt" />
            <p className="panel-hint">
              Card {phase.index + 1} of {deck.length}
            </p>
          </div>
        )}
        {phase.kind === 'answer' && (
          <form className="drill-prompt" onSubmit={submit}>
            <label htmlFor="cd-answer">What is the running count?</label>
            <div className="count-check-row">
              <input id="cd-answer" inputMode="numeric" autoFocus value={answer} onChange={(e) => setAnswer(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={answer.trim() === ''}>
                Check
              </button>
            </div>
          </form>
        )}
        {phase.kind === 'result' && (
          <div className="drill-prompt">
            <p className={phase.answer === actual ? 'feedback-good big-feedback' : 'feedback-bad big-feedback'}>
              {phase.answer === actual ? `✓ ${signed(actual)} is right` : `✗ You said ${signed(phase.answer)}; it was ${signed(actual)}`}
            </p>
            <p className="panel-hint">
              {deck.length} cards in {elapsed.current.toFixed(0)} seconds.
              {deck.length === 52 && ' A full deck always ends at 0: Hi-Lo is a balanced count.'}
            </p>
            <button type="button" className="btn btn-primary" onClick={start}>
              Go again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
