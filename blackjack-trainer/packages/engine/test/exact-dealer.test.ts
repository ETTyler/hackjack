import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, dealerOutcomes, fullComposition, rankIndex, withoutCard, type Rank, type Rules } from '../src';

/**
 * Wizard of Odds, "Dealer Odds in Blackjack under U.S. Rules"
 * (wizardofodds.com/games/blackjack/dealer-odds-blackjack-us-rules/): probability of each final dealer total
 * by upcard, after the dealer has checked for blackjack. Columns 17, 18, 19, 20, 21, bust.
 */
type Table = Record<string, [number, number, number, number, number, number]>;

const S17_1: Table = {
  A: [0.183786, 0.19089, 0.18868, 0.191692, 0.075137, 0.169815],
  '2': [0.138976, 0.131762, 0.131815, 0.123948, 0.120526, 0.352973],
  '3': [0.130313, 0.130946, 0.123761, 0.123345, 0.116047, 0.375588],
  '4': [0.130973, 0.114163, 0.120679, 0.116286, 0.115096, 0.402803],
  '5': [0.119687, 0.123483, 0.116909, 0.104694, 0.106321, 0.428905],
  '6': [0.166948, 0.106454, 0.107192, 0.100705, 0.097879, 0.420823],
  '7': [0.372345, 0.138583, 0.077334, 0.078897, 0.072987, 0.259854],
  '8': [0.130857, 0.362989, 0.129445, 0.06829, 0.069791, 0.238627],
  '9': [0.121886, 0.103921, 0.357391, 0.12225, 0.061109, 0.233442],
  T: [0.124156, 0.122486, 0.124421, 0.356869, 0.03957, 0.232499],
};
const S17_8: Table = {
  A: [0.188283, 0.189155, 0.18891, 0.189251, 0.077498, 0.166904],
  '2': [0.139694, 0.134518, 0.129929, 0.124021, 0.118308, 0.35353],
  '3': [0.134482, 0.130524, 0.125313, 0.120695, 0.114871, 0.374115],
  '4': [0.130539, 0.124534, 0.1213, 0.116451, 0.111707, 0.395469],
  '5': [0.121946, 0.12239, 0.117607, 0.112134, 0.108021, 0.417902],
  '6': [0.16564, 0.106208, 0.10639, 0.101592, 0.097247, 0.422922],
  '7': [0.369048, 0.137898, 0.078478, 0.078668, 0.073878, 0.262031],
  '8': [0.128846, 0.3598, 0.128684, 0.069263, 0.069452, 0.243954],
  '9': [0.120231, 0.118011, 0.351581, 0.120275, 0.060864, 0.229037],
  T: [0.121132, 0.120933, 0.121156, 0.369014, 0.03764, 0.230125],
};
const H17_1: Table = {
  ...S17_1,
  A: [0.081776, 0.205386, 0.206161, 0.20946, 0.092642, 0.204574],
  '2': [0.129779, 0.133108, 0.133172, 0.125623, 0.121973, 0.356345],
  '3': [0.123527, 0.131936, 0.124949, 0.12421, 0.117303, 0.378075],
  '4': [0.122786, 0.115374, 0.121907, 0.11779, 0.116348, 0.405796],
  '5': [0.116656, 0.123838, 0.117448, 0.105239, 0.106858, 0.429961],
  '6': [0.116106, 0.11381, 0.116056, 0.109615, 0.106657, 0.437756],
};
const H17_8: Table = {
  ...S17_8,
  A: [0.082894, 0.206657, 0.206781, 0.207159, 0.095384, 0.201125],
  '2': [0.130087, 0.13612, 0.131529, 0.125663, 0.119924, 0.356677],
  '3': [0.126008, 0.131936, 0.126754, 0.122089, 0.116322, 0.376891],
  '4': [0.122445, 0.125884, 0.122654, 0.117836, 0.113063, 0.398119],
  '5': [0.118157, 0.123009, 0.118252, 0.11278, 0.108666, 0.419136],
  '6': [0.115008, 0.114637, 0.114992, 0.110205, 0.105845, 0.439314],
};

const cases: [string, number, boolean, Table][] = [
  ['1 deck, S17', 1, false, S17_1],
  ['8 decks, S17', 8, false, S17_8],
  ['1 deck, H17', 1, true, H17_1],
  ['8 decks, H17', 8, true, H17_8],
];

describe('exact dealer outcomes match the published tables', () => {
  for (const [name, decks, h17, table] of cases) {
    it(name, () => {
      const rules: Rules = { ...DEFAULT_RULES, decks, dealerHitsSoft17: h17 };
      for (const [up, expected] of Object.entries(table)) {
        const unseen = withoutCard(fullComposition(decks), rankIndex(up as Rank));
        const got = dealerOutcomes(up as Rank, unseen, rules);
        got.slice(0, 6).forEach((p, k) => expect(p).toBeCloseTo(expected[k]!, 5));
        expect(got[6]).toBe(0); // no blackjack after the peek
      }
    });
  }

  it('without the peek, a ten or ace upcard can make blackjack and everything sums to 1', () => {
    const unseen = withoutCard(fullComposition(1), 0);
    const got = dealerOutcomes('A', unseen, DEFAULT_RULES, false);
    expect(got[6]).toBeCloseTo(16 / 51, 10);
    expect(got.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 10);
  });
});
