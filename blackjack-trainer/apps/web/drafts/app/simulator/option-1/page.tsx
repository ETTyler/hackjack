import type { Metadata } from 'next';
import { AnalystDashboard } from '../../../components/sim-options/option1/AnalystDashboard';

export const metadata: Metadata = { title: 'Simulator · Option 1 · HackJack Trainer' };

export default function SimulatorOption1Page() {
  return <AnalystDashboard />;
}
