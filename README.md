# HackJack

A blackjack card-counting trainer: a play-chips practice table, counting drills, and the engine and simulator behind them. Practice and portfolio project only, with no real money, no payment integration and no connection to any casino.

## What works today

- **Engine** (`packages/engine`): seeded shoe, full rounds (insurance, splits and resplits, dealer play, 3:2 and 6:5 payouts), Hi-Lo and Wong Halves counting, basic strategy for S17 and H17, Illustrious 18 and Fab 4 index plays with separate H17 indices, and a 1–12 unit bet ramp.
- **Proof it is right:** basic strategy matches every cell of the published 4–8 deck charts under 8 rule combinations, and every index play matches the Wizard of Odds Hi-Lo tables.
- **Simulator** (`packages/sim`): 100 million rounds per rule set on worker threads. The simulated effect of each rule change matches the [Wizard of Odds rule-variation figures](https://wizardofodds.com/games/blackjack/rule-variations/), and on the default 8-deck table the counting strategy turns a 0.47% house edge into a 0.35% player edge. See [`packages/sim/reports`](blackjack-trainer/packages/sim/reports).
- **Practice table** (`apps/web`): a Next.js table with paced dealing, chip betting, Coach and Test modes that grade every bet and move, a hidden-count check, and drills for counting, true-count conversion and index-play flashcards.

Camera card recognition is planned for later phases; see the [roadmap](blackjack-trainer/ROADMAP.md).

## Quick start

Requires Node.js 20.9 or newer.

```bash
cd blackjack-trainer
npm install
npm run web        # practice table and drills at http://localhost:3000
npm test           # all tests
```

More commands, including the terminal table and the simulator, are in [`blackjack-trainer/README.md`](blackjack-trainer/README.md).
