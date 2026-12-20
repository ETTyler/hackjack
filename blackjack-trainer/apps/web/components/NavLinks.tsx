'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Table' },
  { href: '/drills', label: 'Drills' },
  { href: '/simulator', label: 'Simulator' },
] as const;

export function NavLinks() {
  const path = usePathname();
  const isOn = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  return (
    <nav aria-label="Main">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={isOn(l.href) ? 'nav-link is-on' : 'nav-link'} aria-current={isOn(l.href) ? 'page' : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
