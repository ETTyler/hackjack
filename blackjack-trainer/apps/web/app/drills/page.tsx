import type { Metadata } from 'next';
import { Drills } from '../../components/drills/Drills';

export const metadata: Metadata = { title: 'Drills · HackJack Trainer' };

export default function DrillsPage() {
  return <Drills />;
}
