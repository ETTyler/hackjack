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
```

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
