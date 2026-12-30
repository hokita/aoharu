import { describe, expect, it } from 'vitest';

import {
  CENTRE_SWING,
  centreHeading,
  centreX,
  ROLLER_RISE,
  rollerWave,
  STRAIGHT_START,
} from '../terrain.ts';

const zs = Array.from({ length: 4000 }, (_, i) => i * 0.5);

describe('the piste centre line', () => {
  it('starts straight down the fall line and then swings at most 8 m either side', () => {
    expect(centreX(0)).toBe(0);
    expect(centreX(STRAIGHT_START - 1)).toBeCloseTo(0, 12);
    const swing = Math.max(...zs.map((z) => Math.abs(centreX(z))));
    expect(swing).toBeLessThanOrEqual(CENTRE_SWING);
    expect(swing).toBeGreaterThan(CENTRE_SWING * 0.6);
    expect(CENTRE_SWING).toBe(8);
  });

  it('bends gently: never more than 15 degrees off the fall line, and the heading matches the slope of the line', () => {
    for (const z of zs) {
      expect(Math.abs(centreHeading(z))).toBeLessThan((15 * Math.PI) / 180);
      const slope = (centreX(z + 0.01) - centreX(z - 0.01)) / 0.02;
      expect(Math.tan(centreHeading(z))).toBeCloseTo(slope, 3);
    }
  });
});

describe('the roller wave', () => {
  it('rises and falls at most 0.6 m from crest to trough, flat at the start', () => {
    const heights = zs.map(rollerWave);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(ROLLER_RISE + 1e-9);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(ROLLER_RISE * 0.8);
    expect(rollerWave(STRAIGHT_START - 1)).toBeCloseTo(0, 12);
  });

  it('is never steeper than 5 degrees', () => {
    for (const z of zs) {
      const slope = (rollerWave(z + 0.01) - rollerWave(z - 0.01)) / 0.02;
      expect(Math.abs(slope)).toBeLessThan(Math.tan((5 * Math.PI) / 180));
    }
  });
});
