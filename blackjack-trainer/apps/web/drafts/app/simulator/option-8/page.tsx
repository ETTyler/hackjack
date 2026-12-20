import type { Metadata } from 'next';
import { SentenceSimulator } from '../../../components/sim-options/option8/SentenceSimulator';

export const metadata: Metadata = { title: 'Simulator · Option 8 · HackJack Trainer' };

export default function SimulatorOption8Page() {
  return <SentenceSimulator />;
}
