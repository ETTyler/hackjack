# Roadmap

Gate: the engine must pass simulation (phase 2) before any vision work starts.

## Phase 1 — Engine + strategy tables (weeks 1–2)
- [x] Monorepo scaffold, TypeScript strict, Vitest
- [x] Cards, seeded RNG, configurable rules, shoe with cut card and decks-remaining estimate
- [x] Hand evaluation (soft/hard, naturals, pairs)
- [x] Hi-Lo and Wong Halves running/true count
- [x] Basic strategy generated from rules (S17/H17, DAS, late surrender, resplit limits via canSplit)
- [x] Illustrious 18, Fab 4, insurance index
- [x] Count-based bet ramp (1–12 units)
- [x] Verify every deviation index against a published source (Wizard of Odds Hi-Lo guide: all 18 + Fab 4 match)
- [x] H17 deviation indices (Blackjack Trainer H17 chart, cross-checked with blackjackstrategy.io)
- [x] Full chart tests: every cell of the S17 and H17 charts (DAS / no DAS, surrender / none), checked against Wizard of Odds 4–8 deck strategy
- [x] Round engine: deal, insurance, splits/resplits up to the rule limit, dealer play, settlement incl. 3:2 / 6:5

## Phase 2 — Simulator validation (weeks 2–3)
- [x] Monte Carlo runner on Node worker threads, seeded (`packages/sim`; result independent of core count)
- [x] Flat-bet control: house edge near published figures per rule set (100M rounds each; 9/9 checks pass vs Wizard of Odds rule variations; see `packages/sim/reports/validation.md`)
- [x] Bet-ramp runs: EV/100 hands, player edge, SD/100, N0, risk of ruin, max drawdown (`packages/sim/reports/counter-default.txt`)
- [x] Rule-toggle comparison report (`packages/sim/reports/counter-rules.md`)
- [x] Perfect-information comparison: exact play and exact-composition betting against Hi-Lo (`packages/sim/reports/perfect-8d.md`, explained in `docs/perfect-play-maths.md`)

## Phase 3 — Practice table + trainer UI (weeks 3–5)
- [x] Next.js app consuming @bj/engine (`apps/web`, Next 16, React 19)
- [x] Play-chips table, live-dealer-style pacing, rule settings panel
- [x] Trainer overlay: commit-then-reveal (Test mode), counts toggle with count check, bet suggestion
- [x] Drills: count down a deck, true-count conversion, deviation flashcards
- [ ] Live-dealer touches from the overview: a betting timer and a visible discard area
- [ ] Full-shoe drill: play a whole shoe on the practice table, graded hand by hand
- [ ] Perfect-composition mode in the trainer: show the EV gap between the best and second-best move (`moveValues` already calculates the EVs)

## Phase 4 — Vision model from public datasets (weeks 5–6)
The model trains on public datasets of labelled real-card photos, because screenshots of the web table are too
clean and uniform to transfer to a camera. The table screenshots stay as a test harness with exact answers.
- [ ] FastAPI service, WebSocket stream (scaffolded: service, /detect, /stream, pluggable detector with optional Ultralytics; needs a trained model)
- [x] Test harness: engine-labelled screenshots from the practice table (`npm run capture`), for checking tracking and count drift, not for training
- [ ] Import a public dataset (Augmented Startups Playing Cards: public domain, 10,100 images, corner-index boxes), mapping `10` to `T`
- [ ] Label 100–200 frames of your own deck under the camera as the validation set
- [ ] Train a first YOLO model; report precision/recall on your validation frames (metrics implemented in `hackjack_vision.metrics`)
- [ ] Switch the test harness to corner-index boxes to match the model
- [ ] Export the model to ONNX, so it can also run in the browser with ONNX Runtime Web (later, optional)

## Phase 5 — Vision on real cards (weeks 6–8)
- [ ] Camera capture over a dealing mat, frame-to-frame tracking (skeleton: `tracking.py` interface, web `lib/vision-client.ts`)
- [ ] Real-cards mode: the practice table mirrors the cards the camera confirms, so physical dealing drives the session
- [ ] Tap-to-correct fallback, corrections saved as training data (skeleton: `corrections.py` record store)
- [ ] Drift target: zero in 95% of shoes

## Phase 6 — Drills, stats, write-up (weeks 8–9)
- [ ] Stats store (Postgres/Drizzle), dashboard (skeleton: `packages/stats` records, store interface, in-memory store, summaries)
- [ ] Save mistakes from table and drill sessions to the store, so they persist between sessions
- [ ] Dashboard views: accuracy per drill, most-missed deviations, counting speed, drift over time
- [ ] Portfolio write-up with simulator and drift results

## Open questions from the project overview
- [x] Surrender on by default? Decided: off (`surrender: 'none'` in the default rules), configurable on the table
- [x] Python vision service or in-browser model? Decided: Python service (FastAPI) first; ONNX in the browser stays a later option
- [x] Perfect composition mode in version 1? Decided: built for the simulator (phase 2); trainer display still open (phase 3)
