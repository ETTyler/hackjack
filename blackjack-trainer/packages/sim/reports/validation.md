# Rule comparison: flat 1-unit bet, basic strategy

100,000,000 rounds per rule set, seed 2026. Default table: 8 decks, S17, DAS, split to 4, no surrender, 3:2, 75% penetration. Edge in percent of initial bets (± 1 SE); − is a house edge.

| Rule set | Edge % | Effect vs default (pts) | Published (pts) | Check |
| --- | --- | --- | --- | --- |
| Default table | −0.468 ± 0.012 |  | −0.43 | pass |
| Dealer hits soft 17 | −0.681 ± 0.012 | −0.213 | −0.22 | pass |
| No double after split | −0.604 ± 0.011 | −0.136 | −0.14 | pass |
| Late surrender | −0.388 ± 0.011 | +0.080 | +0.07 | pass |
| Resplit aces | −0.395 ± 0.012 | +0.073 | +0.08 | pass |
| No resplitting | −0.520 ± 0.011 | −0.052 | −0.10 | pass |
| Blackjack pays 6:5 | −1.824 ± 0.011 | −1.356 | −1.39 | pass |
| 6 decks | −0.433 ± 0.012 | +0.035 | +0.02 | pass |
| 4 decks | −0.366 ± 0.012 | +0.102 | +0.06 | pass |
| 2 decks | −0.246 ± 0.012 | +0.222 | +0.19 | not checked: published figure has no cut card; with few decks the cut-card effect is large |
| 1 deck | −0.014 ± 0.011 | +0.454 | +0.48 | not checked: published figure has no cut card; with few decks the cut-card effect is large |

Published effects: Wizard of Odds rule variations (https://wizardofodds.com/games/blackjack/rule-variations/). Default-table edge: approximate, derived from https://wizardofodds.com/ask-the-wizard/blackjack/house-edge/; tolerance ±0.1 pts. Effects must be within max(0.05, 3 SE) points.
