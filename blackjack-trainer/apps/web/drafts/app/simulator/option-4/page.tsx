import type { Metadata } from 'next';
import { StrategyRace } from '../../../components/sim-options/option4/StrategyRace';

export const metadata: Metadata = { title: 'Simulator · Option 4 · HackJack Trainer' };

export default function SimulatorOption4Page() {
  return <StrategyRace />;
}
