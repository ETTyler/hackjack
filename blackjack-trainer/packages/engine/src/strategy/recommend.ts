import { basicStrategy } from './basic';
import { deviationIndex, findPlayDeviation, findSurrenderDeviation } from './deviations';
import type { DecisionContext, Recommendation } from './types';

/**
 * Optimal play for a hand. Without a true count this is pure basic strategy;
 * with one, Fab 4 and Illustrious 18 index plays override basic where they apply.
 */
export function recommend(ctx: DecisionContext, trueCount?: number): Recommendation {
  if (trueCount === undefined) return basicStrategy(ctx);

  const tc = trueCount.toFixed(1);

  if (ctx.canSurrender && ctx.rules.surrender === 'late') {
    const fab = findSurrenderDeviation(ctx);
    if (fab && trueCount >= deviationIndex(fab, ctx.rules)) {
      const index = deviationIndex(fab, ctx.rules);
      return { action: 'surrender', source: 'deviation', reason: `deviation: surrender ${fab.name} at true count ${tc} (index ${index})` };
    }
    if (!fab) {
      const basic = basicStrategy(ctx);
      if (basic.action === 'surrender') return basic;
    }
  }

  const noSurrender = { ...ctx, canSurrender: false };
  const dev = findPlayDeviation(noSurrender);
  if (dev) {
    const index = deviationIndex(dev, ctx.rules);
    const action = trueCount >= index ? dev.atOrAbove : dev.below;
    const base = basicStrategy(noSurrender);
    if (action !== base.action) {
      return { action, source: 'deviation', reason: `deviation: ${action} ${dev.name} at true count ${tc} (index ${index})` };
    }
    return base;
  }

  return basicStrategy(noSurrender);
}
