import type { Metadata } from 'next';
import { MissionControl } from '../../../components/sim-options/option3/MissionControl';

export const metadata: Metadata = { title: 'Simulator · Option 3 · HackJack Trainer' };

/** Option 3: a mission-control terminal for the browser simulator. */
export default function SimulatorOption3Page() {
  return <MissionControl />;
}
