import type { StrategyName } from '@bj/sim/browser';

export interface StrategyInfo {
  id: StrategyName;
  /** Short name for buttons, legends and table rows. */
  name: string;
  /** One line on what it does. */
  description: string;
  /** How a decision is made and how the bet is sized, for tooltips and detail views. */
  play: string;
  bet: string;
  /** Exact strategies are about 40 times slower than counting ones. */
  slow: boolean;
  needsEdgeModel: boolean;
}

export const STRATEGY_INFO: Record<StrategyName, StrategyInfo> = {
  flat: {
    id: 'flat',
    name: 'Flat bet',
    description: '1 unit every round, basic strategy. The house-edge control.',
    play: 'Basic strategy, never insures',
    bet: '1 unit',
    slow: false,
    needsEdgeModel: false,
  },
  ramp: {
    id: 'ramp',
    name: 'Bet ramp',
    description: 'Bets 1–12 units from the Hi-Lo true count, still basic strategy.',
    play: 'Basic strategy, never insures',
    bet: 'Hi-Lo ramp, 1–12 units',
    slow: false,
    needsEdgeModel: false,
  },
  counter: {
    id: 'counter',
    name: 'Hi-Lo counter',
    description: 'Bet ramp plus Illustrious 18 and Fab 4 index plays, insurance at +3.',
    play: 'Basic strategy with Hi-Lo index plays',
    bet: 'Hi-Lo ramp, 1–12 units',
    slow: false,
    needsEdgeModel: false,
  },
  'exact-flat': {
    id: 'exact-flat',
    name: 'Exact play, flat bet',
    description: '1 unit, every decision worked out exactly from the cards left.',
    play: 'Exact best move for the cards left',
    bet: '1 unit',
    slow: true,
    needsEdgeModel: false,
  },
  'exact-play': {
    id: 'exact-play',
    name: 'Exact play, Hi-Lo bets',
    description: 'The Hi-Lo bet ramp with exact decisions and insurance.',
    play: 'Exact best move for the cards left',
    bet: 'Hi-Lo ramp, 1–12 units',
    slow: true,
    needsEdgeModel: false,
  },
  perfect: {
    id: 'perfect',
    name: 'Perfect information',
    description: 'Exact decisions, and bets sized from the exact-composition edge estimate.',
    play: 'Exact best move for the cards left',
    bet: 'Ramp from the exact edge estimate',
    slow: true,
    needsEdgeModel: true,
  },
};

/** The order strategies are run and listed in. */
export const STRATEGY_ORDER: readonly StrategyName[] = ['flat', 'ramp', 'counter', 'exact-flat', 'exact-play', 'perfect'];

/**
 * One fixed colour per strategy (dark-surface categorical slots), so a strategy keeps its colour whichever
 * others are selected.
 */
export const STRATEGY_COLOR: Record<StrategyName, string> = {
  flat: '#338ced',
  ramp: '#e76624',
  counter: '#00a888',
  'exact-flat': '#d28e05',
  'exact-play': '#e24d8b',
  perfect: '#9887ef',
};
