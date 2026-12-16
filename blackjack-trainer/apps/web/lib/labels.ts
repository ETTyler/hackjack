import type { Card } from '@bj/engine';

/**
 * Labels for synthetic training frames. Every face-up card on the table carries `data-card` with its
 * engine label (rank + suit, e.g. "AS", "TD"), matching the vision service's labels in
 * `services/vision/src/hackjack_vision/cards.py`.
 */
export const cardCode = (card: Card) => `${card.rank}${card.suit.toUpperCase()}`;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FrameLabels {
  width: number;
  height: number;
  cards: { label: string; box: [number, number, number, number] }[];
}

/**
 * Card boxes relative to the captured frame, in whole pixels, clipped to the frame.
 * Cards entirely outside the frame are dropped. Boxes cover the whole card, including any part
 * hidden under a later card in a fanned hand.
 */
export function frameLabels(cards: readonly { code: string; rect: Rect }[], frame: Rect): FrameLabels {
  const width = Math.round(frame.width);
  const height = Math.round(frame.height);
  const out: FrameLabels['cards'] = [];
  for (const { code, rect } of cards) {
    const x1 = Math.max(0, Math.round(rect.left - frame.left));
    const y1 = Math.max(0, Math.round(rect.top - frame.top));
    const x2 = Math.min(width, Math.round(rect.left + rect.width - frame.left));
    const y2 = Math.min(height, Math.round(rect.top + rect.height - frame.top));
    if (x2 > x1 && y2 > y1) out.push({ label: code, box: [x1, y1, x2, y2] });
  }
  return { width, height, cards: out };
}
