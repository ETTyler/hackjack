/** Browser simulator: shared by every simulator page. See README in this folder. */
export * from './runner';
export * from './session';
export * from './models';
export * from './strategies';
export * from './format';
export { useSimulator, type Simulator } from './useSimulator';
export type { StrategyName, Stats, Tally } from '@bj/sim/browser';
export { describeRules, STRATEGY_LABELS } from '@bj/sim/browser';
