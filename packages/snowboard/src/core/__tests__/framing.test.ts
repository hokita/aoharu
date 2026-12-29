import { describe, expect, it } from 'vitest';

import { cameraDistance } from '../framing.ts';

const FOV_DEGREES = 38;
const halfWidthSeen = (aspect: number) =>
  cameraDistance(aspect, FOV_DEGREES) * Math.tan(((FOV_DEGREES / 2) * Math.PI) / 180) * aspect;

describe('cameraDistance', () => {
  it('keeps the whole board in view on a portrait phone', () => {
    expect(halfWidthSeen(390 / 844)).toBeGreaterThanOrEqual(0.85);
  });

  it('does not back away further than needed on a wide screen', () => {
    expect(cameraDistance(1440 / 900, FOV_DEGREES)).toBeLessThan(
      cameraDistance(390 / 844, FOV_DEGREES),
    );
    expect(cameraDistance(1440 / 900, FOV_DEGREES)).toBeGreaterThanOrEqual(3);
  });
});
