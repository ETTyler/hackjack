'use client';

import { DEFAULT_RULES, type Rules } from '@bj/engine';
import { LIMITS } from '../../../lib/sim';
import s from './casino.module.css';

interface Props {
  rules: Rules;
  locked: boolean;
  onChange: (patch: Partial<Rules>) => void;
}

interface Item {
  key: string;
  text: string;
  /** What a click does, for the tooltip and screen readers. */
  next: string;
  apply: () => void;
  /** Rule is worse for the player than the usual alternative. */
  unfavourable?: boolean;
}

const RESPLIT_CYCLE: Rules['resplit'][] = ['none', 'four', 'unlimited'];
const RESPLIT_TEXT: Record<Rules['resplit'], string> = {
  none: 'One split only',
  four: 'Split to four hands',
  unlimited: 'Unlimited resplits',
};

/** The table's rules sign, printed on the felt. Each line is a button that switches that rule. */
export function Placard({ rules, locked, onChange }: Props) {
  const deckIdx = LIMITS.decks.indexOf(rules.decks as (typeof LIMITS.decks)[number]);
  const nextDecks = LIMITS.decks[(deckIdx + 1) % LIMITS.decks.length]!;
  const nextResplit = RESPLIT_CYCLE[(RESPLIT_CYCLE.indexOf(rules.resplit) + 1) % RESPLIT_CYCLE.length]!;
  const pens = [0.5, 0.67, 0.75, 0.8];
  const penIdx = pens.findIndex((p) => Math.round(p * 100) === Math.round(rules.penetration * 100));
  const nextPen = pens[(penIdx + 1) % pens.length]!;

  const items: Item[] = [
    {
      key: 'decks',
      text: `${rules.decks} deck${rules.decks === 1 ? '' : 's'} in the shoe`,
      next: `Change to ${nextDecks} deck${nextDecks === 1 ? '' : 's'}`,
      apply: () => onChange({ decks: nextDecks }),
    },
    {
      key: 'h17',
      text: rules.dealerHitsSoft17 ? 'Dealer hits soft 17' : 'Dealer stands on all 17s',
      next: rules.dealerHitsSoft17 ? 'Change to dealer stands on soft 17' : 'Change to dealer hits soft 17',
      apply: () => onChange({ dealerHitsSoft17: !rules.dealerHitsSoft17 }),
      unfavourable: rules.dealerHitsSoft17,
    },
    {
      key: 'payout',
      text: rules.blackjackPayout === 1.5 ? 'Blackjack pays 3 to 2' : 'Blackjack pays 6 to 5',
      next: rules.blackjackPayout === 1.5 ? 'Change to 6 to 5' : 'Change to 3 to 2',
      apply: () => onChange({ blackjackPayout: rules.blackjackPayout === 1.5 ? 1.2 : 1.5 }),
      unfavourable: rules.blackjackPayout === 1.2,
    },
    {
      key: 'das',
      text: rules.doubleAfterSplit ? 'Double after split' : 'No double after split',
      next: rules.doubleAfterSplit ? 'Disallow double after split' : 'Allow double after split',
      apply: () => onChange({ doubleAfterSplit: !rules.doubleAfterSplit }),
      unfavourable: !rules.doubleAfterSplit,
    },
    {
      key: 'resplit',
      text: RESPLIT_TEXT[rules.resplit],
      next: `Change to ${RESPLIT_TEXT[nextResplit].toLowerCase()}`,
      apply: () => onChange({ resplit: nextResplit }),
    },
    {
      key: 'rsa',
      text: rules.resplitAces ? 'Aces may be resplit' : 'No resplitting aces',
      next: rules.resplitAces ? 'Disallow resplitting aces' : 'Allow resplitting aces',
      apply: () => onChange({ resplitAces: !rules.resplitAces }),
    },
    {
      key: 'hsa',
      text: rules.hitSplitAces ? 'Split aces may be hit' : 'Split aces get one card',
      next: rules.hitSplitAces ? 'Change to one card on split aces' : 'Allow hitting split aces',
      apply: () => onChange({ hitSplitAces: !rules.hitSplitAces }),
    },
    {
      key: 'surrender',
      text: rules.surrender === 'late' ? 'Late surrender offered' : 'No surrender',
      next: rules.surrender === 'late' ? 'Remove surrender' : 'Offer late surrender',
      apply: () => onChange({ surrender: rules.surrender === 'late' ? 'none' : 'late' }),
    },
    {
      key: 'pen',
      text: `Cut card at ${Math.round(rules.penetration * 100)}%`,
      next: `Move the cut card to ${Math.round(nextPen * 100)}%`,
      apply: () => onChange({ penetration: nextPen }),
    },
  ];

  const isDefault = (Object.keys(DEFAULT_RULES) as (keyof Rules)[]).every((k) => DEFAULT_RULES[k] === rules[k]);

  return (
    <div className={s.placard}>
      <div className={s.placardInner}>
        <div className={s.placardTitle}>Table rules</div>
        <ul className={s.placardList}>
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                className={s.placardItem}
                disabled={locked}
                onClick={it.apply}
                title={locked ? 'Rules are locked while the dealer is dealing' : `${it.next} (click)`}
                aria-label={`${it.text}. ${it.next}`}
              >
                <span className={s.placardDiamond} aria-hidden>
                  ◆
                </span>
                <span>{it.text}</span>
                {it.unfavourable && <span className={s.placardNote}>costs the player</span>}
              </button>
            </li>
          ))}
        </ul>
        <div className={s.placardFoot}>
          {locked ? (
            <span>Locked while dealing</span>
          ) : (
            <>
              <span>Click a line to change it</span>
              {!isDefault && (
                <button type="button" className={s.linkBtn} onClick={() => onChange({ ...DEFAULT_RULES })}>
                  House default
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
