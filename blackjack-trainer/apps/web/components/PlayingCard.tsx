import type { Card } from '@bj/engine';
import { SUIT_SYMBOL, cardLabel, rankLabel } from '../lib/format';
import { cardCode } from '../lib/labels';

export function PlayingCard({ card, faceDown = false, size = 'md' }: { card?: Card; faceDown?: boolean; size?: 'md' | 'lg' }) {
  if (faceDown || !card) return <div className={`card card-${size} card-back`} role="img" aria-label="Face-down card" />;
  const red = card.suit === 'h' || card.suit === 'd';
  const rank = rankLabel(card.rank);
  const suit = SUIT_SYMBOL[card.suit];
  return (
    <div className={`card card-${size}${red ? ' card-red' : ''}`} role="img" aria-label={cardLabel(card)} data-card={cardCode(card)}>
      <span className="card-corner">
        {rank}
        <br />
        {suit}
      </span>
      <span className="card-pip">{suit}</span>
      <span className="card-corner card-corner-end">
        {rank}
        <br />
        {suit}
      </span>
    </div>
  );
}
