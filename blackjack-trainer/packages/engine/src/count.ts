import type { Rank } from './cards';

export interface CountingSystem {
  name: string;
  tag(rank: Rank): number;
}

export const HI_LO: CountingSystem = {
  name: 'Hi-Lo',
  tag(rank) {
    switch (rank) {
      case '2': case '3': case '4': case '5': case '6':
        return 1;
      case '7': case '8': case '9':
        return 0;
      default:
        return -1;
    }
  },
};

const WONG_HALVES_TAGS: Record<Rank, number> = {
  '2': 0.5, '3': 1, '4': 1, '5': 1.5, '6': 1, '7': 0.5, '8': 0, '9': -0.5,
  T: -1, J: -1, Q: -1, K: -1, A: -1,
};

export const WONG_HALVES: CountingSystem = {
  name: 'Wong Halves',
  tag: (rank) => WONG_HALVES_TAGS[rank],
};

export class RunningCount {
  private count = 0;

  constructor(readonly system: CountingSystem = HI_LO) {}

  observe(rank: Rank): void {
    this.count += this.system.tag(rank);
  }

  reset(): void {
    this.count = 0;
  }

  get value(): number {
    return this.count;
  }

  trueCount(decksRemaining: number): number {
    if (decksRemaining <= 0) throw new Error('decksRemaining must be positive');
    return this.count / decksRemaining;
  }
}
