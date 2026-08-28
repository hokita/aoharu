import { describe, expect, it } from 'vitest';

import { intersects, type Rect } from '../core/collision';

const rect = (x: number, y: number, width: number, height: number): Rect => ({
  x,
  y,
  width,
  height,
});

describe('intersects', () => {
  it('detects overlap', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(5, 5, 10, 10))).toBe(true);
  });

  it('rejects separation', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(20, 0, 10, 10))).toBe(false);
  });

  it('does not count touching edges as overlap', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBe(false);
    expect(intersects(rect(0, 0, 10, 10), rect(0, 10, 10, 10))).toBe(false);
  });

  it('detects containment', () => {
    expect(intersects(rect(0, 0, 100, 100), rect(40, 40, 10, 10))).toBe(true);
  });
});
