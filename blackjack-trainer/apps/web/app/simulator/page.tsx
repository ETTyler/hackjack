import type { Metadata } from 'next';
import { SimulatorPage } from '../../components/simulator/SimulatorPage';

export const metadata: Metadata = { title: 'Simulator · HackJack Trainer' };

export default function Simulator() {
  return <SimulatorPage />;
}
