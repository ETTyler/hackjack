import type { Metadata } from 'next';
import { ParameterSweep } from '../../../components/sim-options/option6/LabPage';

export const metadata: Metadata = { title: 'Simulator · Option 6 · HackJack Trainer' };

export default function SimulatorOption6Page() {
  return <ParameterSweep />;
}
