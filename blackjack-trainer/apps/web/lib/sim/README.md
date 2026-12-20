# Browser simulator (`lib/sim`)

Runs the `packages/sim` Monte Carlo simulator in the browser on Web Workers. Results match the CLI exactly for the
same rules, strategy, rounds and seed (chunks are planned, seeded and merged the same way), so a page can reproduce
any report in `packages/sim/reports`.

Import everything from `lib/sim` (the index):

```tsx
const sim = useSimulator();            // { state, start(settings), stop(), reset(), suggestedWorkers }
sim.start({ ...DEFAULT_SETTINGS, strategies: ['flat', 'counter', 'perfect'], rounds: 1_000_000,
            rules: { ...DEFAULT_RULES, penetration: 0.5 }, workers: sim.suggestedWorkers });
```

- `SimSettings`: `rules` (engine `Rules`: decks, dealerHitsSoft17, doubleAfterSplit, resplit 'none'|'four'|'unlimited',
  resplitAces, hitSplitAces, surrender 'none'|'late', blackjackPayout 1.5|1.2, penetration 0–1), `strategies`,
  `rounds` (per strategy), `seed`, `bankroll` (units), `sessionLength` (rounds), `workers`, `fitRounds`.
  `LIMITS` gives sensible input ranges; `DEFAULT_SETTINGS` the defaults.
- `state: SessionState`: `status` ('idle'|'running'|'done'|'stopped'|'error'), `steps` (one per strategy, plus a
  'calibrate' step first when perfect play has no edge model for the rules), `current` (index of the running step),
  `model` (edge model in use), `error`, `startedAt`, `finishedAt`.
- Each `StepState` has `status`, `progress` (live while running, kept after) and `result` (when done).
- `Progress`: `roundsDone`, `roundsTotal`, `fraction`, `chunksDone`/`chunksTotal`, `seconds`, `roundsPerSecond`,
  `etaSeconds`, live `stats`, and `history` (points of rounds, seconds, edgePct, edgeSePct, evPer100, sdPer100,
  for convergence charts). Reported at most every 250 ms.
- `Stats` (live and final): `rounds`, `avgBet`, `edgePct` (− = house edge), `edgeSePct` (1 SE), `evPer100`,
  `sdPer100`, `n0` (null when EV ≤ 0), `riskOfRuinPct`, `sessions`, `sessionLength`, `bankroll`, `sessionRuinPct`,
  `drawdownMedian`, `drawdownP95`. Amounts are in betting units.
- `STRATEGY_INFO`, `STRATEGY_ORDER`, `STRATEGY_COLOR` (fixed colour per strategy, validated for the dark surface).
- `sessionResults(state)`, `sessionMarkdown(state, title)` (same Markdown as `npm run perfect`), `describeRules(rules)`.
- `findModel(rules)`, `availableModels()`: edge models for perfect play (bundled: 8 decks S17 at 75% and 50%).
- `formatInt`, `formatCompact`, `formatSigned`, `formatDuration`, `parseCount`.

Speed: counting strategies run roughly 300k–1M rounds a second per worker; exact strategies (exact-flat, exact-play,
perfect) are about 40 times slower. Sessions are independent, so a page may create several `useSimulator()` hooks or
use the `Session` class directly to run things one after another (for a sweep or an A/B comparison).
