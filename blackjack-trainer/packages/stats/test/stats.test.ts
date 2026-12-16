import { describe, expect, it } from 'vitest';
import { MemoryStore, summarize, type DecisionRecord } from '../src';

const at = '2026-12-16T12:00:00Z';
const decision = (over: Partial<DecisionRecord>): DecisionRecord => ({
  sessionId: 's1', at, kind: 'move', chosen: 'hit', best: 'hit', correct: true, fromCount: false, trueCount: 0, ...over,
});

describe('stats store and summary', () => {
  it('summarises rounds, accuracy, count accuracy and common mistakes', async () => {
    const store = new MemoryStore();
    await store.addSession({ id: 's1', startedAt: at, rules: '8 decks S17', mode: 'test' });
    await store.addRound({ sessionId: 's1', at, bet: 10, net: 15, trueCount: 0.4 });
    await store.addRound({ sessionId: 's1', at, bet: 20, net: -20, trueCount: 2.1 });
    await store.addDecision(decision({}));
    await store.addDecision(decision({ chosen: 'hit', best: 'stand', correct: false, fromCount: true }));
    await store.addDecision(decision({ chosen: 'hit', best: 'stand', correct: false, fromCount: true }));
    await store.addDecision(decision({ chosen: 'stand', best: 'double', correct: false }));
    await store.addCountCheck({ sessionId: 's1', at, answer: 3, actual: 3 });
    await store.addCountCheck({ sessionId: 's1', at, answer: 1, actual: 2 });

    expect(summarize(await store.snapshot())).toEqual({
      rounds: 2,
      net: -5,
      accuracy: 0.25,
      countAccuracy: 0,
      countCheckAccuracy: 0.5,
      commonMistakes: [
        { mistake: 'hit → stand', times: 2 },
        { mistake: 'stand → double', times: 1 },
      ],
    });
  });

  it('reports no accuracy rather than 0% when nothing is recorded', async () => {
    const s = summarize(await new MemoryStore().snapshot());
    expect(s).toMatchObject({ rounds: 0, net: 0, accuracy: null, countAccuracy: null, countCheckAccuracy: null, commonMistakes: [] });
  });

  it('snapshots are copies, not live views', async () => {
    const store = new MemoryStore();
    const before = await store.snapshot();
    await store.addDrill({ at, drill: 'count', correct: true, seconds: 40 });
    expect(before.drills).toHaveLength(0);
  });
});
