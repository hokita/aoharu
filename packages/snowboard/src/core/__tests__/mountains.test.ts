import { describe, expect, it } from 'vitest';

import { MOUNTAIN_RINGS, mountainRing } from '../mountains.ts';

const DEGREES = 180 / Math.PI;
const far = MOUNTAIN_RINGS[MOUNTAIN_RINGS.length - 1];
const near = MOUNTAIN_RINGS[0];

function elevations(ring: ReturnType<typeof mountainRing>) {
  const angles: number[] = [];
  for (let i = 0; i < ring.positions.length; i += 6) {
    const x = ring.positions[i + 3] ?? 0;
    const y = ring.positions[i + 4] ?? 0;
    const z = ring.positions[i + 5] ?? 0;
    angles.push(Math.atan2(y, Math.hypot(x, z)) * DEGREES);
  }
  return angles;
}

describe('mountainRing', () => {
  it('closes the ring: the last column meets the first', () => {
    const ring = mountainRing(far);
    const columns = ring.positions.length / 6;
    const first = ring.positions.slice(0, 6);
    const last = ring.positions.slice((columns - 1) * 6);
    expect([...last].map((v) => v.toFixed(4))).toEqual([...first].map((v) => v.toFixed(4)));
  });

  it('keeps every ridge point between the ring peak limits', () => {
    for (const spec of MOUNTAIN_RINGS) {
      for (const angle of elevations(mountainRing(spec))) {
        expect(angle).toBeGreaterThanOrEqual(spec.ridge[0] - 1e-9);
        expect(angle).toBeLessThanOrEqual(spec.ridge[1] + 1e-9);
      }
    }
  });

  it('stacks the layers: far peaks stand higher than near ridges', () => {
    expect(Math.max(...elevations(mountainRing(far)))).toBeGreaterThan(
      Math.max(...elevations(mountainRing(near))),
    );
  });

  it('caps the high ridge points with snow and leaves the low ones bare', () => {
    const ring = mountainRing(far);
    const angles = elevations(ring);
    const top = angles.indexOf(Math.max(...angles));
    const bottom = angles.indexOf(Math.min(...angles));
    const colourAt = (column: number) => ring.colors.slice(column * 6 + 3, column * 6 + 6);
    expect([...colourAt(top)]).toEqual([...far.snow]);
    expect([...colourAt(bottom)]).toEqual([...far.rock]);
  });

  it('draws the same skyline every time', () => {
    expect(mountainRing(far).positions).toEqual(mountainRing(far).positions);
  });
});
