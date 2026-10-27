import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NavLinks } from '../components/NavLinks';
import './globals.css';

export const metadata: Metadata = {
  title: 'HackJack Trainer',
  description: 'Blackjack card-counting practice table and drills. Play chips only.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <span className="brand">HackJack</span>
          <NavLinks />
          <span className="play-chips">Play chips only · no real money</span>
        </header>
        <main className="site-main">{children}</main>
      </body>
    </html>
  );
}
