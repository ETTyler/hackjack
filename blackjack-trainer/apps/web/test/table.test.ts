import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, HI_LO } from '@bj/engine';
import { BUY_IN, Table, estimateDecks, signed } from '../lib/table';

function playRound(table: Table, bet = 10) {
  const round = table.deal(bet);
  if (round.phase === 'insurance') table.insure(false);
  while (round.phase === 'player') table.act(table.recommendation().action);
  return table.finish();
}

describe('Table', () => {
  it('counts only the cards revealed so far, then folds the round into the shoe count', () => {
    const table = new Table(DEFAULT_RULES, 42);
    const round = table.deal(10);
    const seen = round.visibleCards;
    expect(table.runningCount(0)).toBe(0);
    expect(table.runningCount(1)).toBe(HI_LO.tag(seen[0]!.rank));
    while (round.phase !== 'settled') {
      if (round.phase === 'insurance') table.insure(false);
      else table.act(table.recommendation().action);
    }
    const all = round.visibleCards.reduce((rc, c) => rc + HI_LO.tag(c.rank), 0);
    expect(table.runningCount()).toBe(all);
    table.finish();
    expect(table.runningCount()).toBe(all);
    expect(table.inRound).toBe(false);
  });

  it('treats dealt but unseen cards as still in the shoe when estimating decks left', () => {
    const table = new Table({ ...DEFAULT_RULES, decks: 1 }, 1);
    table.deal(10);
    expect(table.decksLeft(0)).toBe(estimateDecks(52 - 1)); // the hole card is on the table, not in the shoe
  });

  it('pays the result into the bankroll and records stats', () => {
    const table = new Table(DEFAULT_RULES, 7);
    let net = 0;
    for (let i = 0; i < 50; i++) net += playRound(table)!.net;
    expect(table.bankroll).toBe(BUY_IN + net);
    expect(table.stats.rounds).toBe(50);
    expect(table.stats.correctDecisions).toBe(table.stats.decisions);
  });

  it('grades a move against the recommendation for the current count', () => {
    for (let seed = 1; seed < 200; seed++) {
      const table = new Table(DEFAULT_RULES, seed);
      const round = table.deal(10);
      if (round.phase !== 'player') continue;
      const best = table.recommendation().action;
      const other = round.availableActions().find((a) => a !== best)!;
      const grade = table.act(other);
      expect(grade).toMatchObject({ kind: 'move', chosen: other, best, correct: false });
      expect(table.stats).toMatchObject({ decisions: 1, correctDecisions: 0 });
      return;
    }
    throw new Error('no playable round found');
  });

  it('suggests the minimum bet on a fresh shoe and grades bets against the ramp', () => {
    const table = new Table(DEFAULT_RULES, 3);
    expect(table.betSuggestion()).toMatchObject({ units: 1, amount: 10 });
    expect(table.gradeBet(10).correct).toBe(true);
    expect(table.gradeBet(50)).toMatchObject({ correct: false, best: '10' });
  });

  it('shuffles after the round in which the cut card comes out', () => {
    const table = new Table({ ...DEFAULT_RULES, decks: 1, penetration: 0.5 }, 9);
    let shuffled = false;
    for (let i = 0; i < 20 && !shuffled; i++) {
      playRound(table);
      shuffled = table.justShuffled;
    }
    expect(shuffled).toBe(true);
    expect(table.runningCount()).toBe(0);
    expect(table.cardsRemaining).toBe(52);
  });

  it('keeps bankroll and stats when the rules change', () => {
    const table = new Table(DEFAULT_RULES, 5);
    playRound(table);
    const next = table.withRules({ ...DEFAULT_RULES, decks: 6 }, 6);
    expect(next.bankroll).toBe(table.bankroll);
    expect(next.stats).toEqual(table.stats);
    expect(next.shoeSize).toBe(312);
  });

  it('checks the player count between rounds', () => {
    const table = new Table(DEFAULT_RULES, 11);
    playRound(table);
    const actual = table.runningCount();
    expect(table.checkCount(actual)).toEqual({ correct: true, actual });
    expect(table.checkCount(actual + 1).correct).toBe(false);
    expect(table.stats).toMatchObject({ countChecks: 2, correctCounts: 1 });
  });

  it('is reproducible from a seed', () => {
    const a = new Table(DEFAULT_RULES, 99);
    const b = new Table(DEFAULT_RULES, 99);
    for (let i = 0; i < 10; i++) expect(playRound(a)).toEqual(playRound(b));
  });

  it('formats signed numbers without a minus zero', () => {
    expect(signed(2.345, 1)).toBe('+2.3');
    expect(signed(-1)).toBe('−1');
    expect(signed(-0.01, 1)).toBe('0.0');
  });
});
