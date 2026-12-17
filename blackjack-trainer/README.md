# Blackjack Counting Trainer

A practice tool that tracks the Hi-Lo count and teaches optimal play on a play-chips table. Reading real cards through a camera is planned (phase 4). No real money, no payment integration.

## Structure

```
packages/engine    TypeScript engine: shoe, rules, counting, basic strategy, deviations, bet ramp
packages/sim       Monte Carlo simulator on worker threads: edge, EV, SD, N0, risk of ruin, drawdown
packages/stats     Phase 6 skeleton: recorded stats and dashboard summaries
apps/web           Next.js practice table, trainer overlay, drills, and synthetic frame capture
services/vision    Python card recognition service, dataset tools and metrics (phase 4 onwards)
```

## Getting started

```bash
npm install
npm test         # vitest
npm run typecheck
npm run play     # play rounds in the terminal
npm run web      # practice table and drills at http://localhost:3000
```

## Practice table (web)

`npm run web` starts the Next.js app at http://localhost:3000, built on the same engine.

- **Table:** a play-chips table that deals one card at a time (fast, normal or live-dealer pacing). Bet with chips, then hit, stand, double, split or surrender with buttons or the keys H, S, D, P, R (Y / N for insurance, Enter to deal). Table settings change decks, the soft-17 rule, payout, penetration, double after split, surrender and resplitting aces on a new shoe.
- **Trainer:** *Coach* mode shows the suggested move and bet before you act; *Test* mode hides them and grades each bet and move after you commit. The count panel shows the running count, true count and decks left, or hides them so you can check your own count between rounds. A session panel tracks bankroll, net and how many decisions were right.
- **Drills:** count down a deck at up to 4 cards a second, convert running counts to true counts, and deviation flashcards for the Illustrious 18, Fab 4 and insurance at counts on both sides of each index (S17 or H17).

## Terminal practice table

`npm run play` deals from an 8-deck shoe with play chips. Before every round it shows the Hi-Lo running count, true count and decks left, and suggests a bet from the ramp; when the count calls for more than the minimum, a highlighted RAISE line shows the true count, units and amount. Before every decision (including insurance) it shows the suggested move and why: basic strategy or a count deviation. Press Enter to take the suggestion, or type a key to choose something else; a different choice is flagged. At the end it prints a session summary and the seed so you can replay the same shoe.

```bash
npm run play -- --seed 42 --h17 --6to5 --surrender
```

Flags: `--seed N` replays a shoe, `--h17` dealer hits soft 17, `--6to5` blackjack pays 6:5, `--surrender` enables late surrender, `--quiz` hides the suggested move until after you choose and then grades it. Set `NO_COLOR=1` to turn off colour.

## Simulator

`packages/sim` plays tens of millions of seeded rounds across worker threads, using the engine's own round, count and strategy code. A run is split into independently seeded chunks, so the result depends only on the seed, never on the number of cores.

```bash
npm run sim -- --strategy counter --rounds 50M          # one rule set: edge, EV/SD per 100, N0, risk of ruin, drawdown
npm run compare -- --strategy counter --out report.md   # every single rule change against the default table
npm run validate                                        # flat-bet run checked against published figures; exits 1 on a miss
```

Strategies: `flat` (1 unit, basic strategy: the house-edge control), `ramp` (bet ramp, basic strategy), `counter` (bet ramp, Illustrious 18 + Fab 4, insurance at +3). Rule flags: `--decks N`, `--h17`, `--no-das`, `--surrender`, `--rsa`, `--no-resplit`, `--6to5`, `--penetration 0.75`. Risk of ruin and drawdown use `--bankroll` (units, default 1,000) and `--session` (rounds, default 10,000).

### Perfect information

How much better than Hi-Lo is it possible to do, knowing every card that has been dealt? The engine can track the
exact unseen cards (`CompositionTracker`), work out the dealer's exact odds of every final hand (`dealerOutcomes`,
which matches the Wizard of Odds dealer tables to five decimal places), and value every move exactly
(`moveValues`, `exactRecommend`). For betting, the simulator fits each card value's effect on the edge from
simulated rounds (`npm run calibrate`), giving an exact-composition edge estimate (`estimateEdge`).

```bash
npm run calibrate -- --rounds 200M     # fit the edge model for these rules (rule flags as above)
npm run perfect -- --rounds 10M        # Hi-Lo against exact play and exact betting, side by side
```

Exact play is about 40 times slower than a count, so `perfect` runs take tens of minutes. Two standard simplifications
keep it practical: the dealer's odds are worked out once per decision, and splits are valued as two independent hands
with no resplits. On the default 8-deck table, 10 million rounds each: Hi-Lo with index plays makes +0.38%, exact play with the Hi-Lo bet ramp +0.60%, and exact play with exact betting +0.65% ([`reports/perfect-8d.md`](packages/sim/reports/perfect-8d.md)). How it works, with the maths: [`docs/perfect-play-maths.md`](docs/perfect-play-maths.md). This is a research tool: using any device to track cards in a casino is illegal in many places.

Validation compares the simulated effect of each rule change with the [Wizard of Odds rule-variation figures](https://wizardofodds.com/games/blackjack/rule-variations/), which use the same default table. The latest results are in `packages/sim/reports/`.

## Engine quick look

```ts
import { DEFAULT_RULES, recommend, betUnits, shouldTakeInsurance } from '@bj/engine';

const decision = recommend(
  { cards: ['T', '6'], dealerUp: 'T', rules: DEFAULT_RULES, canDouble: true, canSplit: true, canSurrender: false },
  0.5, // true count
);
// { action: 'stand', source: 'deviation', reason: 'deviation: stand 16 vs 10 at true count 0.5 (index 0)' }
```

Default rules: 8 decks, dealer stands on soft 17, double after split, resplit to 4 hands (no resplitting or hitting split aces), no surrender, blackjack pays 3:2. All configurable via `Rules`.
