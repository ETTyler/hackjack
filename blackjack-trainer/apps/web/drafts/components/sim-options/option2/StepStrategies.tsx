'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, STRATEGY_ORDER, formatCompact, type StrategyName } from '../../../lib/sim';
import { aboutDuration, estimateStepSeconds, type Rates } from './helpers';
import s from './wizard.module.css';

const PICKS: { name: string; strategies: StrategyName[] }[] = [
  { name: 'Counting vs flat', strategies: ['flat', 'counter'] },
  { name: 'All counting', strategies: ['flat', 'ramp', 'counter'] },
  { name: 'Perfect vs Hi-Lo', strategies: ['flat', 'counter', 'perfect'] },
  { name: 'All exact', strategies: ['exact-flat', 'exact-play', 'perfect'] },
  { name: 'All six', strategies: [...STRATEGY_ORDER] },
];

const GROUPS: { title: string; note: string; ids: StrategyName[] }[] = [
  { title: 'Counting strategies', note: 'Fast — hundreds of thousands of rounds a second per worker.', ids: ['flat', 'ramp', 'counter'] },
  {
    title: 'Exact strategies',
    note: 'Every decision is worked out from the exact cards left in the shoe. About 40× slower, so use fewer rounds.',
    ids: ['exact-flat', 'exact-play', 'perfect'],
  },
];

export function StepStrategies({
  chosen,
  onChange,
  rounds,
  workers,
  rates,
  perfectNeedsModel,
}: {
  chosen: StrategyName[];
  onChange: (v: StrategyName[]) => void;
  rounds: number;
  workers: number;
  rates: Rates;
  perfectNeedsModel: boolean;
}) {
  const toggle = (id: StrategyName) => onChange(chosen.includes(id) ? chosen.filter((c) => c !== id) : STRATEGY_ORDER.filter((x) => x === id || chosen.includes(x)));
  const same = (a: StrategyName[]) => a.length === chosen.length && a.every((x) => chosen.includes(x));

  return (
    <div className={s.stepBody}>
      <header className={s.stepIntro}>
        <h1>Who is playing?</h1>
        <p>
          Choose the strategies to compare. Each one plays the same number of rounds on the same rules and seed, one after another. Include{' '}
          <em>Flat bet</em> as the house-edge baseline so the verdict can say how much each strategy gains over it.
        </p>
      </header>

      <div className={s.presetRow} role="group" aria-label="Quick picks">
        {PICKS.map((p) => (
          <button key={p.name} type="button" className={`${s.preset} ${s.presetSmall} ${same(p.strategies) ? s.presetOn : ''}`} onClick={() => onChange(p.strategies)}>
            <strong>{p.name}</strong>
          </button>
        ))}
      </div>

      {GROUPS.map((g) => (
        <section key={g.title} className={s.stratGroup}>
          <div className={s.groupHead}>
            <h2>{g.title}</h2>
            <span>{g.note}</span>
          </div>
          <div className={s.stratGrid}>
            {g.ids.map((id) => {
              const info = STRATEGY_INFO[id];
              const on = chosen.includes(id);
              const est = estimateStepSeconds({ kind: 'strategy', strategy: id, rounds }, workers, rates);
              return (
                <button
                  key={id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className={`${s.stratCard} ${on ? s.stratOn : ''}`}
                  onClick={() => toggle(id)}
                  style={{ ['--sc' as string]: STRATEGY_COLOR[id] }}
                >
                  <span className={s.stratStripe} aria-hidden />
                  <span className={s.stratTop}>
                    <span className={s.check} aria-hidden>
                      {on ? '✓' : ''}
                    </span>
                    <strong>{info.name}</strong>
                    {info.slow ? <span className={s.badgeSlow}>~40× slower</span> : <span className={s.badgeFast}>Fast</span>}
                  </span>
                  <span className={s.stratDesc}>{info.description}</span>
                  <span className={s.stratMeta}>
                    <span>
                      <em>Decisions</em> {info.play}
                    </span>
                    <span>
                      <em>Bets</em> {info.bet}
                    </span>
                  </span>
                  <span className={s.stratFoot}>
                    {formatCompact(rounds)} rounds ≈ {aboutDuration(est)}
                    {info.needsEdgeModel && (perfectNeedsModel ? ' · needs an edge model first (see step 3)' : ' · edge model ready')}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {chosen.length === 0 && <p className={s.warn}>Choose at least one strategy to continue.</p>}
    </div>
  );
}
