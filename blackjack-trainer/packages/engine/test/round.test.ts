import { describe, expect, it } from 'vitest';
import { Round, Shoe, createRng, dealerShouldHit, recommend, type Card } from '../src';
import { rules, stacked } from './helpers';

const ranks = (cards: readonly Card[]) => cards.map((c) => c.rank);
const handRanks = (round: Round, i: number) => ranks(round.hands[i]!.cards);

describe('round: dealing', () => {
  it('deals player, dealer up, player, dealer hole and hides the hole card', () => {
    const deck = stacked('5', '9', '7', 'T');
    const round = new Round(deck, rules(), 10);
    expect(round.phase).toBe('player');
    expect(handRanks(round, 0)).toEqual(['5', '7']);
    expect(ranks(round.dealerCards)).toEqual(['9']);
    expect(ranks(round.visibleCards)).toEqual(['5', '9', '7']);

    round.act('stand');
    expect(round.phase).toBe('settled');
    expect(ranks(round.dealerCards)).toEqual(['9', 'T']);
    expect(ranks(round.visibleCards)).toEqual(['5', '9', '7', 'T']);
    expect(deck.remaining).toBe(0);
  });

  it('settles a player natural at once without the dealer drawing', () => {
    const round = new Round(stacked('A', '9', 'K', '7'), rules(), 10); // dealer 16 would hit
    expect(round.phase).toBe('settled');
    expect(round.result.hands[0]).toMatchObject({ outcome: 'blackjack', net: 15 });
    expect(round.result.dealer.total).toBe(16);
  });

  it('rejects bad bets and out-of-phase calls', () => {
    expect(() => new Round(stacked('5', '9', '7', 'T'), rules(), 0)).toThrow();
    const round = new Round(stacked('5', '9', '7', 'T'), rules(), 10);
    expect(() => round.result).toThrow();
    expect(() => round.insure(true)).toThrow();
    expect(() => round.act('split')).toThrow();
    round.act('stand');
    expect(() => round.act('hit')).toThrow();
    expect(round.availableActions()).toEqual([]);
  });

  it('is reproducible from a seeded shoe', () => {
    const play = () => {
      const round = new Round(new Shoe(8, 0.75, createRng(99)), rules(), 10);
      if (round.phase === 'insurance') round.insure(false);
      while (round.phase === 'player') round.act(recommend(round.decisionContext()).action);
      return { cards: round.visibleCards, result: round.result };
    };
    expect(play()).toEqual(play());
  });
});

describe('round: insurance', () => {
  it('is offered only against an ace and blocks play until decided', () => {
    const round = new Round(stacked('T', 'A', '9', '7'), rules(), 10);
    expect(round.phase).toBe('insurance');
    expect(round.availableActions()).toEqual([]);
    expect(() => round.act('stand')).toThrow();
    expect(new Round(stacked('T', '9', '9', '7'), rules(), 10).phase).toBe('player');
  });

  it('pays 2:1 when the dealer has blackjack, offsetting the main bet', () => {
    const round = new Round(stacked('T', 'A', '9', 'K'), rules(), 10);
    round.insure(true);
    expect(round.phase).toBe('settled');
    expect(round.result.hands[0]).toMatchObject({ outcome: 'lose', net: -10 });
    expect(round.result.insurance).toEqual({ bet: 5, net: 10 });
    expect(round.result.net).toBe(0);
  });

  it('loses half a bet when the dealer has no blackjack, then play continues', () => {
    const round = new Round(stacked('T', 'A', '9', '7'), rules(), 10);
    round.insure(true);
    expect(round.phase).toBe('player');
    expect(round.insurance).toBe(5);
    round.act('stand'); // 19 vs soft 18
    expect(round.result.insurance).toEqual({ bet: 5, net: -5 });
    expect(round.result.net).toBe(5);
  });

  it('declined insurance against dealer blackjack loses only the main bet', () => {
    const round = new Round(stacked('T', 'A', '9', 'K'), rules(), 10);
    round.insure(false);
    expect(round.result.insurance).toBeNull();
    expect(round.result.net).toBe(-10);
  });

  it('even money on a natural wins one bet whatever the hole card', () => {
    const vsBlackjack = new Round(stacked('A', 'A', 'K', 'K'), rules(), 10);
    vsBlackjack.insure(true);
    expect(vsBlackjack.result.hands[0]!.outcome).toBe('push');
    expect(vsBlackjack.result.net).toBe(10);

    const vsOther = new Round(stacked('A', 'A', 'K', '7'), rules(), 10);
    vsOther.insure(true);
    expect(vsOther.result.hands[0]!.outcome).toBe('blackjack');
    expect(vsOther.result.net).toBe(10);
  });

  it('dealer peeks under a ten: blackjack settles immediately with no insurance offered', () => {
    const round = new Round(stacked('9', 'K', '9', 'A'), rules(), 10);
    expect(round.phase).toBe('settled');
    expect(round.result.dealer.blackjack).toBe(true);
    expect(round.result.insurance).toBeNull();
    expect(round.result.net).toBe(-10);
  });
});

