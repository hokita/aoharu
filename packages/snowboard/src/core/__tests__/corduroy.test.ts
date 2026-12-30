import { describe, expect, it } from 'vitest';

import { GLINT_DENSITY, glintAt, grooveShade, ridgeNormal } from '../corduroy.ts';

describe('the corduroy ridge profile', () => {
  it('repeats every ridge', () => {
    expect(grooveShade(0)).toBeCloseTo(grooveShade(1));
    expect(ridgeNormal(0.2).across).toBeCloseTo(ridgeNormal(1.2).across);
  });

  it('is darkest in the groove and brightest on the crest', () => {
    expect(grooveShade(0)).toBeCloseTo(0);
    expect(grooveShade(0.5)).toBeCloseTo(1);
  });

  it('gives unit normals that lean away from the groove on each side', () => {
    for (const u of [0.1, 0.3, 0.7, 0.9]) {
      const { across, up } = ridgeNormal(u);
      expect(Math.hypot(across, up)).toBeCloseTo(1);
    }
    expect(ridgeNormal(0.1).across).toBeLessThan(0);
    expect(ridgeNormal(0.9).across).toBeGreaterThan(0);
    expect(ridgeNormal(0.5).across).toBeCloseTo(0);
  });
});

describe('glintAt', () => {
  it('scatters a sparse, repeatable set of glints', () => {
    let hits = 0;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (glintAt(x, y)) hits++;
    expect(hits / (256 * 256)).toBeCloseTo(GLINT_DENSITY, 2);
    expect(glintAt(17, 91)).toBe(glintAt(17, 91));
  });
});
