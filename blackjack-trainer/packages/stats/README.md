# packages/stats

Phase 6 skeleton: what the trainer records and the figures a dashboard shows.

- `src/records.ts` record shapes, one per planned Postgres table: sessions, rounds, decisions, count checks, drills.
- `src/store.ts` the `StatsStore` interface and an in-memory store, so the dashboard can be built before the database exists.
- `src/summary.ts` headline figures: decision accuracy, accuracy on count-dependent plays, count-check accuracy, most common mistakes.

Next: a Postgres store with Drizzle implementing `StatsStore`, the web app writing records as you play, and a dashboard page.
