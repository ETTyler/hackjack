'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Session, browserWorker, type SessionState } from '../../../lib/sim';
import { buildJobs, sweepPoints, type Job, type LabSettings, type SweepPoint } from './sweep';

export type SweepStatus = 'idle' | 'running' | 'done' | 'stopped' | 'error';

export interface SweepRun {
  status: SweepStatus;
  /** Settings frozen when the sweep started. */
  lab: LabSettings | null;
  points: SweepPoint[];
  jobs: Job[];
  /** Latest state of each job's session (null until it starts). */
  states: (SessionState | null)[];
  /** Index of the running job, or -1. */
  current: number;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

const IDLE_RUN: SweepRun = { status: 'idle', lab: null, points: [], jobs: [], states: [], current: -1, error: null, startedAt: null, finishedAt: null };

/** Runs a sweep: one lib/sim Session per job, one after another. */
export function useSweep() {
  const [run, setRun] = useState<SweepRun>(IDLE_RUN);
  const session = useRef<Session | null>(null);
  const stopped = useRef(false);
  const running = useRef(false);

  useEffect(
    () => () => {
      stopped.current = true;
      session.current?.stop();
    },
    [],
  );

  const start = useCallback(async (lab: LabSettings) => {
    if (running.current) return;
    const points = sweepPoints(lab.sweep);
    const jobs = buildJobs(lab, points);
    if (!jobs.length) return;
    running.current = true;
    stopped.current = false;
    setRun({ status: 'running', lab, points, jobs, states: jobs.map(() => null), current: 0, error: null, startedAt: Date.now(), finishedAt: null });

    let status: SweepStatus = 'done';
    let error: string | null = null;
    for (let j = 0; j < jobs.length; j++) {
      if (stopped.current) {
        status = 'stopped';
        break;
      }
      const s = new Session(browserWorker, (state) =>
        setRun((r) => {
          const states = r.states.slice();
          states[j] = state;
          return { ...r, states };
        }),
      );
      session.current = s;
      setRun((r) => ({ ...r, current: j }));
      let final: SessionState;
      try {
        final = await s.start(jobs[j]!.settings);
      } catch (e) {
        status = 'error';
        error = e instanceof Error ? e.message : String(e);
        break;
      }
      if (final.status === 'stopped') {
        status = 'stopped';
        break;
      }
      if (final.status === 'error') {
        status = 'error';
        error = final.error;
        break;
      }
    }
    session.current = null;
    running.current = false;
    setRun((r) => ({ ...r, status, error, current: -1, finishedAt: Date.now() }));
  }, []);

  const stop = useCallback(() => {
    stopped.current = true;
    session.current?.stop();
  }, []);

  const reset = useCallback(() => {
    if (running.current) return;
    setRun(IDLE_RUN);
  }, []);

  return { run, start, stop, reset };
}
