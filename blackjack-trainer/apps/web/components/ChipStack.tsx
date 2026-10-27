import { chipTier, toChips, type Denomination } from '../lib/chips';
import { chips as formatChips } from '../lib/format';

const MAX_SHOWN = 10;

interface Props {
  /** The chips to stack, bottom first; or give `amount` to stack the fewest chips that make it. */
  chips?: readonly Denomination[];
  amount?: number;
  size?: 'sm' | 'md';
  /**
   * live: a newly added chip drops onto the stack. pay: the stack slides in from the dealer.
   * sweep: the stack is taken away toward the dealer.
   */
  motion?: 'live' | 'pay' | 'sweep' | 'none';
}

/**
 * A stack of casino chips, offset so each chip's edge shows. The top chip shows the stack's total,
 * coloured by the largest denomination the total reaches, so the bet reads at a glance.
 */
export function ChipStack({ chips, amount = 0, size = 'md', motion = 'none' }: Props) {
  const list = chips ?? toChips(amount);
  const total = list.reduce((s, c) => s + c, 0);
  const shown = list.slice(-MAX_SHOWN);
  const step = size === 'sm' ? 3 : 4;
  const chip = size === 'sm' ? 26 : 40;
  const label = formatChips(total);
  return (
    <span
      className={`chip-stack chip-stack-${size} chip-stack-${motion}`}
      style={{ height: chip + step * Math.max(0, shown.length - 1) }}
      role="img"
      aria-label={`${label} in chips`}
    >
      {shown.map((d, i) => {
        const top = i === shown.length - 1;
        const colour = top ? chipTier(total) : d;
        const classes = [`stack-chip chip-${colour}`];
        if (top && label.length > 3) classes.push('chip-long');
        if (top && motion === 'live') classes.push('chip-drop');
        return (
          <span key={top ? `top-${shown.length}` : i} className={classes.join(' ')} style={{ bottom: i * step }}>
            {top && label}
          </span>
        );
      })}
    </span>
  );
}
