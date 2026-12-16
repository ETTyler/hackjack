import type { CountCheckRecord, DecisionRecord, DrillRecord, RoundRecord, SessionRecord } from './records';

/**
 * Where records go. The dashboard reads through this interface, so the in-memory store below can
 * stand in until the Postgres/Drizzle store exists.
 */
export interface StatsStore {
  addSession(record: SessionRecord): Promise<void>;
  addRound(record: RoundRecord): Promise<void>;
  addDecision(record: DecisionRecord): Promise<void>;
  addCountCheck(record: CountCheckRecord): Promise<void>;
  addDrill(record: DrillRecord): Promise<void>;
  snapshot(): Promise<StatsSnapshot>;
}

export interface StatsSnapshot {
  sessions: readonly SessionRecord[];
  rounds: readonly RoundRecord[];
  decisions: readonly DecisionRecord[];
  countChecks: readonly CountCheckRecord[];
  drills: readonly DrillRecord[];
}

export class MemoryStore implements StatsStore {
  private data = { sessions: [] as SessionRecord[], rounds: [] as RoundRecord[], decisions: [] as DecisionRecord[], countChecks: [] as CountCheckRecord[], drills: [] as DrillRecord[] };

  async addSession(record: SessionRecord) {
    this.data.sessions.push(record);
  }
  async addRound(record: RoundRecord) {
    this.data.rounds.push(record);
  }
  async addDecision(record: DecisionRecord) {
    this.data.decisions.push(record);
  }
  async addCountCheck(record: CountCheckRecord) {
    this.data.countChecks.push(record);
  }
  async addDrill(record: DrillRecord) {
    this.data.drills.push(record);
  }
  async snapshot(): Promise<StatsSnapshot> {
    return structuredClone(this.data);
  }
}
