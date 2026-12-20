import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Simulator · HackJack Trainer' };

export default function SimulatorIndex() {
  return (
    <div className="panel" style={{ maxWidth: 880, margin: '24px auto' }}>
      <h1 style={{ marginTop: 0 }}>Simulator designs</h1>
      <p style={{ color: 'var(--muted)' }}>
        The simulator page is being designed. It will run simulations in this browser on Web Workers and give the same
        numbers as the command line for the same settings.
      </p>
      <p>
        Ten unfinished interface drafts are parked in <code>apps/web/drafts</code> while a design is chosen. The browser
        simulator they run on is in <code>apps/web/lib/sim</code>.
      </p>
    </div>
  );
}
