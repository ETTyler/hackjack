/** Chip denominations on the table, largest first. 5s and 1s appear only in payouts like 3:2 and 6:5. */
export const DENOMINATIONS = [100, 50, 25, 10, 5, 1] as const;
export type Denomination = (typeof DENOMINATIONS)[number];

/** The chips the player can bet from the tray. */
export const TRAY: readonly Denomination[] = [10, 25, 50, 100];

/** Split an amount into the fewest chips, largest first. Fractions of a chip are dropped. */
export function toChips(amount: number): Denomination[] {
  const chips: Denomination[] = [];
  let left = Math.floor(Math.max(0, amount));
  for (const d of DENOMINATIONS) {
    while (left >= d) {
      chips.push(d);
      left -= d;
    }
  }
  return chips;
}

export const sumChips = (chips: readonly number[]) => chips.reduce((s, c) => s + c, 0);
