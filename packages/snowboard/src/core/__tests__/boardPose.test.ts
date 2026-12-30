import { describe, expect, it } from 'vitest';

import { BINDING_HEIGHT, boardPose } from '../boardPose.ts';

describe('boardPose', () => {
  it('centres the board between the feet, under the soles', () => {
    const pose = boardPose({ x: -0.25, y: 0.1, z: 0 }, { x: 0.25, y: 0.1, z: 0 });
    expect(pose.position.x).toBeCloseTo(0);
    expect(pose.position.y).toBeCloseTo(0.1 - BINDING_HEIGHT);
    expect(pose.position.z).toBeCloseTo(0);
  });

  it('points the board nose from the back foot to the front foot', () => {
    expect(boardPose({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }).yaw).toBeCloseTo(0);
    expect(boardPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }).yaw).toBeCloseTo(Math.PI / 2);
  });

  it('tilts the board when one foot is higher, as in a carve', () => {
    const pose = boardPose({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 });
    expect(pose.pitch).toBeCloseTo(Math.PI / 4);
  });
});
