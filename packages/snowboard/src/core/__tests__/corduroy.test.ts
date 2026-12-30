import { describe, expect, it } from 'vitest';

import {
  GLINT_DENSITY,
  glintAt,
  heightField,
  RIDGES_PER_TILE,
  SNOW_TILE_PIXELS,
  surfaceNormals,
} from '../corduroy.ts';

const size = SNOW_TILE_PIXELS;
const corduroy = heightField(RIDGES_PER_TILE);
const loose = heightField(0);
const at = (field: Float32Array, x: number, y: number) =>
  field[(((y % size) + size) % size) * size + (((x % size) + size) % size)] ?? 0;

function largestStep(field: Float32Array, wrapOnly: boolean): number {
  let largest = 0;
  for (let y = 0; y < size; y++) {
    const xs = wrapOnly ? [size - 1] : Array.from({ length: size - 1 }, (_, x) => x);
    for (const x of xs)
      largest = Math.max(largest, Math.abs(at(field, x + 1, y) - at(field, x, y)));
  }
  return largest;
}

function range(field: Float32Array): number {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const h of field) {
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  return high - low;
}

describe('heightField', () => {
  it('tiles without a seam across either edge', () => {
    expect(largestStep(corduroy, true)).toBeLessThanOrEqual(largestStep(corduroy, false));
    const transposed = new Float32Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) transposed[x * size + y] = at(corduroy, x, y);
    expect(largestStep(transposed, true)).toBeLessThanOrEqual(largestStep(transposed, false));
  });

  it('lays the given number of ridges across each tile row', () => {
    for (const y of [0, 97, 201]) {
      let crests = 0;
      for (let x = 0; x < size; x++) {
        const h = at(corduroy, x, y);
        if (h > at(corduroy, x - 1, y) && h >= at(corduroy, x + 1, y) && h > range(corduroy) * 0.4)
          crests++;
      }
      expect(crests).toBeGreaterThanOrEqual(RIDGES_PER_TILE);
      expect(crests).toBeLessThanOrEqual(RIDGES_PER_TILE + 4);
    }
  });

  it('keeps the relief shallow: millimetres, not centimetres', () => {
    expect(range(corduroy)).toBeGreaterThan(0.004);
    expect(range(corduroy)).toBeLessThan(0.012);
  });

  it('leaves loose snow with grain only, far shallower than the ridges', () => {
    expect(range(loose)).toBeGreaterThan(0);
    expect(range(loose)).toBeLessThan(range(corduroy) / 2);
  });

  it('is the same on every build', () => {
    expect(heightField(RIDGES_PER_TILE)).toEqual(corduroy);
  });
});

describe('surfaceNormals', () => {
  const normals = surfaceNormals(corduroy);

  it('gives unit normals that point up out of the snow', () => {
    for (const i of [0, 1234, 40000, size * size - 1]) {
      const [x = 0, y = 0, z = 0] = normals.subarray(i * 3, i * 3 + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(z).toBeGreaterThan(0.5);
    }
  });

  it('tilts away from higher snow', () => {
    const y = 40;
    for (let x = 1; x < size - 1; x++) {
      const slope = at(corduroy, x + 1, y) - at(corduroy, x - 1, y);
      if (Math.abs(slope) < 1e-4) continue;
      expect(Math.sign(normals[(y * size + x) * 3] ?? 0)).toBe(-Math.sign(slope));
    }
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
