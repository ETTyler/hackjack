import { toChips, type Denomination } from '../lib/chips';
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
  showTotal?: boolean;
  /** A small figure under the stack, e.g. the amount or "+45". */
  caption?: string;
}

/** A stack of casino chips, offset so each chip's edge shows. */
export function ChipStack({ chips, amount = 0, size = 'md', motion = 'none', showTotal = false, caption }: Props) {
  const list = chips ?? toChips(amount);
  const total = list.reduce((s, c) => s + c, 0);
  const shown = list.slice(-MAX_SHOWN);
  const step = size === 'sm' ? 3 : 4;
  const chip = size === 'sm' ? 26 : 40;
  const stack = (
    <span
      className={`chip-stack chip-stack-${size}${caption === undefined ? ` chip-stack-${motion}` : ''}`}
      style={{ height: chip + step * Math.max(0, shown.length - 1) }}
      role="img"
      aria-label={`${formatChips(total)} in chips`}
    >
      {shown.map((d, i) => (
        <span
          key={i}
          className={`stack-chip chip-${d}${motion === 'live' && i === shown.length - 1 ? ' chip-drop' : ''}`}
          style={{ bottom: i * step }}
        >
          {i === shown.length - 1 && (showTotal ? formatChips(total) : d)}
        </span>
      ))}
    </span>
  );
  if (caption === undefined) return stack;
  return (
    <span className={`chip-stack-captioned chip-stack-${motion}`}>
      {stack}
      <span className="stack-caption">{caption}</span>
    </span>
  );
}
