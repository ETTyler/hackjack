# Simulator interface drafts (unfinished)

Ten unfinished prototype designs for the simulator page, parked here so they are kept without breaking the app.
They are not served by Next.js and not type-checked. The folder layout mirrors `apps/web`, so moving a draft back
restores it:

```bash
mv drafts/app/simulator/option-4 app/simulator/
mv drafts/components/sim-options/option4 components/sim-options/
```

State when parked: options 1, 4 and 8 loaded but showed browser errors; 9 and 10 returned a server error (cause not
yet investigated); 2, 3, 5, 6 and 7 did not compile and some were missing styles or a component.

| Option | Direction |
| --- | --- |
| 1 | Analyst dashboard: settings sidebar, live KPI tiles, edge convergence chart, results table |
| 2 | Guided wizard: rules, strategies, run size, review, run screen, verdict |
| 3 | Mission control terminal: CLI-style flags, live event log, keyboard shortcuts |
| 4 | Strategy race: live leaderboard of edge with SE whiskers, gap verdict |
| 5 | Experiment notebook: saved runs as cards, compare experiments |
| 6 | Parameter sweep: one variable over a range, edge against it per strategy |
| 7 | Casino floor: felt theme, draggable cut card, strategies as seats |
| 8 | Sentence builder: minimal, settings as an editable sentence, one hero number |
| 9 | Bankroll and risk lens: £ per hour, risk of ruin, drawdowns, risk vs reward |
| 10 | A/B split: two configurations side by side with a difference panel |