describe('round: splits and resplits', () => {
  it('splits a pair into two hands, dealing each second card when the hand is played', () => {
    const deck = stacked('8', '6', '8', 'T', 'T', '9', 'T');
    const round = new Round(deck, rules(), 10);
    round.act('split');
    expect(round.hands).toHaveLength(2);
    expect(handRanks(round, 0)).toEqual(['8', 'T']);
    expect(handRanks(round, 1)).toEqual(['8']);
    expect(round.hands.map((h) => h.bet)).toEqual([10, 10]);

    round.act('stand');
    expect(round.activeHandIndex).toBe(1);
    expect(handRanks(round, 1)).toEqual(['8', '9']);
    round.act('stand'); // dealer 16 draws T and busts
    expect(round.result.hands.map((h) => h.outcome)).toEqual(['win', 'win']);
    expect(round.result.net).toBe(20);
    expect(deck.remaining).toBe(0);
  });

  it('resplits up to four hands by default, then stops offering split', () => {
    const round = new Round(stacked('8', '6', '8', 'T', '8', '8', '8', 'T', 'T', 'T', 'T'), rules(), 10);
    round.act('split');
    round.act('split');
    round.act('split');
    expect(round.hands).toHaveLength(4);
    expect(handRanks(round, 0)).toEqual(['8', '8']);
    expect(round.availableActions()).not.toContain('split');
    for (let i = 0; i < 4; i++) round.act('stand');
    expect(round.result.hands).toHaveLength(4);
    expect(round.result.net).toBe(40);
  });

  it('resplit "none" allows a single split', () => {
    const round = new Round(stacked('8', '6', '8', 'T', '8'), rules({ resplit: 'none' }), 10);
    round.act('split');
    expect(handRanks(round, 0)).toEqual(['8', '8']);
    expect(round.availableActions()).not.toContain('split');
  });

  it('resplit "unlimited" goes past four hands', () => {
    const round = new Round(stacked('8', '6', '8', 'T', '8', '8', '8', '8'), rules({ resplit: 'unlimited' }), 10);
    for (let i = 0; i < 4; i++) round.act('split');
    expect(round.hands).toHaveLength(5);
    expect(round.availableActions()).toContain('split');
  });

  it('split aces get one card each and 21 on a split ace pays 1:1, not 3:2', () => {
    const deck = stacked('A', '6', 'A', 'A', 'K', '5'); // dealer soft 17 stands (S17)
    const round = new Round(deck, rules(), 10);
    round.act('split');
    expect(round.phase).toBe('settled');
    expect(handRanks(round, 0)).toEqual(['A', 'K']);
    expect(handRanks(round, 1)).toEqual(['A', '5']);
    expect(round.result.hands.map((h) => [h.outcome, h.net])).toEqual([
      ['win', 10],
      ['lose', -10],
    ]);
  });

  it('does not resplit aces unless resplitAces is on', () => {
    const deck = ['A', '6', 'A', 'T', 'A', '9', 'T'] as const;
    const noRsa = new Round(stacked(...deck), rules(), 10);
    noRsa.act('split');
    expect(noRsa.phase).toBe('settled'); // A,A stands as soft 12; A,9 stands; dealer busts
    expect(noRsa.result.net).toBe(20);

    const rsa = new Round(stacked(...deck), rules({ resplitAces: true }), 10);
    rsa.act('split');
    expect(handRanks(rsa, 0)).toEqual(['A', 'A']);
    expect(rsa.availableActions()).toEqual(['stand', 'split']);
  });

  it('hitSplitAces allows hitting and doubling split aces', () => {
    const round = new Round(stacked('A', '6', 'A', 'T', '5'), rules({ hitSplitAces: true }), 10);
    round.act('split');
    expect(round.availableActions()).toEqual(['hit', 'stand', 'double']);
  });

  it('double after split follows the DAS rule', () => {
    const deck = ['8', '6', '8', 'T', '3'] as const;
    const das = new Round(stacked(...deck), rules(), 10);
    das.act('split');
    expect(das.availableActions()).toContain('double');
    const noDas = new Round(stacked(...deck), rules({ doubleAfterSplit: false }), 10);
    noDas.act('split');
    expect(noDas.availableActions()).not.toContain('double');
  });

  it('splits unlike ten-value cards; split 21 is not blackjack', () => {
    const round = new Round(stacked('K', '7', 'Q', 'T', 'A', 'A'), rules(), 10);
    round.act('split');
    expect(round.phase).toBe('settled');
    expect(round.result.hands.map((h) => [h.outcome, h.net])).toEqual([
      ['win', 10],
      ['win', 10],
    ]);
  });
});

