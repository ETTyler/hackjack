import type { Metadata } from 'next';
import { RiskLens } from '../../../components/sim-options/option9/RiskLens';

export const metadata: Metadata = { title: 'Simulator · Option 9 · HackJack Trainer' };

export default function SimulatorOption9Page() {
  return <RiskLens />;
}
