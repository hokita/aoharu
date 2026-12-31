import { describe, expect, it } from 'vitest';
import { featurePoint, type Rail, rollerHeight } from '../course.ts';
import { ASSIST, railAssist } from '../railAssist.ts';
import { RAILS } from '../railShape.ts';

const rail: Rail = { kind: 'rail', x: 3, z: 200, yaw: 0.1 };
const SPEED = 10;

function above(across: number, along: number, height: number) {
  const spot = featurePoint(rail, across, along);
  return { x: spot.x, y: rollerHeight(spot.z) + RAILS.rail.top + height, z: spot.z };
}

const alongRail = (fall: number, yaw = rail.yaw) => ({
  x: Math.sin(yaw) * SPEED,
  y: fall,
  z: Math.cos(yaw) * SPEED,
});

const acrossSpeed = (v: { x: number; z: number }) =>
  v.x * Math.cos(rail.yaw) - v.z * Math.sin(rail.yaw);

describe('railAssist', () => {
  it('steers her toward the line in the last moment before she comes down onto it', () => {
    const velocity = railAssist([rail], above(0.45, 2, 0.1), alongRail(-1));
    expect(acrossSpeed(velocity)).toBeLessThan(0);
    expect(acrossSpeed(velocity)).toBeGreaterThanOrEqual(-ASSIST.speed - 1e-9);
    expect(velocity.y).toBe(-1);
  });

  it('caps the steer at its top speed', () => {
    const velocity = railAssist([rail], above(-0.55, 2, 0.02), alongRail(-2));
    expect(acrossSpeed(velocity)).toBeCloseTo(ASSIST.speed, 5);
  });

  it('leaves her alone when she is still high, too far across, past the end, or crossing it', () => {
    const untouched = (position: ReturnType<typeof above>, velocity = alongRail(-1)) =>
      expect(railAssist([rail], position, velocity)).toEqual(velocity);
    untouched(above(0.45, 2, 1.5));
    untouched(above(ASSIST.reach + 0.1, 2, 0.1));
    untouched(above(0.45, RAILS.rail.length + 1, 0.1));
    untouched(above(0.45, 2, -0.1));
    untouched(above(0.45, 2, 0.1), alongRail(-1, rail.yaw + 1));
  });
});
