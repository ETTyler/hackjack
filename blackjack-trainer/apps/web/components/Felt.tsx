import { isNatural, type Card } from '@bj/engine';
import type { Table } from '../lib/table';
import { OUTCOME_LABEL, money, tableLine, totalLabel } from '../lib/format';
import { PlayingCard } from './PlayingCard';

interface Props {
  table: Table;
  revealed: number;
  dealing: boolean;
}

/** The felt: dealer on top, the player's hands below, cards appearing as the dealer turns them. */
export function Felt({ table, revealed, dealing }: Props) {
  const round = table.round;
  const shown = new Set<Card>(round ? (table.finished ? round.visibleCards : round.visibleCards.slice(0, revealed)) : []);
  const settled = round?.phase === 'settled';

  // Dealer: face-up cards as they are revealed; the hole card face down until it is turned.
  const dealer: { card?: Card; faceDown: boolean; key: string }[] = [];
  if (round) {
    round.dealerCards.forEach((card, i) => {
      if (shown.has(card)) dealer.push({ card, faceDown: false, key: `d${i}` });
      else if (i === 1) dealer.push({ faceDown: true, key: 'hole' });
    });
    if (!settled && (table.finished || revealed >= 3)) dealer.push({ faceDown: true, key: 'hole' });
  }
  const dealerUp = dealer.filter((d) => !d.faceDown).map((d) => d.card!);
  const dealerNatural = Boolean(settled && round?.result.dealer.blackjack && dealerUp.length === 2);

  return (
    <section className="felt" aria-label="Blackjack table">
      <div className="felt-row">
        <div className="seat-label">Dealer</div>
        <div className="hand-cards">
          {dealer.map((d) => (
            <PlayingCard key={d.key} faceDown={d.faceDown} {...(d.card ? { card: d.card } : {})} />
          ))}
          {!round && <div className="card-slot" aria-hidden="true" />}
        </div>
        {dealerUp.length > 0 && <div className="total-badge">{totalLabel(dealerUp, dealerNatural)}</div>}
      </div>

      <div className="felt-center">
        <p className="felt-rules">{tableLine(table.rules)}</p>
        <p className="felt-message" aria-live="polite">
          {message(table, dealing)}
        </p>
      </div>

      <div className="felt-row felt-row-player">
        <div className="player-hands">
          {(round ? round.hands : [null]).map((hand, i) => {
            if (!hand) {
              return (
                <div className="hand" key="empty">
                  <div className="hand-cards">
                    <div className="card-slot" aria-hidden="true" />
                  </div>
                </div>
              );
            }
            const cards = hand.cards.filter((c) => shown.has(c));
            const natural = !hand.fromSplit && cards.length === 2 && isNatural(cards.map((c) => c.rank));
            const active = round!.phase === 'player' && !dealing && i === round!.activeHandIndex && round!.hands.length > 1;
            const result = table.finished && settled ? round!.result.hands[i] : undefined;
            return (
              <div className={`hand${active ? ' hand-active' : ''}`} key={i}>
                <div className="hand-cards">
                  {cards.map((card, j) => (
                    <PlayingCard key={j} card={card} />
                  ))}
                </div>
                <div className="hand-meta">
                  {cards.length > 0 && <span className="total-badge">{totalLabel(cards, natural)}</span>}
                  <span className="bet-chip" title="Bet on this hand">
                    {hand.bet}
                  </span>
                  {result && (
                    <span className={`outcome outcome-${result.net > 0 ? 'win' : result.net < 0 ? 'lose' : 'push'}`}>
                      {OUTCOME_LABEL[result.outcome]} {result.net !== 0 && money(result.net)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="seat-label">You</div>
      </div>
    </section>
  );
}

function message(table: Table, dealing: boolean): string {
  const round = table.round;
  if (!round || (table.finished && !round)) return 'Place your bet';
  if (table.finished) {
    const net = round.result.net;
    const head = net > 0 ? `You win ${money(net)}` : net < 0 ? `You lose ${money(net).slice(1)}` : 'Push';
    return table.justShuffled ? `${head} · Cut card reached: new shoe` : head;
  }
  if (dealing) return '';
  if (round.phase === 'insurance') return 'Insurance?';
  if (round.phase === 'player' && round.hands.length > 1) return `Hand ${round.activeHandIndex + 1} of ${round.hands.length}`;
  return '';
}
