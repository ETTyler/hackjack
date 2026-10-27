import {
  DEFAULT_RULES,
  FAB_4,
  HI_LO,
  ILLUSTRIOUS_18,
  INSURANCE_INDEX,
  RANKS,
  SUITS,
  createRng,
  deviationIndex,
  isPair,
  recommend,
  shouldTakeInsurance,
  shuffle,
  type Action,
  type Card,
  type Rank,
  type Rng,
  type Rules,
} from '@bj/engine';

const pick = <T>(rng: Rng, items: readonly T[]): T => items.at(Math.floor(rng() * items.length))!;

// ── Count down a deck ───────────────────────────────────────

/** A shuffled single deck, optionally cut short to `cards` cards. */
export function drillDeck(seed: number, cards = 52): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  return shuffle(deck, createRng(seed)).slice(0, cards);
}

export function runningCountOf(cards: readonly Card[]): number {
  return cards.reduce((rc, c) => rc + HI_LO.tag(c.rank), 0);
}

// ── True-count conversion ───────────────────────────────────

export interface TrueCountQuestion {
  runningCount: number;
  decksLeft: number;
  totalDecks: number;
  trueCount: number;
}

/**
 * A running count and a half-deck estimate of decks left, giving a true count between about −4 and +8.
 * The running count never strays further from zero than a quarter of the cards dealt, as in a real shoe.
 */
export function trueCountQuestion(rng: Rng, totalDecks = 8): TrueCountQuestion {
  const decksLeft = 0.5 * (1 + Math.floor(rng() * (totalDecks * 2 - 1)));
  const limit = Math.floor(((totalDecks - decksLeft) * 52) / 4);
  const runningCount = Math.max(-limit, Math.min(limit, Math.round((-4 + rng() * 12) * decksLeft)));
  return { runningCount, decksLeft, totalDecks, trueCount: runningCount / decksLeft };
}

/** Within half a point of the exact true count counts as right. */
export function gradeTrueCount(answer: number, q: TrueCountQuestion): boolean {
  return Math.abs(answer - q.trueCount) <= 0.5;
}

// ── Deviation flashcards ────────────────────────────────────

export interface Flashcard {
  name: string;
  kind: 'play' | 'surrender' | 'insurance';
  cards: Rank[];
  dealerUp: Rank;
  trueCount: number;
  index: number;
  rules: Rules;
  options: string[];
  answer: string;
  reason: string;
}

const TENS: readonly Rank[] = ['T', 'J', 'Q', 'K'];
const OFFSETS = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2] as const;

/** Two cards making a hard total (never a pair), or a pair of ten-value cards. */
function handFor(rng: Rng, kind: 'hard' | 'pair', value: number): Rank[] {
  if (kind === 'pair') return [pick(rng, TENS), pick(rng, TENS)];
  if (value >= 12) return [pick(rng, TENS), String(value - 10) as Rank];
  const small: Record<number, Rank[]> = { 9: ['5', '4'], 10: ['6', '4'], 11: ['6', '5'] };
  return small[value] ?? ['5', '4'];
}

function optionsFor(cards: readonly Rank[], rules: Rules): Action[] {
  const options: Action[] = ['hit', 'stand', 'double'];
  if (isPair(cards)) options.push('split');
  if (rules.surrender === 'late') options.push('surrender');
  return options;
}

/** A random Illustrious 18, Fab 4 or insurance decision at a true count near its index. */
export function flashcard(rng: Rng, h17 = false): Flashcard {
  const base: Rules = { ...DEFAULT_RULES, dealerHitsSoft17: h17 };
  const offset = pick(rng, OFFSETS);
  const roll = rng();

  if (roll < 0.08) {
    const trueCount = INSURANCE_INDEX + offset;
    const take = shouldTakeInsurance(trueCount);
    return {
      name: 'Insurance',
      kind: 'insurance',
      cards: [pick(rng, TENS), '7'],
      dealerUp: 'A',
      trueCount,
      index: INSURANCE_INDEX,
      rules: base,
      options: ['take insurance', 'no insurance'],
      answer: take ? 'take insurance' : 'no insurance',
      reason: `take insurance at true count +${INSURANCE_INDEX} or higher`,
    };
  }

  if (roll < 0.3) {
    const fab = pick(rng, FAB_4);
    const rules: Rules = { ...base, surrender: 'late' };
    const index = deviationIndex(fab, rules);
    const cards = handFor(rng, 'hard', fab.total);
    const dealerUp: Rank = fab.dealerUp === 11 ? 'A' : fab.dealerUp === 10 ? pick(rng, TENS) : (String(fab.dealerUp) as Rank);
    const trueCount = index + offset;
    const rec = recommend({ cards, dealerUp, rules, canDouble: true, canSplit: false, canSurrender: true }, trueCount);
    return { name: fab.name, kind: 'surrender', cards, dealerUp, trueCount, index, rules, options: optionsFor(cards, rules), answer: rec.action, reason: rec.reason };
  }

  const dev = pick(rng, ILLUSTRIOUS_18);
  const index = deviationIndex(dev, base);
  const cards = handFor(rng, dev.hand.kind, dev.hand.value);
  const dealerUp: Rank = dev.dealerUp === 11 ? 'A' : dev.dealerUp === 10 ? pick(rng, TENS) : (String(dev.dealerUp) as Rank);
  const trueCount = index + offset;
  const rec = recommend({ cards, dealerUp, rules: base, canDouble: true, canSplit: true, canSurrender: false }, trueCount);
  return { name: dev.name, kind: 'play', cards, dealerUp, trueCount, index, rules: base, options: optionsFor(cards, base), answer: rec.action, reason: rec.reason };
}
