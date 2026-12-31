import { describe, expect, it } from 'vitest';
import { AIR_CAMERA, airPull, isLongAir, longAirAfter, pullShown } from '../airCamera.ts';
import { featurePoint, KICKER, segmentItems } from '../course.ts';
import type { Ride } from '../ride.ts';

const FRAME = 1 / 60;

function hold(pull: number, wanted: boolean, seconds: number): number {
  let next = pull;
  for (let t = 0; t < seconds - 1e-9; t += FRAME) next = airPull(next, wanted, FRAME);
  return next;
}

describe('isLongAir', () => {
  it('counts a kicker pop as long air', () => {
    expect(isLongAir(5.7, KICKER.height)).toBe(true);
  });

  it('leaves a full ollie on the flat and a roller hop alone', () => {
    expect(isLongAir(Math.sqrt(2 * 9.81 * 0.7), 0)).toBe(false);
    expect(isLongAir(1.5, 0)).toBe(false);
  });
});

describe('airPull', () => {
  it('pulls all the way out in a quarter second', () => {
    expect(hold(0, true, AIR_CAMERA.inSeconds / 2)).toBeCloseTo(0.5, 1);
    expect(hold(0, true, AIR_CAMERA.inSeconds)).toBeCloseTo(1, 9);
    expect(hold(0, true, 1)).toBe(1);
    expect(AIR_CAMERA.inSeconds).toBe(0.25);
  });

  it('eases back in 0.4 s once she is down', () => {
    expect(hold(1, false, AIR_CAMERA.outSeconds / 2)).toBeCloseTo(0.5, 1);
    expect(hold(1, false, AIR_CAMERA.outSeconds)).toBeCloseTo(0, 9);
    expect(hold(1, false, 1)).toBe(0);
    expect(AIR_CAMERA.outSeconds).toBe(0.4);
  });

  it('shows the pull eased at both ends', () => {
    expect(pullShown(0)).toBe(0);
    expect(pullShown(1)).toBe(1);
    expect(pullShown(0.5)).toBeCloseTo(0.5, 6);
    expect(pullShown(0.1)).toBeLessThan(0.1);
  });
});

describe('longAirAfter', () => {
  const lip = segmentItems(6).kickers[0] ?? { x: 0, z: 0, yaw: 0 };
  const top = featurePoint(lip, 0, KICKER.length - 0.05);
  const at = (vy: number): Ride => ({
    position: { x: top.x, y: KICKER.height, z: top.z },
    velocity: { x: 0, y: vy, z: 12 },
    heading: 0,
    air: true,
  });

  it('decides at the take-off from the rise and the kicker under her', () => {
    expect(longAirAfter(false, 'riding', 'air', at(5.7))).toBe(true);
    expect(longAirAfter(false, 'riding', 'air', at(0.5))).toBe(false);
  });

  it('keeps the decision through the air even as she starts to fall', () => {
    expect(longAirAfter(true, 'air', 'air', at(-6))).toBe(true);
    expect(longAirAfter(false, 'air', 'air', at(8))).toBe(false);
  });

  it('drops it once she is down or grinding', () => {
    expect(longAirAfter(true, 'air', 'landed', at(0))).toBe(false);
    expect(longAirAfter(true, 'air', 'grind', at(0))).toBe(false);
  });
});
