import type { Metadata } from 'next';
import { CasinoFloor } from '../../../components/sim-options/option7/CasinoFloor';

export const metadata: Metadata = { title: 'Simulator · Option 7 · HackJack Trainer' };

export default function SimulatorOption7Page() {
  return <CasinoFloor />;
}
