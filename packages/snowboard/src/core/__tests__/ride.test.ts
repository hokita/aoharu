import { describe, expect, it } from 'vitest';

import type { Intent } from '../input.ts';
import { CRUISE_SPEED, GRAVITY, rideStep, startRide } from '../ride.ts';

const STEP = 1 / 60;
const intent = (over: Partial<Intent> = {}): Intent => ({
  edge: 0,
  crouch: false,
  jump: null,
  skid: false,
  ...over,
});

function ride(seconds: number, over: Partial<Intent>) {
  let state = startRide();
  for (let t = 0; t < seconds; t += STEP) state = rideStep(state, intent(over), true, STEP).ride;
  return state;
}

describe('rideStep', () => {
  it('slows to a stop while braking, then picks cruise speed back up', () => {
    const braked = ride(3, { skid: true });
    expect(braked.speed).toBe(0);
    let state = rideStep(braked, intent({ skid: true }), true, STEP).ride;
    expect(state.position).toEqual(braked.position);
    for (let t = 0; t < 1; t += STEP) state = rideStep(state, intent(), true, STEP).ride;
    expect(state.speed).toBeGreaterThan(0);
    expect(state.speed).toBeLessThan(CRUISE_SPEED);
    for (let t = 0; t < 10; t += STEP) state = rideStep(state, intent(), true, STEP).ride;
    expect(state.speed).toBe(CRUISE_SPEED);
  });

  it('rides straight downhill (+z) at cruise speed with no edge', () => {
    const state = ride(1, {});
    expect(state.position.x).toBeCloseTo(0, 5);
    expect(state.position.z).toBeCloseTo(CRUISE_SPEED, 0);
  });

  it('turns toward the edge side: right edge heads to −x when facing +z', () => {
    expect(ride(1, { edge: 1 }).position.x).toBeLessThan(-0.5);
    expect(ride(1, { edge: -1 }).position.x).toBeGreaterThan(0.5);
  });

  it('leaves the ground on a jump and reports takeoff, then lands', () => {
    const first = rideStep(startRide(), intent({ jump: 1 }), true, STEP);
    expect(first.event).toBe('takeoff');
    let state = first.ride;
    let landedAt = -1;
    for (let i = 1; i < 200 && landedAt < 0; i++) {
      const step = rideStep(state, intent(), true, STEP);
      state = step.ride;
      if (step.event === 'clean-landing') landedAt = i * STEP;
    }
    expect(state.position.y).toBe(0);
    expect(landedAt).toBeGreaterThan(0.4);
    expect(landedAt).toBeLessThan((2 * 4.7) / GRAVITY + 0.05);
  });

  it('stands still while the run is not moving', () => {
    const state = rideStep(startRide(), intent({ edge: 1 }), false, STEP).ride;
    expect(state.position).toEqual(startRide().position);
  });
});
