/**
 * Exact-composition edge models, which the `perfect` strategy needs to size its bets. Each is fitted for one
 * rule set. Models fitted by the CLI (`npm run calibrate`) ship with the app; models fitted in the browser are
 * kept in localStorage.
 */
import type { EdgeModel, Rules } from '@bj/engine';
import { edgeModelName } from '@bj/sim/browser';
import pen50 from '@bj/sim/reports/edge-model-8d-s17-pen50.json';
import pen75 from '@bj/sim/reports/edge-model-8d-s17-pen75.json';

export interface StoredModel {
  rules: Rules;
  model: EdgeModel;
  weightErrors?: (number | null)[];
  /** Where it came from: shipped with the app (fitted by the CLI) or fitted in this browser. */
  source: 'bundled' | 'browser';
}

const BUNDLED: StoredModel[] = [pen75, pen50].map((m) => ({ ...(m as Omit<StoredModel, 'source'>), source: 'bundled' as const }));
const STORAGE_KEY = 'hackjack.edgeModels.v1';

function readStored(): Record<string, StoredModel> {
  if (typeof localStorage === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, StoredModel>;
  } catch {
    return {};
  }
}

/** The model for exactly these rules, if one exists: a browser-fitted one first, then a bundled one. */
export function findModel(rules: Rules): StoredModel | undefined {
  const key = edgeModelName(rules);
  return readStored()[key] ?? BUNDLED.find((m) => edgeModelName(m.rules) === key);
}

export function saveModel(rules: Rules, fitted: { model: EdgeModel; weightErrors?: (number | null)[] }): StoredModel {
  const stored: StoredModel = { rules, ...fitted, source: 'browser' };
  if (typeof localStorage !== 'undefined') {
    const all = readStored();
    all[edgeModelName(rules)] = stored;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }
  return stored;
}

/** Every rule set with a model available, for showing the user what is ready. */
export function availableModels(): StoredModel[] {
  const stored = Object.values(readStored());
  const keys = new Set(stored.map((m) => edgeModelName(m.rules)));
  return [...stored, ...BUNDLED.filter((m) => !keys.has(edgeModelName(m.rules)))];
}
