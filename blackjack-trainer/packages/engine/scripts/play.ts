/**
 * Play rounds against the engine in a terminal, with the count shown and every decision graded.
 *
 *   npm run play -- [--seed N] [--h17] [--6to5] [--surrender]
 */
import { createInterface } from 'node:readline';
import {
  DEFAULT_RULES,
  Round,
  RunningCount,
  Shoe,
  betUnits,
  createRng,
  evaluate,
  isNatural,
  recommend,
  shouldTakeInsurance,
  type Action,
  type Card,
  type HandOutcome,
  type Rules,
} from '../src';

const UNIT = 10;
const BUY_IN = 1000;

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const seedIndex = args.indexOf('--seed');
const seed = seedIndex >= 0 ? Number(args[seedIndex + 1]) : Date.now() % 2 ** 32;
if (!Number.isInteger(seed)) {
  console.error('--seed needs an integer');
  process.exit(1);
}

const rules: Rules = {
  ...DEFAULT_RULES,
  dealerHitsSoft17: flag('--h17'),
  blackjackPayout: flag('--6to5') ? 1.2 : 1.5,
  surrender: flag('--surrender') ? 'late' : 'none',
};

const SUITS = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
const KEYS: Record<string, Action> = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
const MENU: Record<Action, string> = { hit: '[h]it', stand: '[s]tand', double: '[d]ouble', split: 's[p]lit', surrender: 'su[r]render' };
const OUTCOMES: Record<HandOutcome, string> = {
  blackjack: 'blackjack', win: 'win', push: 'push', lose: 'lose', bust: 'bust', surrender: 'surrendered',
};

const showCard = (c: Card) => `${c.rank === 'T' ? '10' : c.rank}${SUITS[c.suit]}`;
const showCards = (cards: readonly Card[]) => cards.map(showCard).join(' ');
const signed = (n: number, digits = 0) => `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;

function showTotal(cards: readonly Card[]): string {
  const { total, soft } = evaluate(cards.map((c) => c.rank));
  if (total > 21) return `${total}, bust`;
  return soft ? `soft ${total}` : String(total);
}

const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();

async function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const next = await lines.next();
  if (next.done) {
    console.log();
    quit();
  }
  return String(next.value).trim().toLowerCase();
}

const shoe = new Shoe(rules.decks, rules.penetration, createRng(seed));
const count = new RunningCount();
let counted = 0;
let bankroll = BUY_IN;
let rounds = 0;
let decisions = 0;
let correct = 0;

/** Count every card the round has shown since the last sync. */
function sync(round: Round): void {
  const seen = round.visibleCards;
  for (; counted < seen.length; counted++) count.observe(seen[counted]!.rank);
}

const trueCount = () => count.trueCount(shoe.estimateDecksRemaining());

function countLine(): string {
  return `Running count ${signed(count.value)} · ~${shoe.estimateDecksRemaining()} decks left · true count ${signed(trueCount(), 1)}`;
}

function showTable(round: Round): void {
  const dealer = round.dealerCards;
  if (round.phase === 'settled') {
    const total = round.result.dealer.blackjack ? 'blackjack' : showTotal(dealer);
    console.log(`  Dealer: ${showCards(dealer)} (${total})`);
  } else {
    console.log(`  Dealer: ${showCards(dealer)} ??`);
  }
  round.hands.forEach((hand, i) => {
    const marker = round.phase === 'player' && i === round.activeHandIndex ? '>' : ' ';
    const label = round.hands.length > 1 ? `Hand ${i + 1}` : 'You';
    const natural = !hand.fromSplit && isNatural(hand.cards.map((c) => c.rank));
    const total = natural ? 'blackjack' : showTotal(hand.cards);
    console.log(` ${marker}${label}: ${showCards(hand.cards)} (${total}) · bet ${hand.bet}`);
  });
}

function grade(chosen: string, best: string, reason: string): void {
  decisions++;
  if (chosen === best) {
    correct++;
    console.log(`  ✓ ${reason}`);
  } else {
    console.log(`  ✗ you chose ${chosen}; correct was ${best}: ${reason}`);
  }
}

function quit(): never {
  const net = bankroll - BUY_IN;
  console.log(`\n${rounds} rounds · net ${signed(net)} play chips · decisions ${correct}/${decisions} correct`);
  console.log(`Replay this shoe with --seed ${seed}`);
  rl.close();
  process.exit(0);
}

async function playRound(): Promise<void> {
  if (shoe.needsShuffle) {
    shoe.shuffle();
    count.reset();
    console.log('\n— Cut card reached: new shoe, count resets to 0 —');
  }
  console.log(`\n${countLine()}`);
  const suggested = betUnits(trueCount()) * UNIT;
  const input = await ask(`Bankroll ${bankroll}. Bet (Enter = ${suggested} suggested, q = quit): `);
  if (input === 'q') quit();
  const bet = input === '' ? suggested : Number(input);
  if (!Number.isFinite(bet) || bet <= 0) {
    console.log('  Enter a positive number.');
    return;
  }

  const round = new Round(shoe, rules, bet);
  counted = 0;
  sync(round);
  if (round.phase !== 'settled') showTable(round);

  if (round.phase === 'insurance') {
    let answer = '';
    while (answer !== 'y' && answer !== 'n') answer = await ask('Insurance? [y/n]: ');
    const tc = trueCount();
    const take = shouldTakeInsurance(tc);
    grade(answer === 'y' ? 'insurance' : 'no insurance', take ? 'insurance' : 'no insurance',
      `insurance pays at true count +3 or higher; now ${signed(tc, 1)}`);
    round.insure(answer === 'y');
    sync(round);
  }

  let redraw = round.dealerUp.rank === 'A';
  while (round.phase === 'player') {
    if (redraw) showTable(round);
    redraw = false;
    const available = round.availableActions();
    const rec = recommend(round.decisionContext(), trueCount());
    const key = await ask(`${available.map((a) => MENU[a]).join(' ')}  [?] hint: `);
    if (key === '?') {
      console.log(`  ${rec.reason}`);
      continue;
    }
    const action = KEYS[key];
    if (!action || !available.includes(action)) {
      console.log('  Not available.');
      continue;
    }
    grade(action, rec.action, rec.reason);
    round.act(action);
    sync(round);
    redraw = true;
  }

  const { result } = round;
  rounds++;
  bankroll += result.net;
  showTable(round);
  result.hands.forEach((h, i) => {
    const label = result.hands.length > 1 ? `Hand ${i + 1}` : 'You';
    console.log(`  ${label}: ${OUTCOMES[h.outcome]} ${signed(h.net)}`);
  });
  if (result.insurance) console.log(`  Insurance: ${signed(result.insurance.net)}`);
  console.log(`  Round ${signed(result.net)} · bankroll ${bankroll}`);
  if (bankroll <= 0) {
    bankroll += BUY_IN;
    console.log(`  Out of chips, rebuying ${BUY_IN} play chips.`);
  }
}

console.log('Blackjack practice table: play chips only.');
console.log(
  `${rules.decks} decks, ${rules.dealerHitsSoft17 ? 'H17' : 'S17'}, blackjack pays ${rules.blackjackPayout === 1.5 ? '3:2' : '6:5'}, ` +
    `${rules.surrender === 'late' ? 'late surrender' : 'no surrender'}, Hi-Lo count · seed ${seed}`,
);
for (;;) await playRound();
