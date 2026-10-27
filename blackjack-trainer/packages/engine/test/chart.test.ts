import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, basicStrategy, evaluate, isPair, type Action, type Rank, type Rules } from '../src';

/**
 * Published 4–8 deck basic strategy, written out cell by cell independently of src/strategy/basic.ts.
 * Source: Wizard of Odds, "4-Deck to 8-Deck Blackjack Strategy" (wizardofodds.com/games/blackjack/strategy/4-decks/),
 * S17 chart plus its listed H17 changes.
 *
 * Columns are dealer upcards 2 3 4 5 6 7 8 9 T A. Codes:
 *   H hit · S stand · D double else hit · Ds double else stand · P split
 *   Ph split if DAS else hit · Rh / Rs / Rp surrender if allowed, else hit / stand / split
 */
type Code = 'H' | 'S' | 'D' | 'Ds' | 'P' | 'Ph' | 'Rh' | 'Rs' | 'Rp';
type Row = readonly [Code, Code, Code, Code, Code, Code, Code, Code, Code, Code];

const UPCARDS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'A'];

const row = (s: string): Row => {
  const codes = s.trim().split(/\s+/) as Code[];
  if (codes.length !== 10) throw new Error(`chart row needs 10 cells: ${s}`);
  return codes as unknown as Row;
};

interface Chart {
  hard: Record<number, Row>;
  soft: Record<number, Row>;
  pairs: Partial<Record<Rank, Row>>;
}

const ALL_H = row('H  H  H  H  H  H  H  H  H  H');
const ALL_S = row('S  S  S  S  S  S  S  S  S  S');

const S17: Chart = {
  hard: {
    4: ALL_H, // 2,2 when it can't be split
    5: ALL_H, 6: ALL_H, 7: ALL_H, 8: ALL_H,
    9:  row('H  D  D  D  D  H  H  H  H  H'),
    10: row('D  D  D  D  D  D  D  D  H  H'),
    11: row('D  D  D  D  D  D  D  D  D  H'),
    12: row('H  H  S  S  S  H  H  H  H  H'),
    13: row('S  S  S  S  S  H  H  H  H  H'),
    14: row('S  S  S  S  S  H  H  H  H  H'),
    15: row('S  S  S  S  S  H  H  H  Rh H'),
    16: row('S  S  S  S  S  H  H  Rh Rh Rh'),
    17: ALL_S, 18: ALL_S, 19: ALL_S, 20: ALL_S, 21: ALL_S,
  },
  soft: {
    12: ALL_H, // A,A when it can't be split
    13: row('H  H  H  D  D  H  H  H  H  H'),
    14: row('H  H  H  D  D  H  H  H  H  H'),
    15: row('H  H  D  D  D  H  H  H  H  H'),
    16: row('H  H  D  D  D  H  H  H  H  H'),
    17: row('H  D  D  D  D  H  H  H  H  H'),
    18: row('S  Ds Ds Ds Ds S  S  H  H  H'),
    19: ALL_S, 20: ALL_S, 21: ALL_S,
  },
  pairs: {
    A: row('P  P  P  P  P  P  P  P  P  P'),
    T: ALL_S,
    '9': row('P  P  P  P  P  S  P  P  S  S'),
    '8': row('P  P  P  P  P  P  P  P  P  P'),
    '7': row('P  P  P  P  P  P  H  H  H  H'),
    '6': row('Ph P  P  P  P  H  H  H  H  H'),
    '5': row('D  D  D  D  D  D  D  D  H  H'),
    '4': row('H  H  H  Ph Ph H  H  H  H  H'),
    '3': row('Ph Ph P  P  P  P  H  H  H  H'),
    '2': row('Ph Ph P  P  P  P  H  H  H  H'),
  },
};

/** H17 differs only in: double 11 vs A, surrender 15 / 17 / 8,8 vs A, double soft 18 vs 2 and soft 19 vs 6. */
const H17: Chart = {
  hard: {
    ...S17.hard,
    11: row('D  D  D  D  D  D  D  D  D  D'),
    15: row('S  S  S  S  S  H  H  H  Rh Rh'),
    17: row('S  S  S  S  S  S  S  S  S  Rs'),
  },
  soft: {
    ...S17.soft,
    18: row('Ds Ds Ds Ds Ds S  S  H  H  H'),
    19: row('S  S  S  S  Ds S  S  S  S  S'),
  },
  pairs: {
    ...S17.pairs,
    '8': row('P  P  P  P  P  P  P  P  P  Rp'),
  },
};

