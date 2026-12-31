import { describe, expect, it } from 'vitest';

import { BINDING_HEIGHT, boardPose } from '../boardPose.ts';

const SPREAD = 0.5;

describe('boardPose', () => {
  it('centres the board between the feet, under the soles', () => {
    const pose = boardPose({ x: -0.25, y: 0.1, z: 0 }, { x: 0.25, y: 0.1, z: 0 });
    expect(pose.position.x).toBeCloseTo(0);
    expect(pose.position.y).toBeCloseTo(0.1 - (BINDING_HEIGHT.front + BINDING_HEIGHT.rear) / 2);
    expect(pose.position.z).toBeCloseTo(0);
  });

  it('lies flat under both soles though one ankle sits higher above its sole', () => {
    const back = { x: 0, y: 1 + BINDING_HEIGHT.rear, z: 0 };
    const front = { x: SPREAD, y: 1 + BINDING_HEIGHT.front, z: 0 };
    expect(BINDING_HEIGHT.front).not.toBeCloseTo(BINDING_HEIGHT.rear, 3);
    expect(boardPose(back, front).pitch).toBeCloseTo(0);
    expect(boardPose(back, front).position.y).toBeCloseTo(1);
  });

  it('hangs a steep board below the ankles along its own up, not straight down', () => {
    const pose = boardPose({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 });
    const height = (BINDING_HEIGHT.front + BINDING_HEIGHT.rear) / 2;
    const tilt = pose.pitch;
    expect(pose.position.x).toBeCloseTo(0.5 + height * Math.sin(tilt));
    expect(pose.position.y).toBeCloseTo(0.5 - height * Math.cos(tilt));
  });

  it('points the board nose from the back foot to the front foot', () => {
    expect(boardPose({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }).yaw).toBeCloseTo(0);
    expect(boardPose({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }).yaw).toBeCloseTo(Math.PI / 2);
  });

  it('tilts the board when one foot is higher, as in a carve', () => {
    const back = { x: 0, y: BINDING_HEIGHT.rear, z: 0 };
    const front = { x: 1, y: 1 + BINDING_HEIGHT.front, z: 0 };
    expect(boardPose(back, front).pitch).toBeCloseTo(Math.PI / 4);
  });
});
