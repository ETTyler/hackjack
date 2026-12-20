'use client';

import { STRATEGY_COLOR, STRATEGY_INFO, formatCompact, formatInt, type SimSettings, type StepState } from '../../../lib/sim';
import { ruleDiff } from './helpers';
import { DEFAULT_RULES } from '@bj/engine';
import { PlanEstimate } from './StepSize';
import type { Rates } from './helpers';
import s from './wizard.module.css';

function listWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export function StepReview({
  settings,
  plan,
  rates,
  problems,
  goTo,
  onStart,
  running,
}: {
  settings: SimSettings;
  plan: StepState[];
  rates: Rates;
  problems: { step: number; text: string }[];
  goTo: (step: number) => void;
  onStart: () => void;
  running: boolean;
}) {
  const r = settings.rules;
  const names = settings.strategies.map((x) => STRATEGY_INFO[x].name);
  const diffs = ruleDiff(DEFAULT_RULES, r);
  const calibrate = plan.find((p) => p.kind === 'calibrate');
  const rows: { group: string; step: number; items: [string, string][] }[] = [
    {
      group: 'Table rules',
      step: 0,
      items: [
        ['Decks', String(r.decks)],
        ['Dealer soft 17', r.dealerHitsSoft17 ? 'Hits (H17)' : 'Stands (S17)'],
        ['Double after split', r.doubleAfterSplit ? 'Yes' : 'No'],
        ['Resplit', r.resplit === 'none' ? 'Once only' : r.resplit === 'four' ? 'Up to 4 hands' : 'Unlimited'],
        ['Resplit aces', r.resplitAces ? 'Yes' : 'No'],
        ['Hit split aces', r.hitSplitAces ? 'Yes' : 'No'],
        ['Surrender', r.surrender === 'late' ? 'Late' : 'None'],
        ['Blackjack pays', r.blackjackPayout === 1.5 ? '3:2' : '6:5'],
        ['Penetration', `${Math.round(r.penetration * 100)}%`],
      ],
    },
    {
      group: 'Strategies',
      step: 1,
      items: settings.strategies.map((x) => [STRATEGY_INFO[x].name, STRATEGY_INFO[x].slow ? 'Exact · slow' : 'Counting · fast']),
    },
    {
      group: 'Run size & bankroll',
      step: 2,
      items: [
        ['Rounds per strategy', formatInt(settings.rounds)],
        ['Seed', String(settings.seed)],
        ['Workers', String(settings.workers)],
        ['Bankroll', `${formatInt(settings.bankroll)} units`],
        ['Session length', `${formatInt(settings.sessionLength)} rounds`],
        ['Edge-model fit rounds', `${formatInt(settings.fitRounds)}${calibrate ? '' : ' (not needed)'}`],
      ],
    },
  ];

  return (
    <div className={s.stepBody}>
      <header className={s.stepIntro}>
        <h1>Ready to deal?</h1>
        <p className={s.reviewLead}>
          {names.length ? (
            <>
              You&apos;ll play <strong>{formatCompact(settings.rounds)} rounds</strong> each of <strong>{listWords(names)}</strong> on{' '}
              {diffs.length ? <>the standard 8-deck shoe but with {listWords(diffs)}</> : <>the standard 8-deck S17 shoe with 75% penetration</>}
              , with a <strong>{formatInt(settings.bankroll)}-unit</strong> bankroll in sessions of {formatCompact(settings.sessionLength)} rounds.
              {calibrate && (
                <>
                  {' '}
                  First, a <strong>{formatCompact(calibrate.rounds)}-round calibration</strong> fits the edge model perfect play needs for
                  these rules.
                </>
              )}
            </>
          ) : (
            'No strategies chosen yet.'
          )}
        </p>
      </header>

      {problems.length > 0 && (
        <div className={s.problems} role="alert">
          <strong>Fix these before starting:</strong>
          <ul>
            {problems.map((p) => (
              <li key={p.text}>
                {p.text}{' '}
                <button type="button" className={s.inlineLink} onClick={() => goTo(p.step)}>
                  Go to step {p.step + 1}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={s.reviewLayout}>
        <div className={s.reviewGroups}>
          {rows.map((g) => (
            <section key={g.group} className={s.reviewGroup}>
              <div className={s.reviewHead}>
                <h2>{g.group}</h2>
                <button type="button" className={s.inlineLink} onClick={() => goTo(g.step)}>
                  Edit
                </button>
              </div>
              <dl className={s.reviewList}>
                {g.items.map(([k, v]) => (
                  <div key={k}>
                    <dt>
                      {g.step === 1 && (
                        <span
                          className={s.swatch}
                          style={{ background: STRATEGY_COLOR[settings.strategies.find((x) => STRATEGY_INFO[x].name === k)!] }}
                          aria-hidden
                        />
                      )}
                      {k}
                    </dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <aside className={s.reviewAside}>
          <PlanEstimate plan={plan} workers={settings.workers} rates={rates} compact />
          <button type="button" className={s.startBtn} disabled={problems.length > 0 || running} onClick={onStart}>
            {running ? 'A simulation is running…' : 'Start simulation'}
          </button>
          <p className={s.estNote}>You can stop at any time; finished strategies keep their results.</p>
        </aside>
      </div>
    </div>
  );
}
