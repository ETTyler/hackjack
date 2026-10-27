# apps/web

Next.js practice table, trainer overlay and drills, built on `@bj/engine`. Play chips only.

```bash
npm run web        # from the repo root: http://localhost:3000
npm test           # includes this app's logic tests
```

- `app/` pages: `/` the table, `/drills` the drills.
- `lib/table.ts` the table's state (shoe, count, round, bankroll, grading), plain TypeScript with tests in `test/`.
- `lib/useTable.ts` the React hook that reveals cards one at a time and pays each round once every card is shown.
- `lib/drills.ts` question generators for the drills, also tested.
- `components/` the felt, cards, controls, trainer panel, settings and drills.

The engine ships as TypeScript source, so `next.config.ts` lists it in `transpilePackages`.
