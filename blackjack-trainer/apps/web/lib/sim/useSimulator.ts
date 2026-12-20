'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { browserWorker, defaultWorkers } from './runner';
import { IDLE, Session, type SessionState, type SimSettings } from './session';

export interface Simulator {
  state: SessionState;
  /** Start a session; ignored while one is running. */
  start(settings: SimSettings): void;
  stop(): void;
  /** Clear finished results. */
  reset(): void;
  /** Suggested worker count for this machine (cores − 1). */
  suggestedWorkers: number;
}

/** React hook around Session, running simulations on browser Web Workers. */
export function useSimulator(): Simulator {
  const [state, setState] = useState<SessionState>(IDLE);
  const session = useRef<Session | null>(null);
  const [suggestedWorkers, setSuggested] = useState(3);

  useEffect(() => {
    setSuggested(defaultWorkers());
    session.current = new Session(browserWorker, setState);
    return () => session.current?.stop();
  }, []);

  const start = useCallback((settings: SimSettings) => {
    const s = session.current;
    if (!s || s.snapshot.status === 'running') return;
    void s.start(settings);
  }, []);
  const stop = useCallback(() => session.current?.stop(), []);
  const reset = useCallback(() => session.current?.reset(), []);

  return { state, start, stop, reset, suggestedWorkers };
}
