'use client';

import { useMemo, useState } from 'react';
import { createRng, type Action, type Card } from '@bj/engine';
import { flashcard, type Flashcard } from '../../lib/drills';
import { signed } from '../../lib/table';
import { ACTION_LABEL } from '../../lib/format';
import { PlayingCard } from '../PlayingCard';

const SUITS = ['s', 'h', 'c', 'd'] as const;
const asCards = (card: Flashcard): { player: Card[]; dealer: Card } => ({
  player: card.cards.map((rank, i) => ({ rank, suit: SUITS.at(i % 4)! })),
  dealer: { rank: card.dealerUp, suit: 'd' },
});
const optionLabel = (o: string) => (o in ACTION_LABEL ? ACTION_LABEL[o as Action] : o.charAt(0).toUpperCase() + o.slice(1));

/** Illustrious 18, Fab 4 and insurance decisions at counts on both sides of each index. */
export function FlashcardDrill() {
  const rng = useMemo(() => createRng(Math.floor(Math.random() * 2 ** 32)), []);
  const [h17, setH17] = useState(false);
  const [card, setCard] = useState<Flashcard>(() => flashcard(rng, false));
  const [chosen, setChosen] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const next = (useH17 = h17) => {
    setCard(flashcard(rng, useH17));
    setChosen(null);
  };
  const choose = (option: string) => {
    if (chosen) return;
    setChosen(option);
    setScore((s) => ({ right: s.right + (option === card.answer ? 1 : 0), total: s.total + 1 }));
  };

  const { player, dealer } = asCards(card);
  const tags = [card.rules.dealerHitsSoft17 ? 'H17' : 'S17', card.rules.surrender === 'late' ? 'late surrender' : null].filter(Boolean);
  return (
    <div className="drill">
      <div className="drill-settings">
        <div className="segmented" role="radiogroup" aria-label="Dealer soft 17 rule">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={h17 === v}
              className={h17 === v ? 'is-on' : ''}
              onClick={() => {
                setH17(v);
                next(v);
              }}
            >
              {v ? 'Dealer hits soft 17' : 'Dealer stands on soft 17'}
            </button>
          ))}
        </div>
        <p className="drill-score">{score.total > 0 && `${score.right} of ${score.total} right`}</p>
      </div>

      <div className="drill-stage flashcard">
        <div className="flashcard-meta">
          <span className="tag tag-count">True count {signed(card.trueCount, 1)}</span>
          {tags.map((t) => (
            <span key={t} className="tag tag-basic">
              {t}
            </span>
          ))}
        </div>
        <div className="flashcard-hands">
          <div>
            <p className="seat-label">Dealer</p>
            <div className="hand-cards">
              <PlayingCard card={dealer} />
              <PlayingCard faceDown />
            </div>
          </div>
          <div>
            <p className="seat-label">You</p>
            <div className="hand-cards">
              {player.map((c, i) => (
                <PlayingCard key={i} card={c} />
              ))}
            </div>
          </div>
        </div>
        <p className="flashcard-question">{card.kind === 'insurance' ? 'Dealer shows an ace. Insurance?' : "What's the play?"}</p>
        <div className="action-row">
          {card.options.map((o) => {
            const state = chosen === null ? '' : o === card.answer ? ' btn-right' : o === chosen ? ' btn-wrong' : '';
            return (
              <button key={o} type="button" className={`btn${state}`} disabled={chosen !== null} onClick={() => choose(o)}>
                {optionLabel(o)}
              </button>
            );
          })}
        </div>
        {chosen && (
          <div className="flashcard-answer">
            <p className={chosen === card.answer ? 'feedback-good big-feedback' : 'feedback-bad big-feedback'}>
              {chosen === card.answer ? '✓ Right' : `✗ ${optionLabel(card.answer)}`}: {card.name}, index {signed(card.index)}
            </p>
            <p className="panel-hint">{card.reason}</p>
            <button type="button" className="btn btn-primary" autoFocus onClick={() => next()}>
              Next card
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