describe('round: dealer play', () => {
  it('dealerShouldHit follows S17 / H17', () => {
    expect(dealerShouldHit(['T', '6'], rules())).toBe(true);
    expect(dealerShouldHit(['T', '7'], rules())).toBe(false);
    expect(dealerShouldHit(['A', '6'], rules())).toBe(false);
    expect(dealerShouldHit(['A', '6'], rules({ dealerHitsSoft17: true }))).toBe(true);
    expect(dealerShouldHit(['T', '7'], rules({ dealerHitsSoft17: true }))).toBe(false);
    expect(dealerShouldHit(['A', '7'], rules({ dealerHitsSoft17: true }))).toBe(false);
  });

  it('stands on soft 17 under S17 and hits it under H17', () => {
    const s17 = new Round(stacked('T', '6', '8', 'A'), rules(), 10);
    s17.act('stand');
    expect(s17.result.dealer.total).toBe(17);
    expect(s17.result.net).toBe(10);

    const h17 = new Round(stacked('T', '6', '8', 'A', '4'), rules({ dealerHitsSoft17: true }), 10);
    h17.act('stand');
    expect(ranks(h17.dealerCards)).toEqual(['6', 'A', '4']);
    expect(h17.result.dealer.total).toBe(21);
    expect(h17.result.net).toBe(-10);
  });

  it('draws until reaching 17 or more, with soft hands hardening', () => {
    const multi = new Round(stacked('T', '2', '7', '3', '4', 'A'), rules(), 10);
    multi.act('stand');
    expect(ranks(multi.dealerCards)).toEqual(['2', '3', '4', 'A']);
    expect(multi.result.dealer.total).toBe(20);

    const hardened = new Round(stacked('T', '5', '9', 'A', 'T', '5'), rules(), 10);
    hardened.act('stand'); // A5 soft 16 -> T makes hard 16 -> 5 makes 21
    expect(hardened.result.dealer.total).toBe(21);
    expect(hardened.result.net).toBe(-10);
  });

  it('records dealer busts', () => {
    const round = new Round(stacked('T', '6', '7', 'T', 'T'), rules(), 10);
    round.act('stand');
    expect(round.result.dealer).toEqual({ total: 26, blackjack: false, busted: true });
    expect(round.result.net).toBe(10);
  });

  it('does not draw when every player hand has busted, but still turns the hole card', () => {
    const deck = stacked('T', '6', '6', 'T', 'K');
    const round = new Round(deck, rules(), 10);
    round.act('hit');
    expect(round.phase).toBe('settled');
    expect(round.result.hands[0]!.outcome).toBe('bust');
    expect(ranks(round.visibleCards)).toContain('T');
    expect(round.dealerCards).toHaveLength(2);
    expect(deck.remaining).toBe(0);
  });

  it('draws when at least one split hand is still live', () => {
    const deck = stacked('8', '6', '8', 'T', '5', 'T', 'T', 'T');
    const round = new Round(deck, rules(), 10);
    round.act('split');
    round.act('hit'); // 8,5,T busts
    round.act('stand'); // 8,T
    expect(round.result.hands.map((h) => h.outcome)).toEqual(['bust', 'win']);
    expect(round.result.dealer.busted).toBe(true);
    expect(round.result.net).toBe(0);
    expect(deck.remaining).toBe(0);
  });
});

