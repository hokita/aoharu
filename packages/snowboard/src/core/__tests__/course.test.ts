import { describe, expect, it } from 'vitest';

import {
  FOG_FAR,
  KICKER,
  PISTE_HALF_WIDTH,
  POLE_SPACING,
  SEGMENT_LENGTH,
  segmentItems,
  segmentWindow,
  surfaceHeight,
} from '../course.ts';

const kickerSegment = Array.from({ length: 12 }, (_, i) => i).find(
  (i) => segmentItems(i).kickers.length > 0,
);

describe('segmentWindow', () => {
  it('reaches past the fog whichever way the rider faces', () => {
    expect(segmentWindow(0)).toEqual({ first: -3, last: 3 });
    expect(segmentWindow(SEGMENT_LENGTH * 2.5)).toEqual({ first: -1, last: 5 });
    for (const z of [0, 39.9, 100]) {
      const { first, last } = segmentWindow(z);
      expect(z - first * SEGMENT_LENGTH).toBeGreaterThanOrEqual(FOG_FAR);
      expect((last + 1) * SEGMENT_LENGTH - z).toBeGreaterThanOrEqual(FOG_FAR);
    }
  });
});

describe('segmentItems', () => {
  it('places the same things every time a segment comes back into view', () => {
    expect(segmentItems(7)).toEqual(segmentItems(7));
    expect(segmentItems(7)).not.toEqual(segmentItems(8));
  });

  it('keeps every pine off the piste and inside its segment', () => {
    for (let i = -1; i < 10; i++) {
      for (const pine of segmentItems(i).pines) {
        expect(Math.abs(pine.x)).toBeGreaterThan(PISTE_HALF_WIDTH + 2);
        expect(pine.z).toBeGreaterThanOrEqual(i * SEGMENT_LENGTH);
        expect(pine.z).toBeLessThan((i + 1) * SEGMENT_LENGTH);
      }
    }
  });

  it('lines the right edge with poles and the left edge with netting', () => {
    const { poles, nets } = segmentItems(3);
    expect(poles).toHaveLength(SEGMENT_LENGTH / POLE_SPACING);
    for (const pole of poles) expect(pole.x).toBeLessThan(-PISTE_HALF_WIDTH);
    expect(nets).toEqual([{ x: PISTE_HALF_WIDTH + 0.5, z: 3.5 * SEGMENT_LENGTH }]);
  });

  it('keeps the start clear and puts kickers on the piste further down', () => {
    expect(segmentItems(-1).kickers).toEqual([]);
    expect(segmentItems(0).kickers).toEqual([]);
    expect(segmentItems(1).kickers).toEqual([]);
    expect(kickerSegment).toBeDefined();
    for (let i = 2; i < 30; i++) {
      for (const kicker of segmentItems(i).kickers) {
        expect(Math.abs(kicker.x) + KICKER.width / 2).toBeLessThan(PISTE_HALF_WIDTH);
      }
    }
  });
});

describe('surfaceHeight', () => {
  const kicker = segmentItems(kickerSegment ?? 0).kickers[0] ?? { x: 0, z: 0 };

  it('is flat snow away from kickers', () => {
    expect(surfaceHeight(0, 5)).toBe(0);
    expect(surfaceHeight(kicker.x + KICKER.width, kicker.z + KICKER.length / 2)).toBe(0);
  });

  it('rises along a kicker to its lip, then drops back to the snow', () => {
    const along = (t: number) => surfaceHeight(kicker.x, kicker.z + t * KICKER.length);
    expect(along(0)).toBeCloseTo(0, 5);
    expect(along(0.5)).toBeGreaterThan(0);
    expect(along(0.5)).toBeLessThan(along(0.99));
    expect(along(0.999)).toBeCloseTo(KICKER.height, 1);
    expect(along(1.01)).toBe(0);
  });
});
