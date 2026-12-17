# How HackJack Plays Perfectly: The Maths in Plain Terms

A card counter squeezes everything they have seen into one number. HackJack instead remembers every card that has left the shoe, works out the exact chance of every card still to come, and picks the move that wins the most on average.

The method rests on one idea: **knowing exactly which cards are left gives the exact chance of each next card, and from those chances you can work out how every move is likely to end.**

Every value here is in bets. +1 means you win one bet on average, −1 means you lose one, and −0.54 means you lose 54% of your bet on average.

## Step 1: the chance of the next card

If you know which cards are left, the chance of drawing any value is just how many of it remain, out of all the cards remaining. A fresh 8-deck shoe has 416 cards, 128 of them worth ten (10, J, Q, K), so the chance the next card is a ten is 128 in 416, about 31%. If 40 low cards have already been dealt and no tens, it becomes 128 in 376, about 34%.

Every time a card is drawn, that value's count drops by one, so every later chance uses the new numbers. That is what makes the method exact: a shoe that is short on 2s really does deal fewer 2s.

```math
P(v) = \frac{n_v}{N}
```

- **v** is a card value: ace, 2 through 9, or ten (10, J, Q and K all count as ten).
- **n<sub>v</sub>** is how many cards of value v have not been seen yet.
- **N** is how many cards have not been seen yet, in total.
- **P(v)** is the chance that the next card is a v, between 0 (impossible) and 1 (certain).

Example: on a fresh 8-deck shoe, P(10) = 128 ÷ 416 ≈ 0.31.

The dealer's face-down card counts as unseen, because the player cannot see it.

## Step 2: the dealer's chance of every final hand

The dealer has no choices: they draw until they reach 17 or more (and, at some tables, also draw on a soft 17). So their result is a chain of draws, and every chain can be followed to the end. Starting from the upcard, the engine tries every possible next card, weighs it by its chance from Step 1, and keeps going until each path ends on 17, 18, 19, 20, 21 or a bust.

The answer is a short list of chances. For example, with a 6 showing in a fresh 8-deck shoe where the dealer stands on soft 17, the dealer busts 42.3% of the time and finishes on exactly 17 16.6% of the time.

One detail matters: at an American table the dealer checks for blackjack before you play. If you are still playing against an ace, the face-down card cannot be a ten, so tens are left out of that first draw (and aces are left out under a ten).

```math
D(h, S) = \begin{cases} \text{final total of } h & \text{if the dealer stands} \\ \sum_{v} P_S(v)\, D(h + v,\ S - v) & \text{otherwise} \end{cases}
```

- **h** is the dealer's hand so far, starting with the upcard.
- **S** is the set of unseen cards.
- **D(h, S)** is the dealer's chance of each final result (17, 18, 19, 20, 21 or bust) from hand h.
- **P<sub>S</sub>(v)** is the chance of drawing a v from S, as in Step 1.
- **h + v** is the hand after drawing a v, and **S − v** is the unseen cards with that v taken out.
- **Σ<sub>v</sub>** means: do this for every card value and add the results.

Read aloud: if the dealer stands, the result is known. Otherwise, take each possible next card, multiply its chance by what happens after it, and add them up. The same hand and shoe come up many times, so each answer is remembered once worked out.

## Step 3: valuing each move

With the dealer's chances known, each of your moves gets a value: what it wins or loses on average. The engine works out every move you are allowed and picks the highest.

**Stand.** You win if the dealer busts or finishes below you, and lose if they finish above you. Standing on 16 can only win when the dealer busts, because every finished dealer hand is at least 17.

```math
EV_{\text{stand}}(t) = P(\text{dealer busts}) + P(\text{dealer} < t) - P(\text{dealer} > t)
```

- **t** is your total.
- **EV** stands for expected value: the average result of the move, in bets.
- Each **P** is a dealer chance from Step 2: you win a bet when the dealer busts or finishes below t, and lose a bet when they finish above t. A tie returns your bet, so it adds nothing.

Example: on 16 against a 10 in a fresh shoe, the dealer busts about 23% of the time and finishes on 17 or more the other 77%, so standing is worth about 0.23 − 0.77 = −0.54.

