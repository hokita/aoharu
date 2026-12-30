import { describe, expect, it } from 'vitest';

import shared from '../../../blender/props/scripts/sky.json' with { type: 'json' };
import { SKY, SUN_DIRECTION } from '../sky.ts';

const DEGREES = 180 / Math.PI;

describe('the sun', () => {
  it('is a unit direction', () => {
    const { x, y, z } = SUN_DIRECTION;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
  });

  it('hangs as low as an evening sun, 5 to 8 degrees above the horizon', () => {
    const elevation = Math.asin(SUN_DIRECTION.y) * DEGREES;
    expect(elevation).toBeGreaterThanOrEqual(5);
    expect(elevation).toBeLessThanOrEqual(8);
  });

  it('stands down the hill and to the left of a rider facing the fall line', () => {
    expect(SUN_DIRECTION.z).toBeGreaterThan(0);
    expect(SUN_DIRECTION.x).toBeGreaterThan(0);
  });

  it('is the sun the Blender mountain ranges are shaded for', () => {
    expect(Math.asin(SUN_DIRECTION.y) * DEGREES).toBeCloseTo(shared.sunElevationDegrees);
    expect(Math.atan2(SUN_DIRECTION.x, SUN_DIRECTION.z) * DEGREES).toBeCloseTo(
      shared.sunAzimuthDegrees,
    );
  });

  it('lights the course in the colour the Blender mountain ranges are lit by', () => {
    expect(SKY.sunlight).toBe(shared.sunlight);
  });

  it('fogs the course into the haze the Blender mountain ranges fade to', () => {
    expect(SKY.horizon).toBe(shared.horizon);
    expect(SKY.glow).toBe(shared.glow);
  });
});
