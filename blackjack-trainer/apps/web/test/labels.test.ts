import { describe, expect, it } from 'vitest';
import { RANKS, SUITS } from '@bj/engine';
import { cardCode, frameLabels } from '../lib/labels';

describe('synthetic frame labels', () => {
  it('codes cards as rank + upper-case suit, 52 distinct labels', () => {
    expect(cardCode({ rank: 'A', suit: 's' })).toBe('AS');
    expect(cardCode({ rank: 'T', suit: 'd' })).toBe('TD');
    const all = SUITS.flatMap((suit) => RANKS.map((rank) => cardCode({ rank, suit })));
    expect(new Set(all).size).toBe(52);
  });

  it('places boxes relative to the frame, clipped, dropping cards outside it', () => {
    const frame = { left: 100, top: 50, width: 400, height: 300 };
    const labels = frameLabels(
      [
        { code: 'AS', rect: { left: 120, top: 60, width: 68, height: 96 } },
        { code: 'KD', rect: { left: 470, top: 300, width: 68, height: 96 } },
        { code: '2C', rect: { left: 900, top: 900, width: 68, height: 96 } },
      ],
      frame,
    );
    expect(labels).toEqual({
      width: 400,
      height: 300,
      cards: [
        { label: 'AS', box: [20, 10, 88, 106] },
        { label: 'KD', box: [370, 250, 400, 300] },
      ],
    });
  });
});
