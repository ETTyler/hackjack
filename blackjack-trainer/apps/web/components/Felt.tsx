import { isNatural, type Card } from '@bj/engine';
import { TRAY, type Denomination } from '../lib/chips';
import { UNIT, type Table } from '../lib/table';
import { OUTCOME_LABEL, chips as formatChips, money, tableLine, totalLabel } from '../lib/format';
import { ChipStack } from './ChipStack';
import { PlayingCard } from './PlayingCard';

export interface Betting {
  chips: readonly Denomination[];
  onAdd: (chip: Denomination) => void;
  onRemove: () => void;
}

interface Props {
  table: Table;
  revealed: number;
  dealing: boolean;
  betting: Betting;
}

const units = (amount: number) => {
  const u = amount / UNIT;
  return `${Number.isInteger(u) ? u : u.toFixed(1)} unit${u === 1 ? '' : 's'}`;
};

/** The felt: dealer on top, the player's hands below, then the betting circle and the chip tray. */
export function Felt({ table, revealed, dealing, betting }: Props) {
  const round = table.round;
  const shown = new Set<Card>(round ? (table.finished ? round.visibleCards : round.visibleCards.slice(0, revealed)) : []);
  const settled = round?.phase === 'settled';
  const pending = betting.chips.reduce((sum, c) => sum + c, 0);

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
      <div className="felt-row felt-row-dealer">
        <div className="seat-label">Dealer</div>
        <div className="hand">
          <div className="hand-cards">
            {dealer.map((d) => (
              <PlayingCard key={d.key} faceDown={d.faceDown} {...(d.card ? { card: d.card } : {})} />
            ))}
            {!round && <div className="card-slot" aria-hidden="true" />}
          </div>
          <div className="hand-meta">
            {dealerUp.length > 0 && <span className="total-badge">{totalLabel(dealerUp, dealerNatural)}</span>}
          </div>
        </div>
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
                  <span className="hand-chips" title={`Bet ${formatChips(hand.bet)}`}>
                    <ChipStack
                      amount={hand.bet}
                      size="sm"
                      caption={formatChips(hand.bet)}
                      motion={result && result.net < 0 ? 'sweep' : 'none'}
                    />
                    {result && result.net > 0 && <ChipStack amount={result.net} size="sm" caption={`+${formatChips(result.net)}`} motion="pay" />}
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

      <div className={`bet-area${table.inRound ? ' bet-area-locked' : ''}`}>
        {!table.inRound && (
          <div className="bet-spot">
            <button
              type="button"
              className="bet-circle"
              onClick={betting.onRemove}
              disabled={betting.chips.length === 0}
              aria-label={betting.chips.length ? 'Take back the last chip' : 'Betting circle, empty'}
            >
              {betting.chips.length > 0 && <ChipStack chips={betting.chips} motion="live" />}
            </button>
            <p className="bet-caption">
              {pending > 0 ? `${units(pending)} · ${formatChips(pending)}` : 'Place a bet'}
            </p>
          </div>
        )}
        <div className="chip-tray" role="group" aria-label="Chip tray: add a chip to your bet">
          {TRAY.map((d) => (
            <button key={d} type="button" className={`tray-chip chip-${d}`} disabled={table.inRound} onClick={() => betting.onAdd(d)}>
              {d}
            </button>
          ))}
        </div>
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
