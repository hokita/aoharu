import { describe, expect, it } from 'vitest';

import { SLOPE_RADIANS, toSlope, toWorld } from '../slope.ts';
import { chaseCamera } from '../view.ts';

describe('the slope frame', () => {
  it('puts a point further down the run lower in the world', () => {
    const world = toWorld({ x: 3, y: 0, z: 10 });
    expect(world.x).toBe(3);
    expect(world.y).toBeCloseTo(-10 * Math.sin(SLOPE_RADIANS));
    expect(world.z).toBeCloseTo(10 * Math.cos(SLOPE_RADIANS));
  });

  it('tips the snow normal toward the fall line', () => {
    const normal = toWorld({ x: 0, y: 1, z: 0 });
    expect(normal.y).toBeCloseTo(Math.cos(SLOPE_RADIANS));
    expect(normal.z).toBeCloseTo(Math.sin(SLOPE_RADIANS));
  });

  it('maps a world point back to the same slope point', () => {
    const point = { x: -4, y: 1.5, z: 820 };
    const back = toSlope(toWorld(point));
    expect(back.x).toBeCloseTo(point.x);
    expect(back.y).toBeCloseTo(point.y);
    expect(back.z).toBeCloseTo(point.z);
  });

  it('makes the chase camera look down the hill', () => {
    const view = chaseCamera({ x: 0, y: 0, z: 0 }, 0);
    expect(toWorld(view.target).y).toBeLessThan(toWorld(view.position).y - 2);
  });
});
