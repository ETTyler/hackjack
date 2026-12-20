/// <reference lib="webworker" />
/**
 * One simulator worker. It plays the chunks it is sent, reporting a running tally every few thousand rounds
 * so the page can show live figures, then the final tally.
 */
import { playChunk } from '@bj/sim/browser';
import type { WorkerReply, WorkerRequest } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { chunk, job, every } = e.data;
  try {
    const tally = playChunk(job, (t) => scope.postMessage({ type: 'progress', chunk, tally: t } satisfies WorkerReply), every);
    scope.postMessage({ type: 'done', chunk, tally } satisfies WorkerReply);
  } catch (err) {
    scope.postMessage({ type: 'error', chunk, message: err instanceof Error ? err.message : String(err) } satisfies WorkerReply);
  }
};
