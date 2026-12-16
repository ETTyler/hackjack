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

## Phase 3 — Practice table + trainer UI (weeks 3–5)
- [x] Next.js app consuming @bj/engine (`apps/web`, Next 16, React 19)
- [x] Play-chips table, live-dealer-style pacing, rule settings panel
- [x] Trainer overlay: commit-then-reveal (Test mode), counts toggle with count check, bet suggestion
- [x] Drills: count down a deck, true-count conversion, deviation flashcards

## Phase 4 — Vision on synthetic frames (weeks 5–6)
- [ ] FastAPI + YOLOv8 service, WebSocket stream (scaffolded: service, /detect, /stream, pluggable detector with optional Ultralytics; needs a trained model)
- [x] Screenshot pipeline from the practice table with engine labels (`npm run capture`, YOLO export in `hackjack_vision.dataset`)
- [ ] Precision/recall and count-drift metrics (implemented in `hackjack_vision.metrics`; to run once a model is trained)

## Phase 5 — Vision on real cards (weeks 6–8)
- [ ] Camera capture over a dealing mat, frame-to-frame tracking (skeleton: `tracking.py` interface, web `lib/vision-client.ts`)
- [ ] Tap-to-correct fallback, corrections saved as training data (skeleton: `corrections.py` record store)
- [ ] Drift target: zero in 95% of shoes

## Phase 6 — Drills, stats, write-up (weeks 8–9)
- [ ] Stats store (Postgres/Drizzle), dashboard (skeleton: `packages/stats` records, store interface, in-memory store, summaries)
- [ ] Portfolio write-up with simulator and drift results