describe('round: settlement', () => {
  it('pays naturals 3:2 or 6:5 per the rules', () => {
    expect(new Round(stacked('A', '9', 'K', '7'), rules(), 10).result.net).toBe(15);
    expect(new Round(stacked('A', '9', 'K', '7'), rules({ blackjackPayout: 1.2 }), 10).result.net).toBe(12);
    expect(new Round(stacked('A', '9', 'K', '7'), rules({ blackjackPayout: 1.2 }), 5).result.net).toBe(6);
  });

  it('pushes a natural against a dealer natural', () => {
    const round = new Round(stacked('A', 'T', 'K', 'A'), rules(), 10);
    expect(round.result.hands[0]).toMatchObject({ outcome: 'push', net: 0 });
    expect(round.result.dealer.blackjack).toBe(true);
  });

  it('wins, loses and pushes on totals', () => {
    expect(settle(['T', '9', '9', '8'])).toBe(10); // 19 vs 17
    expect(settle(['T', '9', '7', 'T'])).toBe(-10); // 17 vs 19
    expect(settle(['T', '9', '9', 'T'])).toBe(0); // 19 vs 19
  });

  it('doubles the stake for a double down, win or lose', () => {
    const win = new Round(stacked('6', '5', '5', 'T', 'T', 'T'), rules(), 10);
    win.act('double');
    expect(win.result.hands[0]).toMatchObject({ outcome: 'win', bet: 20, net: 20 });

    const lose = new Round(stacked('6', 'T', '5', '7', '2'), rules(), 10);
    lose.act('double');
    expect(lose.hands[0]!.cards).toHaveLength(3);
    expect(lose.result.hands[0]).toMatchObject({ outcome: 'lose', bet: 20, net: -20 });

    const bust = new Round(stacked('T', '5', '6', '7', '9'), rules(), 10);
    bust.act('double');
    expect(bust.result.hands[0]).toMatchObject({ outcome: 'bust', net: -20 });
  });

  it('late surrender returns half the bet, only on the first two cards of an unsplit hand', () => {
    const late = rules({ surrender: 'late' });
    const round = new Round(stacked('T', 'T', '6', '7'), late, 10);
    expect(round.availableActions()).toContain('surrender');
    round.act('surrender');
    expect(round.result.hands[0]).toMatchObject({ outcome: 'surrender', net: -5 });

    expect(new Round(stacked('T', 'T', '6', '7'), rules(), 10).availableActions()).not.toContain('surrender');

    const split = new Round(stacked('8', 'T', '8', '7', '3'), late, 10);
    split.act('split');
    expect(split.availableActions()).not.toContain('surrender');

    const hit = new Round(stacked('T', 'T', '2', '7', '2'), late, 10);
    hit.act('hit');
    expect(hit.availableActions()).not.toContain('surrender');
  });

  it('sums every hand and insurance into the round net', () => {
    const round = new Round(stacked('8', 'A', '8', '7', '3', 'T', 'T'), rules(), 10);
    round.insure(true); // -5
    round.act('split');
    round.act('double'); // 8,3,T = 21 for 20
    round.act('stand'); // 8,T = 18 vs soft 18: push
    expect(round.result.hands.map((h) => h.net)).toEqual([20, 0]);
    expect(round.result.net).toBe(15);
  });
});

describe('round: driven by strategy over a real shoe', () => {
  it('plays thousands of rounds with every recommendation legal and every card revealed', () => {
    for (const r of [rules(), rules({ dealerHitsSoft17: true, surrender: 'late', blackjackPayout: 1.2 })]) {
      const shoe = new Shoe(r.decks, r.penetration, createRng(2024));
      for (let i = 0; i < 3000; i++) {
        if (shoe.needsShuffle) shoe.shuffle();
        const before = shoe.cardsDealt;
        const round = new Round(shoe, r, 2);
        if (round.phase === 'insurance') round.insure(false);
        while (round.phase === 'player') {
          const action = recommend(round.decisionContext()).action;
          expect(round.availableActions()).toContain(action);
          round.act(action);
        }
        expect(round.visibleCards).toHaveLength(shoe.cardsDealt - before);
        expect(round.hands.length).toBeLessThanOrEqual(4);
        for (const h of round.result.hands) {
          expect([-h.bet, -h.bet / 2, 0, h.bet, h.bet * r.blackjackPayout]).toContain(h.net);
        }
      }
    }
  });
});

describe('round: shoe running out', () => {
  it('finishes rounds in a single deck dealt to the last card by reshuffling the discards', () => {
    const shoe = new Shoe(1, 1, createRng(5));
    for (let i = 0; i < 3000; i++) {
      if (shoe.cardsRemaining === 0) shoe.shuffle();
      const round = new Round(shoe, rules(), 1);
      if (round.phase === 'insurance') round.insure(false);
      while (round.phase === 'player') round.act(recommend(round.decisionContext()).action);
      expect(round.phase).toBe('settled');
    }
    expect(shoe.midRoundReshuffles).toBeGreaterThan(0);
  });
});

function settle(deck: Parameters<typeof stacked>): number {
  const round = new Round(stacked(...deck), rules(), 10);
  round.act('stand');
  return round.result.net;
}