**Hit.** Take one card, then carry on as well as possible from the new hand: stand if that is better, or hit again if that is better. Each possible card is weighted by its chance, and the shoe loses that card for the next step.

```math
EV_{\text{hit}}(h, S) = \sum_{v} P_S(v)\, \text{Best}(h + v,\ S - v)
```

```math
\text{Best}(h, S) = \begin{cases} -1 & \text{if } h \text{ is bust} \\ \max\big(EV_{\text{stand}}(h),\ EV_{\text{hit}}(h, S)\big) & \text{otherwise} \end{cases}
```

- **h** is your hand and **S** the unseen cards.
- **Best(h, S)** is the value of playing on as well as possible: −1 if the hand has bust, otherwise whichever is higher of standing now or hitting again.
- The two formulas use each other: hitting looks one card ahead, and Best decides at each new hand whether to stop or look another card ahead. It always ends, because every hand either stands or busts within a few cards.

**Double.** Exactly one more card, with twice the money on it, so the result counts twice.

```math
EV_{\text{double}}(h, S) = 2 \sum_{v} P_S(v)\, EV_{\text{stand}}(h + v)
```

- The **2** is there because doubling puts a second bet on the hand, so every win and loss counts twice.
- The hand stands after its one card, so its value is the stand value of the new total, **h + v**.

**Split.** Each card of the pair starts its own hand with its own bet, draws a second card, and is played as well as possible. Split aces get one card each and must stand unless the table allows more.

```math
EV_{\text{split}} = 2 \sum_{v} P_S(v)\, \text{Best}(c + v,\ S - v)
```

- **c** is the card value of the pair you split, for example 8 for a pair of 8s.
- The **2** is there because a split makes two hands, each with its own bet.
- Each hand starts as **c** plus one drawn card **v**, then is played as well as possible (Best).

**Surrender.** You give up half your bet, so its value is always exactly −0.5.

## Step 4: insurance, the simplest case

Insurance is a side bet that the dealer's face-down card is a ten. It pays 2 to 1, so it wins money on average only when tens make up more than a third of the unseen cards.

```math
EV_{\text{insurance}} = 2 \cdot P(10) - \big(1 - P(10)\big) = 3\,P(10) - 1
```

- **P(10)** is the chance the face-down card is a ten, from Step 1.
- **2 · P(10)** is what you win: 2 bets, as often as the card is a ten.
- **1 − P(10)** is how often it is not a ten, when you lose the 1-bet insurance stake.
- Simplified, that is **3 · P(10) − 1**.

That is above zero exactly when P(10) is above 1/3. A fresh 8-deck shoe has 128 tens in 416 cards, 30.8%, so you decline. A Hi-Lo counter's rule, insure at a true count of +3, is an estimate of when that third has been passed; with exact knowledge you simply check.

## Worked example: 16 against a 10

On a fresh shoe, 16 against a dealer's 10 is almost a coin flip between hitting and standing: hitting loses 53.6% of a bet on average and standing 54.1%, so the chart says hit. Remove a handful of 2s, 3s and 4s and the answer changes.

![Standing on 16 against a 10 beats hitting once about 4 low cards are gone](sixteen-vs-ten.png)

*HackJack exact calculation · player 10 and 6 against a dealer 10, dealer stands on soft 17, no surrender.*

Both moves get worse as low cards leave, but hitting gets worse faster: with fewer small cards left, a hit is more likely to bust you. Standing loses less ground, because the dealer, who must draw to 17, is also more likely to bust. A Hi-Lo counter makes this same switch at a true count of 0; the exact method makes it for every hand, from exactly which cards are gone.

## Betting: what each card is worth

Deciding how much to bet means knowing your edge before the cards are dealt. Working that out exactly would mean repeating Steps 1–3 for every possible starting hand, which is too slow to do every round. So betting uses a shortcut: each card value has a weight, the change in your edge when that card is missing from the shoe. Add up the weights of what has gone, and you have a close estimate of your edge.

The weights were measured, not copied from a book: HackJack played 200 million rounds and found, by regression, how much each missing card changed the results. Each weight is in percentage points, for one card of that value per deck missing beyond its normal share, and every one is accurate to within about ±0.02.

