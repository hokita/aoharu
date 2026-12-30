import { describe, expect, it } from 'vitest';

import { crownSpot, type ForestPine, pineSize, splitForest } from '../forest.ts';

const pine = (kind: ForestPine['kind'], x = 0): ForestPine => ({
  x,
  z: 10,
  scale: 1.5,
  yaw: 0.3,
  kind,
});

describe('splitForest', () => {
  it('puts larches on their own mesh and sizes and loads each spruce by its kind', () => {
    const forest = splitForest([pine('tall', 1), pine('larch', 2), pine('laden', 3)]);
    expect(forest.larches.map((spot) => spot.x)).toEqual([2]);
    expect(forest.spruces.map((spot) => spot.x)).toEqual([1, 3]);
    expect(forest.spruces[0]?.size).toEqual(pineSize('tall'));
    expect(forest.snowLoads).toEqual([0, 1]);
  });
});

describe('crownSpot', () => {
  it('widens the crown the camera keeps clear of for a broad spruce', () => {
    expect(crownSpot(pine('broad')).scale).toBeCloseTo(1.5 * pineSize('broad')[0]);
    expect(crownSpot(pine('spruce')).scale).toBe(1.5);
  });
});
