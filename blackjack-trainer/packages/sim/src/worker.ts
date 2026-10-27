import { parentPort } from 'node:worker_threads';
import { playChunk, type Job } from './play';

parentPort?.on('message', (job: Job) => parentPort?.postMessage(playChunk(job)));
