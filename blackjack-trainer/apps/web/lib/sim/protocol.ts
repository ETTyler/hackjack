import type { Job, Tally } from '@bj/sim/browser';

/** Page → worker: play one chunk, reporting progress every `every` rounds. */
export interface WorkerRequest {
  chunk: number;
  job: Job;
  every: number;
}

/** Worker → page. */
export type WorkerReply =
  | { type: 'progress'; chunk: number; tally: Tally }
  | { type: 'done'; chunk: number; tally: Tally }
  | { type: 'error'; chunk: number; message: string };

/** The part of a Worker the runner uses, so tests can stand in for it. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  onmessage: ((e: MessageEvent<WorkerReply>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  terminate(): void;
}

export type WorkerFactory = () => WorkerLike;
