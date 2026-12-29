import { describe, expect, it } from 'vitest';

import { initialRide } from '../core/snow/ride';
import { HALF_WIDTH, TREE_R } from '../core/snow/tuning';
import { chaseCamera, VIEW_AHEAD, VIEW_BEHIND, wallTrees } from '../snow3d/slopeLayout';

describe('chaseCamera', () => {
  it('sits 5.6 m up and 8.2 m behind the rider, looking 11 m ahead', () => {
    const ride = { ...initialRide(1), x: 2, z: 100 };
    expect(chaseCamera(ride)).toEqual({ position: [0, 5.6, -91.8], target: [0, 0, -111] });
  });
});

describe('wallTrees', () => {
  it('lines both edges outside the course', () => {
    for (const tree of wallTrees(250)) {
      expect(Math.abs(tree.x)).toBeGreaterThan(HALF_WIDTH + TREE_R / 2);
      expect(tree.kind).toBe('tree');
    }
  });

  it('covers the view from behind the rider to the fog line', () => {
    const zs = wallTrees(250).map((tree) => tree.z);
    expect(Math.min(...zs)).toBeLessThanOrEqual(250 - VIEW_BEHIND + 2.5);
    expect(Math.max(...zs)).toBeGreaterThanOrEqual(250 + VIEW_AHEAD - 2.5);
  });

  it('keeps each tree in place as the rider moves', () => {
    const key = (t: { x: number; z: number }) => `${t.x}:${t.z}`;
    const before = new Set(wallTrees(250).map(key));
    const shared = wallTrees(251.3).filter((tree) => before.has(key(tree)));
    expect(shared.length).toBeGreaterThan(wallTrees(250).length - 6);
  });
});
