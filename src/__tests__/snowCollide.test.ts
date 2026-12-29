import { describe, expect, it } from 'vitest';

import { hitsObstacle, offCourse } from '../core/snow/collide';
import type { Obstacle } from '../core/snow/course';

const tree = (x: number, z: number): Obstacle => ({ x, z, r: 0.6, kind: 'tree' });

describe('hitsObstacle', () => {
  it('crashes into a tree 0.99 m away', () => {
    expect(hitsObstacle(0, 0, [tree(0.99, 0)])).toBe(true);
  });

  it('passes a tree 1.01 m away', () => {
    expect(hitsObstacle(0, 0, [tree(0, 1.01)])).toBe(false);
  });

  it('measures distance in the x-z plane', () => {
    expect(hitsObstacle(0, 0, [tree(0.7, 0.7)])).toBe(true);
    expect(hitsObstacle(0, 0, [tree(0.72, 0.72)])).toBe(false);
  });
});

describe('offCourse', () => {
  it('is false on the course and true past either tree line', () => {
    expect(offCourse(0)).toBe(false);
    expect(offCourse(6)).toBe(false);
    expect(offCourse(6.1)).toBe(true);
    expect(offCourse(-6.1)).toBe(true);
  });
});
