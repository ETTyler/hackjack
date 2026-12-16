import { describe, expect, it } from 'vitest';
import { parseReply } from '../lib/vision-client';

describe('vision service replies', () => {
  it('parses detections and errors, in the shapes services/vision sends', () => {
    const det = { label: 'AS', confidence: 0.97, box: { x1: 10, y1: 20, x2: 50, y2: 80 } };
    expect(parseReply(JSON.stringify({ frame: 1, detections: [det] }))).toEqual({ frame: 1, detections: [det] });
    expect(parseReply('{"frame":2,"error":"not an image"}')).toEqual({ frame: 2, error: 'not an image' });
  });

  it('rejects anything else', () => {
    expect(() => parseReply('{"detections":[]}')).toThrow();
    expect(() => parseReply('{"frame":3}')).toThrow();
    expect(() => parseReply('null')).toThrow();
  });
});
