import type { Metadata } from 'next';
import { ABCompare } from '../../../components/sim-options/option10/ABCompare';

export const metadata: Metadata = { title: 'Simulator · Option 10 · HackJack Trainer' };

/** Option 10: A/B split comparison of two configurations, run one after the other on the same seed. */
export default function SimulatorOption10Page() {
  return <ABCompare />;
}