| Card | Weight (points) | Hi-Lo tag | Wong Halves tag |
| --- | --- | --- | --- |
| 2 | +0.37 | +1 | +0.5 |
| 3 | +0.43 | +1 | +1 |
| 4 | +0.57 | +1 | +1 |
| 5 | +0.70 | +1 | +1.5 |
| 6 | +0.45 | +1 | +1 |
| 7 | +0.27 | 0 | +0.5 |
| 8 | −0.05 | 0 | 0 |
| 9 | −0.22 | 0 | −0.5 |
| 10, J, Q, K | −0.49 | −1 | −1 |
| Ace | −0.56 | −1 | −1 |

A missing 5 helps you most and a missing ace hurts most. Hi-Lo rounds these to +1, 0 and −1, so it treats a 2 like a 5 and ignores the 7 and 9. Wong Halves, the engine's other count, follows the weights much more closely, which is why it is the more accurate (and harder) count.

The estimate is a sum over the card values:

```math
\text{edge} \approx \text{edge}_0 + \sum_{v} w_v\, f_v
```

- **edge<sub>0</sub>** is your edge on a fresh shoe: −0.44% at this table.
- **w<sub>v</sub>** is the weight for value v from the table above.
- **f<sub>v</sub>** is how many cards of value v per deck are missing beyond their normal share. It is positive when the shoe is short of v and negative when it holds extra.

Example: if the shoe is short one 5 per deck and nothing else has shifted, the estimate is −0.44% + 0.70% = +0.26%, so you now have the edge.

The bet then follows the same 1–12 unit ramp as the Hi-Lo player, so any difference in results comes from the better estimate, not a bigger spread.

## Results: how much better than Hi-Lo

Perfect information raises the player's edge from +0.38% with Hi-Lo to +0.65%, and almost all of the gain comes from playing each hand exactly, not from betting. Each strategy below played 10 million rounds of the same 8-deck game (dealer stands on soft 17, 3:2, 75% of the shoe dealt) with the same 1–12 unit bet spread.

| Strategy | Player edge | Rounds before the edge reliably shows |
| --- | --- | --- |
| Basic strategy, same bet every hand | −0.45% ± 0.04 | never: no edge |
| Hi-Lo: bet ramp, Illustrious 18 and Fab 4 index plays | +0.38% ± 0.06 | about 233,000 |
| Exact play, same bet every hand | −0.30% ± 0.04 | never: no edge |
| Hi-Lo bet ramp, exact play | +0.60% ± 0.06 | about 93,000 |
| Perfect: bets from the card weights, exact play | +0.65% ± 0.06 | about 81,000 |

The ± figures are the simulation's margin of error (one standard error). Full report: [`packages/sim/reports/perfect-8d.md`](../packages/sim/reports/perfect-8d.md).

- **Playing exactly is worth about 0.23 points.** Hi-Lo with its 18 index plays makes a handful of count-based changes from one number; the exact method adjusts every hand to exactly which cards are gone. Even at a flat bet it trims the house edge from 0.45% to 0.30%.
- **Betting from the card weights adds only about 0.05 points,** which is within the margin of error. Hi-Lo already tracks your edge well for betting, so a better estimate barely changes how much you bet.
- **The edge shows up almost three times sooner.** The rounds needed before the edge reliably outweighs the swings fall from about 233,000 to about 81,000.

For a person, the practical lesson is that playing decisions are where a simple count leaves the most on the table.

## Shortcuts, limits and checks

Two shortcuts keep each decision under a millisecond, which is what lets the simulator play millions of rounds. Most published blackjack analysers use the same ones.

- **Dealer odds once per decision.** The cards you draw while hitting slightly change what the dealer will draw later; the engine works the dealer's odds out once and ignores that tiny effect.
- **Splits as two separate hands.** Each split hand is valued on its own, without splitting again.

How it was checked:

- **Dealer odds** match the [Wizard of Odds dealer tables](https://wizardofodds.com/games/blackjack/dealer-odds-blackjack-us-rules/) (1 and 8 decks, dealer standing or hitting on soft 17) to five decimal places.
- **Decisions** on a fresh 8-deck shoe match the basic strategy chart in 1,079 of 1,080 cases. The one difference, A-2 against a 5, is a genuine near-tie worth 0.0006 of a bet.
- **Card weights** follow the pattern counting systems are built on, as the table above shows.
