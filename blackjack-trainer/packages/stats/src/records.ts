/**
 * What the trainer records, one shape per future Postgres table (phase 6: Postgres + Drizzle).
 * Times are ISO strings; amounts are play chips.
 */

export interface SessionRecord {
  id: string;
  startedAt: string;
  rules: string;
  mode: 'coach' | 'test';
}

export interface RoundRecord {
  sessionId: string;
  at: string;
  bet: number;
  net: number;
  trueCount: number;
}

export interface DecisionRecord {
  sessionId: string;
  at: string;
  kind: 'move' | 'insurance' | 'bet';
  chosen: string;
  best: string;
  correct: boolean;
  /** True when the right answer came from the count: a deviation, the insurance index, a raised bet. */
  fromCount: boolean;
  trueCount: number;
}

export interface CountCheckRecord {
  sessionId: string;
  at: string;
  answer: number;
  actual: number;
}

export interface DrillRecord {
  at: string;
  drill: 'count' | 'true-count' | 'flashcards';
  correct: boolean;
  /** Seconds taken, where the drill times itself. */
  seconds?: number;
}
