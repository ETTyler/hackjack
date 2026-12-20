import type { Metadata } from 'next';
import { SimulatorWizard } from '../../../components/sim-options/option2/SimulatorWizard';

export const metadata: Metadata = { title: 'Simulator · Option 2 · HackJack Trainer' };

export default function SimulatorOption2Page() {
  return <SimulatorWizard />;
}
