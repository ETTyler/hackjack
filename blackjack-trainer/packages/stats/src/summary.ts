import type { StatsSnapshot } from './store';

const share = (hits: number, total: number) => (total ? hits / total : null);

export interface Summary {
  rounds: number;
  net: number;
  /** Share of decisions right (0 to 1); null with none recorded. */
  accuracy: number | null;
  /** Accuracy on decisions where the count changed the answer: the plays a counter must learn. */
  countAccuracy: number | null;
  countCheckAccuracy: number | null;
  /** The decisions most often wrong, as "chosen → best", most frequent first. */
  commonMistakes: { mistake: string; times: number }[];
}

/** The figures a dashboard leads with. */
export function summarize(s: StatsSnapshot, mistakes = 5): Summary {
  const fromCount = s.decisions.filter((d) => d.fromCount);
  const wrong = new Map<string, number>();
  for (const d of s.decisions) if (!d.correct) wrong.set(`${d.chosen} → ${d.best}`, (wrong.get(`${d.chosen} → ${d.best}`) ?? 0) + 1);
  return {
    rounds: s.rounds.length,
    net: s.rounds.reduce((sum, r) => sum + r.net, 0),
    accuracy: share(s.decisions.filter((d) => d.correct).length, s.decisions.length),
    countAccuracy: share(fromCount.filter((d) => d.correct).length, fromCount.length),
    countCheckAccuracy: share(s.countChecks.filter((c) => c.answer === c.actual).length, s.countChecks.length),
    commonMistakes: [...wrong].map(([mistake, times]) => ({ mistake, times })).sort((a, b) => b.times - a.times).slice(0, mistakes),
  };
}
