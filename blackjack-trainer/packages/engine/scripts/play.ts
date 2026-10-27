/**
 * Play rounds against the engine in a terminal. The count and the suggested move are shown
 * before every decision; press Enter to take the suggestion.
 *
 *   npm run play -- [--seed N] [--h17] [--6to5] [--surrender] [--quiz]
 *
 * --quiz hides the suggested move until after you choose, then grades the choice.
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
  type Recommendation,
  type Rules,
} from '../src';

const UNIT = 10;
const BUY_IN = 1000;
const WIDTH = 60;

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const seedIndex = args.indexOf('--seed');
const seed = seedIndex >= 0 ? Number(args[seedIndex + 1]) : Date.now() % 2 ** 32;
if (!Number.isInteger(seed)) {
  console.error('--seed needs an integer');
  process.exit(1);
}
const quiz = flag('--quiz');

const rules: Rules = {
  ...DEFAULT_RULES,
  dealerHitsSoft17: flag('--h17'),
  blackjackPayout: flag('--6to5') ? 1.2 : 1.5,
  surrender: flag('--surrender') ? 'late' : 'none',
};

// ── Formatting ──────────────────────────────────────────────

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint('1');
const dim = paint('2');
const red = paint('31');
const green = paint('32');
const yellow = paint('33');
const cyan = paint('36');

const visibleLength = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '').length;
const pad = (s: string, width: number) => s + ' '.repeat(Math.max(0, width - visibleLength(s)));
const signed = (n: number, digits = 0) => `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
const money = (n: number) => (n > 0 ? green(signed(n)) : n < 0 ? red(signed(n)) : dim('0'));

const SUITS = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
const showCard = (c: Card) => {
  const text = `${c.rank === 'T' ? '10' : c.rank}${SUITS[c.suit]}`;
  return c.suit === 'h' || c.suit === 'd' ? red(text) : text;
};
const showCards = (cards: readonly Card[]) => cards.map(showCard).join(' ');

function showTotal(cards: readonly Card[], natural: boolean, markBust = true): string {
  if (natural) return bold('blackjack');
  const { total, soft } = evaluate(cards.map((c) => c.rank));
  if (total > 21) return red(markBust ? `${total} bust` : String(total));
  return soft ? `soft ${total}` : String(total);
}

const KEYS: Record<string, Action> = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
const KEY_OF: Record<Action, string> = { hit: 'h', stand: 's', double: 'd', split: 'p', surrender: 'r' };
const OUTCOMES: Record<HandOutcome, (s: string) => string> = {
  blackjack: green, win: green, push: dim, lose: red, bust: red, surrender: yellow,
};

function rule(title = ''): void {
  const label = title ? `── ${title} ` : '';
  console.log(dim(label + '─'.repeat(WIDTH - label.length)));
}

/** "basic strategy: hit soft 14 vs 9" → "soft 14 vs 9"; deviations keep their count detail. */
function explain(rec: Recommendation): string {
  const detail = rec.reason.replace(/^(basic strategy|deviation): \w+ /, '');
  return rec.source === 'deviation' ? `${detail} ${yellow('· count deviation')}` : `${detail} ${dim('· basic strategy')}`;
}

// ── Input ───────────────────────────────────────────────────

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

// ── Game state ──────────────────────────────────────────────

const shoe = new Shoe(rules.decks, rules.penetration, createRng(seed));
const count = new RunningCount();
let counted = 0;
let bankroll = BUY_IN;
let rounds = 0;
let decisions = 0;
let matched = 0;

/** Count every card the round has shown since the last sync. */
function sync(round: Round): void {
  const seen = round.visibleCards;
  for (; counted < seen.length; counted++) count.observe(seen[counted]!.rank);
}

const trueCount = () => count.trueCount(shoe.estimateDecksRemaining());

function showTable(round: Round): void {
  const settled = round.phase === 'settled';
  const dealer = round.dealerCards;
  const dealerTotal = settled ? showTotal(dealer, round.result.dealer.blackjack) : dim('?');
  const dealerCards = settled ? showCards(dealer) : `${showCards(dealer)} ${dim('??')}`;
  console.log(`   ${pad('Dealer', 9)}${pad(dealerCards, 22)}${dealerTotal}`);

  round.hands.forEach((hand, i) => {
    const active = round.phase === 'player' && i === round.activeHandIndex;
    const label = round.hands.length > 1 ? `Hand ${i + 1}` : 'You';
    const natural = !hand.fromSplit && isNatural(hand.cards.map((c) => c.rank));
    const marker = active ? cyan('▸ ') : '  ';
    let line = `${marker} ${pad(active ? bold(label) : label, 9)}${pad(showCards(hand.cards), 22)}${pad(showTotal(hand.cards, natural, !settled), 14)}`;
    if (settled) {
      const r = round.result.hands[i]!;
      line += `${pad(OUTCOMES[r.outcome](r.outcome), 12)}${money(r.net)}`;
    } else {
      line += dim(`bet ${hand.bet}`);
    }
    console.log(line);
  });
}

/** Record a decision; in quiz mode explain it, otherwise speak up only when it differs from the suggestion. */
function grade(chosen: string, suggested: string, why: string): void {
  decisions++;
  if (chosen === suggested) {
    matched++;
    if (quiz) console.log(`   ${green('✓')} ${why}`);
  } else {
    console.log(`   ${red('✗')} suggested was ${bold(suggested)}${quiz ? `: ${why}` : ''}`);
  }
}

