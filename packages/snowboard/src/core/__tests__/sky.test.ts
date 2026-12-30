import { describe, expect, it } from 'vitest';

import { SUN_DIRECTION } from '../sky.ts';

const DEGREES = 180 / Math.PI;

describe('the sun', () => {
  it('is a unit direction', () => {
    const { x, y, z } = SUN_DIRECTION;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
  });

  it('hangs low, 10 to 15 degrees above the horizon', () => {
    const elevation = Math.asin(SUN_DIRECTION.y) * DEGREES;
    expect(elevation).toBeGreaterThanOrEqual(10);
    expect(elevation).toBeLessThanOrEqual(15);
  });

  it('stands down the hill and to the left of a rider facing the fall line', () => {
    expect(SUN_DIRECTION.z).toBeGreaterThan(0);
    expect(SUN_DIRECTION.x).toBeGreaterThan(0);
  });
});
