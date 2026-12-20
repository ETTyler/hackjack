import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Simulator · HackJack Trainer' };

/** Ten simulator interface designs, all running the same browser simulator (lib/sim). */
const OPTIONS: { n: number; name: string; blurb: string }[] = [
  { n: 1, name: 'Option 1', blurb: '' },
  { n: 2, name: 'Option 2', blurb: '' },
  { n: 3, name: 'Option 3', blurb: '' },
  { n: 4, name: 'Option 4', blurb: '' },
  { n: 5, name: 'Option 5', blurb: '' },
  { n: 6, name: 'Option 6', blurb: '' },
  { n: 7, name: 'Option 7', blurb: '' },
  { n: 8, name: 'Option 8', blurb: '' },
  { n: 9, name: 'Option 9', blurb: '' },
  { n: 10, name: 'Option 10', blurb: '' },
];

export default function SimulatorIndex() {
  return (
    <div className="panel" style={{ maxWidth: 880, margin: '24px auto' }}>
      <h1 style={{ marginTop: 0 }}>Simulator designs</h1>
      <p style={{ color: 'var(--muted)' }}>
        Ten interface options for the same simulator. Each runs in this browser on Web Workers and gives the same numbers as the
        command line for the same settings.
      </p>
      <ol style={{ paddingLeft: 20 }}>
        {OPTIONS.map((o) => (
          <li key={o.n} style={{ margin: '10px 0' }}>
            <Link href={`/simulator/option-${o.n}`} style={{ color: 'var(--accent)' }}>
              {o.name}
            </Link>
            {o.blurb && <span style={{ color: 'var(--muted)' }}> — {o.blurb}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