function quit(): never {
  console.log();
  rule('Session');
  console.log(`   Rounds     ${rounds}`);
  console.log(`   Net        ${money(bankroll - BUY_IN)} play chips`);
  console.log(`   Decisions  ${matched}/${decisions} matched the suggested move`);
  console.log(`   Seed       ${seed}  ${dim(`(replay with --seed ${seed})`)}`);
  rl.close();
  process.exit(0);
}

// ── Round loop ──────────────────────────────────────────────

async function insurance(round: Round): Promise<void> {
  const tc = trueCount();
  const take = shouldTakeInsurance(tc);
  const why = `take insurance only at true count +3 or higher; now ${signed(tc, 1)}`;
  const best = take ? 'y' : 'n';
  if (!quiz) console.log(`\n   ${cyan('Suggested')}  ${bold(take ? 'TAKE INSURANCE' : 'NO INSURANCE')}  ${dim(why)}`);
  let answer = '';
  while (answer !== 'y' && answer !== 'n') {
    answer = await ask(`   Insurance? [y/n]${quiz ? '' : dim(` (Enter = ${best})`)}: `);
    if (answer === '' && !quiz) answer = best;
  }
  grade(answer === 'y' ? 'insurance' : 'no insurance', take ? 'insurance' : 'no insurance', why);
  round.insure(answer === 'y');
  sync(round);
}

async function decide(round: Round): Promise<void> {
  const available = round.availableActions();
  const rec = recommend(round.decisionContext(), trueCount());
  console.log();
  if (!quiz) console.log(`   ${cyan('Suggested')}  ${bold(rec.action.toUpperCase())}  ${explain(rec)}`);
  const menu = available
    .map((a) => {
      const option = `[${KEY_OF[a]}] ${a}`;
      return !quiz && a === rec.action ? cyan(option) : option;
    })
    .join('   ');
  console.log(`   ${menu}   ${dim('[?] why')}`);

  for (;;) {
    const key = await ask(`   Your move${quiz ? '' : dim(` (Enter = ${rec.action})`)}: `);
    if (key === '?') {
      console.log(`   ${bold(rec.action)}: ${explain(rec)}`);
      continue;
    }
    const action = key === '' && !quiz ? rec.action : KEYS[key];
    if (!action || !available.includes(action)) {
      console.log(dim('   Not available here.'));
      continue;
    }
    grade(action, rec.action, explain(rec));
    round.act(action);
    sync(round);
    return;
  }
}

async function playRound(): Promise<void> {
  if (shoe.needsShuffle) {
    shoe.shuffle();
    count.reset();
    console.log(`\n   ${yellow('Cut card reached: new shoe, count resets to 0.')}`);
  }

  const tc = trueCount();
  const units = betUnits(tc);
  const suggested = units * UNIT;
  console.log();
  rule(`Round ${rounds + 1}`);
  console.log(
    `   Count     running ${bold(signed(count.value))}   true ${bold(signed(tc, 1))}   ${dim(`~${shoe.estimateDecksRemaining()} decks left`)}`,
  );
  console.log(`   Bankroll  ${bankroll}`);
  if (units > 1) {
    console.log(
      `   ${yellow(bold('▲ RAISE'))}   true count ${bold(signed(tc, 1))} → ${bold(`${units} units`)} = ${yellow(bold(String(suggested)))} ${dim(`(minimum ${UNIT})`)}`,
    );
  }

  let bet = 0;
  while (bet <= 0) {
    const input = await ask(`   Bet ${dim(`(Enter = ${suggested}, q = quit)`)}: `);
    if (input === 'q') quit();
    bet = input === '' ? suggested : Number(input);
    if (!Number.isFinite(bet) || bet <= 0) {
      console.log(dim('   Enter a positive number.'));
      bet = 0;
    }
  }

  const reshuffles = shoe.midRoundReshuffles;
  const round = new Round(shoe, rules, bet);
  counted = 0;
  sync(round);

  if (round.phase !== 'settled') {
    console.log();
    showTable(round);
  }
  if (round.phase === 'insurance') await insurance(round);
  let first = true;
  while (round.phase === 'player') {
    if (!first) {
      console.log();
      showTable(round);
    }
    first = false;
    await decide(round);
  }

  if (shoe.midRoundReshuffles !== reshuffles) {
    count.reset();
    console.log(`
   ${yellow('Shoe ran out mid-round: discards reshuffled, count resets to 0.')}`);
  }

  const { result } = round;
  rounds++;
  bankroll += result.net;
  console.log();
  rule('Result');
  showTable(round);
  if (result.insurance) console.log(`   ${pad('Insurance', 9 + 22 + 14 + 12)}${money(result.insurance.net)}`);
  console.log(`\n   Round ${money(result.net)}   Bankroll ${bold(String(bankroll))}`);
  if (bankroll <= 0) {
    bankroll += BUY_IN;
    console.log(`   ${yellow(`Out of chips, rebuying ${BUY_IN} play chips.`)}`);
  }
}

console.log();
console.log(bold('  Blackjack practice table') + dim('  ·  play chips only'));
console.log(
  dim(
    `  ${rules.decks} decks · ${rules.dealerHitsSoft17 ? 'H17' : 'S17'} · blackjack pays ${rules.blackjackPayout === 1.5 ? '3:2' : '6:5'} · ` +
      `${rules.surrender === 'late' ? 'late surrender' : 'no surrender'} · Hi-Lo · seed ${seed}${quiz ? ' · quiz mode' : ''}`,
  ),
);
for (;;) await playRound();
