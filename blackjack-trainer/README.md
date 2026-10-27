# Blackjack Counting Trainer

A practice tool that reads real cards through a camera, tracks the Hi-Lo count, and teaches optimal play on a play-chips table. No real money, no payment integration.

## Structure

```
packages/engine    TypeScript engine: shoe, rules, counting, basic strategy, deviations, bet ramp
apps/web           Next.js practice table + trainer overlay (phase 3)
services/vision    Python FastAPI + YOLOv8 card recognition (phase 4)
```

## Getting started

```bash
npm install
npm test         # vitest
npm run typecheck
npm run play     # play rounds in the terminal
```

## Terminal practice table

`npm run play` deals from an 8-deck shoe with play chips. Before every round it shows the Hi-Lo running count, true count and decks left, and suggests a bet from the ramp; when the count calls for more than the minimum, a highlighted RAISE line shows the true count, units and amount. Before every decision (including insurance) it shows the suggested move and why: basic strategy or a count deviation. Press Enter to take the suggestion, or type a key to choose something else; a different choice is flagged. At the end it prints a session summary and the seed so you can replay the same shoe.

```bash
npm run play -- --seed 42 --h17 --6to5 --surrender
```

Flags: `--seed N` replays a shoe, `--h17` dealer hits soft 17, `--6to5` blackjack pays 6:5, `--surrender` enables late surrender, `--quiz` hides the suggested move until after you choose and then grades it. Set `NO_COLOR=1` to turn off colour.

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
