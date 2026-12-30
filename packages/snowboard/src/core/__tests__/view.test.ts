import { describe, expect, it } from 'vitest';

import { startRide } from '../ride.ts';
import { blendRide, CHASE_BACK, CHASE_UP, chaseCamera, riderYaw } from '../view.ts';

describe('blendRide', () => {
  it('places the rider between the last two steps by alpha', () => {
    const a = startRide();
    const b = { ...a, position: { x: 2, y: 1, z: 4 }, heading: 0.4 };
    const mid = blendRide(a, b, 0.25);
    expect(mid.position).toEqual({ x: 0.5, y: 0.25, z: 1 });
    expect(mid.heading).toBeCloseTo(0.1);
  });
});

describe('riderYaw', () => {
  it('turns the board nose, which points along +x in the model, to the travel direction', () => {
    const yaw = riderYaw(0);
    expect(Math.cos(yaw)).toBeCloseTo(0);
    expect(-Math.sin(yaw)).toBeCloseTo(1);
  });
});

describe('chaseCamera', () => {
  it('sits behind and above the rider and looks ahead of her', () => {
    const view = chaseCamera({ x: 0, y: 0, z: 10 }, 0);
    expect(view.position).toEqual({ x: 0, y: CHASE_UP, z: 10 - CHASE_BACK });
    expect(view.target.z).toBeGreaterThan(10);
  });
});
