import { rankValue } from '../cards';
import { evaluate, isPair } from '../hand';
import type { Action, DecisionContext, Recommendation } from './types';

/**
 * Multi-deck (4–8 decks) basic strategy, generated from the rule set.
 * Dealer upcard is 2–11, where 11 = ace.
 */
export function basicStrategy(ctx: DecisionContext): Recommendation {
  const up = rankValue(ctx.dealerUp);
  const h17 = ctx.rules.dealerHitsSoft17;
  const { total, soft } = evaluate(ctx.cards);

  if (ctx.canSurrender && ctx.rules.surrender === 'late') {
    const surrender = basicSurrender(ctx, total, soft, up);
    if (surrender) return surrender;
  }

  if (ctx.canSplit && isPair(ctx.cards)) {
    const pairValue = rankValue(ctx.cards[0]!);
    if (shouldSplit(pairValue, up, ctx.rules.doubleAfterSplit)) {
      return basic('split', `split ${label(pairValue)}s vs ${label(up)}`);
    }
  }

  return soft ? softTotal(total, up, h17, ctx.canDouble) : hardTotal(total, up, h17, ctx.canDouble);
}

function basicSurrender(ctx: DecisionContext, total: number, soft: boolean, up: number): Recommendation | null {
  if (soft || ctx.cards.length !== 2) return null;
  const h17 = ctx.rules.dealerHitsSoft17;
  const eightEights = isPair(ctx.cards) && ctx.cards[0] === '8';
  // 8,8 is split rather than surrendered, except vs A under H17.
  if (eightEights && ctx.canSplit && !(h17 && up === 11)) return null;
  const hit =
    (total === 16 && (up === 9 || up === 10 || up === 11)) ||
    (total === 15 && (up === 10 || (h17 && up === 11))) ||
    (total === 17 && h17 && up === 11);
  return hit ? basic('surrender', `surrender hard ${total} vs ${label(up)}`) : null;
}

function shouldSplit(pair: number, up: number, das: boolean): boolean {
  switch (pair) {
    case 11: return true;
    case 10: return false;
    case 9: return (up >= 2 && up <= 6) || up === 8 || up === 9;
    case 8: return true;
    case 7: return up <= 7;
    case 6: return das ? up <= 6 : up >= 3 && up <= 6;
    case 5: return false;
    case 4: return das && (up === 5 || up === 6);
    case 3:
    case 2: return das ? up <= 7 : up >= 4 && up <= 7;
    default: return false;
  }
}

function softTotal(total: number, up: number, h17: boolean, canDouble: boolean): Recommendation {
  const name = `soft ${total} vs ${label(up)}`;
  if (total >= 20) return basic('stand', name);
  if (total === 19) return h17 && up === 6 ? doubleOr('stand', canDouble, name) : basic('stand', name);
  if (total === 18) {
    if (up >= (h17 ? 2 : 3) && up <= 6) return doubleOr('stand', canDouble, name);
    if (up === 2 || up === 7 || up === 8) return basic('stand', name);
    return basic('hit', name);
  }
  if (total === 17) return up >= 3 && up <= 6 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  if (total === 15 || total === 16) return up >= 4 && up <= 6 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  if (total === 13 || total === 14) return up === 5 || up === 6 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  return basic('hit', name); // soft 12 (unsplittable aces)
}

function hardTotal(total: number, up: number, h17: boolean, canDouble: boolean): Recommendation {
  const name = `hard ${total} vs ${label(up)}`;
  if (total >= 17) return basic('stand', name);
  if (total >= 13) return basic(up <= 6 ? 'stand' : 'hit', name);
  if (total === 12) return basic(up >= 4 && up <= 6 ? 'stand' : 'hit', name);
  if (total === 11) return up <= 10 || h17 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  if (total === 10) return up <= 9 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  if (total === 9) return up >= 3 && up <= 6 ? doubleOr('hit', canDouble, name) : basic('hit', name);
  return basic('hit', name);
}

function doubleOr(fallback: Action, canDouble: boolean, name: string): Recommendation {
  return canDouble ? basic('double', name) : basic(fallback, `${name} (double not allowed)`);
}

function basic(action: Action, reason: string): Recommendation {
  return { action, source: 'basic', reason: `basic strategy: ${action} ${reason}` };
}

export function label(value: number): string {
  return value === 11 ? 'A' : String(value);
}
