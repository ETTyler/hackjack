'use client';

import { useEffect, useState } from 'react';
import { CountDrill } from './CountDrill';
import { FlashcardDrill } from './FlashcardDrill';
import { TrueCountDrill } from './TrueCountDrill';

const DRILLS = [
  { id: 'count', label: 'Count down a deck', Component: CountDrill },
  { id: 'true-count', label: 'True count', Component: TrueCountDrill },
  { id: 'flashcards', label: 'Deviation flashcards', Component: FlashcardDrill },
] as const;

export function Drills() {
  const [active, setActive] = useState<(typeof DRILLS)[number]['id']>('count');
  // Drills are randomised, so render them on the client only.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const drill = DRILLS.find((d) => d.id === active)!;

  return (
    <div className="drills">
      <div className="tabs" role="tablist" aria-label="Drills">
        {DRILLS.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={d.id === active}
            className={d.id === active ? 'is-on' : ''}
            onClick={() => setActive(d.id)}
          >
            {d.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{mounted ? <drill.Component /> : <div className="loading">Shuffling…</div>}</div>
    </div>
  );
}
