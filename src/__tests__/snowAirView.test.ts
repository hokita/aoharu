import { describe, expect, it } from 'vitest';

import { initialRide, type Ride } from '../core/snow/ride';
import { RAMP_HEIGHT, RAMP_LENGTH } from '../core/snow/tuning';
import { chaseCamera, RIDER_SCALE, riderPitch, riderYaw, shadowUnder } from '../snow3d/slopeLayout';

const grounded: Ride = { ...initialRide(1), x: 1, z: 300 };
const airborne = (y: number, vy: number): Ride => ({
  ...grounded,
  v: 12,
  y,
  air: { vy, spin: 0, armed: true, launched: true },
});

describe('chaseCamera in a jump', () => {
  it('rises half the rider height and aims three quarters of it higher', () => {
    const flat = chaseCamera(grounded);
    const high = chaseCamera(airborne(2, 0));
    expect(high.position[1] - flat.position[1]).toBeCloseTo(1);
    expect(high.target[1] - flat.target[1]).toBeCloseTo(1.5);
    expect([high.position[0], high.position[2]]).toEqual([flat.position[0], flat.position[2]]);
  });

  it('follows the rider up the kicker, so takeoff does not jump the view', () => {
    const onLip = chaseCamera({ ...grounded, y: RAMP_HEIGHT });
    const justOff = chaseCamera(airborne(RAMP_HEIGHT, 5));
    expect(onLip).toEqual(justOff);
  });
});

describe('shadowUnder', () => {
  it('stays under the board on the snow and on the kicker', () => {
    expect(shadowUnder(grounded)).toEqual({ drop: 0, scale: 1 });
    expect(shadowUnder({ ...grounded, y: 0.5 })).toEqual({ drop: 0, scale: 1 });
  });

  it('drops to the snow and shrinks while the rider is in the air', () => {
    const low = shadowUnder(airborne(1.3, 0));
    const high = shadowUnder(airborne(2.6, 0));
    expect(low.drop).toBeCloseTo(1.3 / RIDER_SCALE);
    expect(high.drop).toBeCloseTo(2.6 / RIDER_SCALE);
    expect(high.scale).toBeLessThan(low.scale);
    expect(high.scale).toBeGreaterThan(0.5);
  });
});

describe('riderYaw', () => {
  const missed: Ride = { ...grounded, crashed: true, missed: 1.75 };

  it('keeps the board at the angle of a missed landing through the crash tumble', () => {
    expect(riderYaw({ phase: 'riding', ride: missed, crashMs: 0 })).toBe(1.75);
    expect(riderYaw({ phase: 'result', ride: missed, crashMs: 1399 })).toBe(1.75);
  });

  it('faces the camera in the result portrait after a missed landing', () => {
    expect(riderYaw({ phase: 'result', ride: missed, crashMs: 1400 })).toBe(0);
  });

  it('turns the rider with the spin and faces downhill on the ground', () => {
    expect(riderYaw({ phase: 'riding', ride: grounded, crashMs: null })).toBe(0);
    const spinning = { ...airborne(1, 0), air: { vy: 0, spin: -2, armed: true, launched: true } };
    expect(riderYaw({ phase: 'riding', ride: spinning, crashMs: null })).toBe(-2);
  });
});

describe('riderPitch', () => {
  it('is level on flat snow', () => {
    expect(riderPitch(grounded)).toBe(0);
  });

  it('follows the kicker surface, 0.35 rad nose up at the lip', () => {
    const lipSlope = Math.atan((2 * RAMP_HEIGHT) / RAMP_LENGTH);
    expect(riderPitch({ ...grounded, y: RAMP_HEIGHT })).toBeCloseTo(lipSlope);
    expect(lipSlope).toBeCloseTo(0.35, 2);
    expect(riderPitch({ ...grounded, y: RAMP_HEIGHT / 4 })).toBeCloseTo(
      Math.atan(RAMP_HEIGHT / RAMP_LENGTH),
    );
  });

  it('points along the flight path in the air, never past the lip angle', () => {
    expect(riderPitch(airborne(1, 2))).toBeCloseTo(Math.atan2(2, 12));
    expect(riderPitch(airborne(1, -2))).toBeCloseTo(-Math.atan2(2, 12));
    expect(riderPitch(airborne(1, 9))).toBeCloseTo(0.35, 2);
    expect(riderPitch(airborne(1, -9))).toBeCloseTo(-0.35, 2);
  });
});