interface Situation {
  rules: Rules;
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

function resolve(code: Code, s: Situation): Action {
  const surrender = s.canSurrender && s.rules.surrender === 'late';
  switch (code) {
    case 'H': return 'hit';
    case 'S': return 'stand';
    case 'D': return s.canDouble ? 'double' : 'hit';
    case 'Ds': return s.canDouble ? 'double' : 'stand';
    case 'P': return 'split';
    case 'Ph': return s.rules.doubleAfterSplit ? 'split' : 'hit';
    case 'Rh': return surrender ? 'surrender' : 'hit';
    case 'Rs': return surrender ? 'surrender' : 'stand';
    case 'Rp': return surrender ? 'surrender' : 'split';
  }
}

/** Chart row for a hand: the pair row when it can be split, otherwise its hard or soft total. */
function chartRow(chart: Chart, cards: readonly Rank[], canSplit: boolean): { name: string; row: Row } {
  if (canSplit && isPair(cards)) {
    const key: Rank = ['J', 'Q', 'K'].includes(cards[0]!) ? 'T' : cards[0]!;
    return { name: `pair ${key},${key}`, row: chart.pairs[key]! };
  }
  const { total, soft } = evaluate(cards);
  const r = (soft ? chart.soft : chart.hard)[total];
  if (!r) throw new Error(`no chart row for ${soft ? 'soft' : 'hard'} ${total}`);
  return { name: `${soft ? 'soft' : 'hard'} ${total}`, row: r };
}

// Ten-value cards behave identically; T stands in for J, Q, K except in the explicit face-card check below.
const CARD_RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T'];

function hands(size: number): Rank[][] {
  if (size === 0) return [[]];
  const out: Rank[][] = [];
  for (const rest of hands(size - 1)) {
    for (const r of CARD_RANKS) {
      // Non-decreasing order so each combination appears once.
      if (rest.length && CARD_RANKS.indexOf(r) < CARD_RANKS.indexOf(rest[rest.length - 1]!)) continue;
      out.push([...rest, r]);
    }
  }
  return out;
}

const TWO_CARD = hands(2).filter((h) => evaluate(h).total < 21); // naturals are never played
const THREE_CARD = hands(3).filter((h) => evaluate(h).total <= 21);

const VARIANTS: { name: string; chart: Chart; rules: Rules }[] = [];
for (const h17 of [false, true]) {
  for (const das of [true, false]) {
    for (const surrender of ['none', 'late'] as const) {
      VARIANTS.push({
        name: `${h17 ? 'H17' : 'S17'}, ${das ? 'DAS' : 'no DAS'}, ${surrender === 'late' ? 'late surrender' : 'no surrender'}`,
        chart: h17 ? H17 : S17,
        rules: { ...DEFAULT_RULES, dealerHitsSoft17: h17, doubleAfterSplit: das, surrender },
      });
    }
  }
}

/** Every mismatch between engine and chart, as readable strings, so a failure lists all wrong cells at once. */
function mismatches(chart: Chart, cardSets: Rank[][], base: Omit<Situation, 'canSplit'>, canSplit: boolean): string[] {
  const out: string[] = [];
  for (const cards of cardSets) {
    for (const [col, up] of UPCARDS.entries()) {
      const situation = { ...base, canSplit };
      const { name, row: r } = chartRow(chart, cards, canSplit);
      const expected = resolve(r[col]!, situation);
      const actual = basicStrategy({ cards, dealerUp: up, ...situation }).action;
      if (actual !== expected) {
        out.push(`${cards.join(',')} (${name}) vs ${up}: chart ${r[col]} → ${expected}, engine ${actual}`);
      }
    }
  }
  return out;
}

describe('basic strategy matches the published 4–8 deck charts in every cell', () => {
  for (const { name, chart, rules } of VARIANTS) {
    describe(name, () => {
      it('two-card hands as first decision (pairs split, double and surrender available)', () => {
        expect(mismatches(chart, TWO_CARD, { rules, canDouble: true, canSurrender: true }, true)).toEqual([]);
      });
      it('two-card hands after a split (no surrender; double only with DAS)', () => {
        const base = { rules, canDouble: rules.doubleAfterSplit, canSurrender: false };
        expect(mismatches(chart, TWO_CARD, base, true)).toEqual([]);
      });
      it('pairs that can no longer be split play as their total', () => {
        const pairs = TWO_CARD.filter((h) => isPair(h));
        expect(mismatches(chart, pairs, { rules, canDouble: true, canSurrender: false }, false)).toEqual([]);
      });
      it('three-card hands (no double, split or surrender)', () => {
        expect(mismatches(chart, THREE_CARD, { rules, canDouble: false, canSurrender: false }, false)).toEqual([]);
      });
    });
  }

  it('covers every row of both charts', () => {
    const seen = new Set<string>();
    for (const cards of [...TWO_CARD, ...THREE_CARD]) {
      seen.add(chartRow(S17, cards, isPair(cards)).name);
      seen.add(chartRow(S17, cards, false).name);
    }
    for (let t = 4; t <= 21; t++) expect(seen).toContain(`hard ${t}`);
    for (let t = 12; t <= 21; t++) expect(seen).toContain(`soft ${t}`);
    for (const p of ['A', 'T', '9', '8', '7', '6', '5', '4', '3', '2']) expect(seen).toContain(`pair ${p},${p}`);
  });

  it('treats face cards exactly like tens', () => {
    for (const { rules } of VARIANTS) {
      for (const up of ['J', 'Q', 'K'] as const) {
        for (const cards of TWO_CARD) {
          const ctx = { cards, rules, canDouble: true, canSplit: true, canSurrender: true };
          expect(basicStrategy({ ...ctx, dealerUp: up }).action).toBe(basicStrategy({ ...ctx, dealerUp: 'T' }).action);
        }
      }
      for (const pair of [['K', 'Q'], ['J', 'J'], ['T', 'K']] as Rank[][]) {
        expect(basicStrategy({ cards: pair, dealerUp: '6', rules, canDouble: true, canSplit: true, canSurrender: true }).action).toBe('stand');
      }
    }
  });
});
