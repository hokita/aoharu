import { describe, expect, it } from 'vitest';

import type { Intent } from '../input.ts';
import {
  GRAVITY,
  type Ground,
  PUSH_OFF_SPEED,
  type Ride,
  rideStep,
  startRide,
  TOP_SPEED,
} from '../ride.ts';

const STEP = 1 / 60;
const flat: Ground = () => 0;
const RAMP = { start: 2, end: 5, rise: 0.4 };
const ramp: Ground = (_x, z) =>
  z >= RAMP.start && z < RAMP.end ? RAMP.rise * (z - RAMP.start) : 0;
const intent = (over: Partial<Intent> = {}): Intent => ({
  edge: 0,
  crouch: false,
  jump: null,
  skid: false,
  ...over,
});

function ride(seconds: number, over: Partial<Intent>, from: Ride = startRide()) {
  let state = from;
  for (let t = 0; t < seconds; t += STEP)
    state = rideStep(state, intent(over), true, STEP, flat).ride;
  return state;
}

describe('rideStep', () => {
  it('pushes off, then gathers speed straight down the fall line up to a top speed', () => {
    expect(startRide().speed).toBe(PUSH_OFF_SPEED);
    const early = ride(2, {});
    expect(early.position.x).toBeCloseTo(0, 5);
    expect(early.speed).toBeGreaterThan(PUSH_OFF_SPEED + 1);
    const settled = ride(90, {});
    expect(settled.speed).toBeLessThanOrEqual(TOP_SPEED);
    expect(settled.speed).toBeGreaterThan(TOP_SPEED - 0.5);
  });

  it('pays speed for carving', () => {
    const fast = { ...startRide(), speed: 12 };
    const straight = rideStep(fast, intent(), true, STEP, flat).ride.speed;
    const carving = rideStep(fast, intent({ edge: 1 }), true, STEP, flat).ride.speed;
    expect(carving).toBeLessThan(straight);
  });

  it('slows across the slope and stops facing up it, never riding backwards', () => {
    const across = ride(2, {}, { ...startRide(), heading: Math.PI / 2, speed: 10 });
    expect(across.speed).toBeLessThan(10);
    const uphill = ride(5, {}, { ...startRide(), heading: Math.PI, speed: 6 });
    expect(uphill.speed).toBe(0);
  });

  it('slows to a stop while braking, then the slope picks speed back up', () => {
    const braked = ride(3, { skid: true }, { ...startRide(), speed: 12 });
    expect(braked.speed).toBe(0);
    const held = rideStep(braked, intent({ skid: true }), true, STEP, flat).ride;
    expect(held.position).toEqual(braked.position);
    expect(ride(1, {}, braked).speed).toBeGreaterThan(0.5);
  });

  it('turns toward the edge side: right edge heads to −x when facing +z', () => {
    expect(ride(1, { edge: 1 }).position.x).toBeLessThan(-0.5);
    expect(ride(1, { edge: -1 }).position.x).toBeGreaterThan(0.5);
  });

  it('leaves the ground on a jump and reports takeoff, then lands', () => {
    const first = rideStep(startRide(), intent({ jump: 1 }), true, STEP, flat);
    expect(first.event).toBe('takeoff');
    let state = first.ride;
    let landedAt = -1;
    for (let i = 1; i < 200 && landedAt < 0; i++) {
      const step = rideStep(state, intent(), true, STEP, flat);
      state = step.ride;
      if (step.event === 'clean-landing') landedAt = i * STEP;
    }
    expect(state.position.y).toBe(0);
    expect(landedAt).toBeGreaterThan(0.4);
    expect(landedAt).toBeLessThan((2 * 4.7) / GRAVITY + 0.05);
  });

  it('follows a ramp up, takes off at its lip and lands back on the snow', () => {
    let state = { ...startRide(), speed: 8 };
    const events: { event: string; z: number }[] = [];
    let peak = 0;
    for (let i = 0; i < 180; i++) {
      const step = rideStep(state, intent(), true, STEP, ramp);
      state = step.ride;
      peak = Math.max(peak, state.position.y);
      if (step.event) events.push({ event: step.event, z: state.position.z });
      if (state.position.z > RAMP.start + 0.5 && state.position.z < RAMP.end - 0.2) {
        expect(state.position.y).toBeCloseTo(ramp(0, state.position.z), 1);
      }
    }
    expect(events.map((e) => e.event)).toEqual(['takeoff', 'clean-landing']);
    expect(events[0]?.z).toBeGreaterThan(RAMP.end - 0.2);
    expect(events[0]?.z).toBeLessThan(RAMP.end + 0.2);
    expect(peak).toBeGreaterThan(RAMP.rise * (RAMP.end - RAMP.start) + 0.2);
    expect(state.position.y).toBe(0);
    expect(state.air).toBe(false);
  });

  it('steps up onto a kicker hit from the side without being flung into the sky', () => {
    const wall: Ground = (x) => (x > 1 ? 1 : 0);
    let state = { ...startRide(), heading: Math.PI / 2 };
    let peak = 0;
    for (let i = 0; i < 120; i++) {
      state = rideStep(state, intent(), true, STEP, wall).ride;
      peak = Math.max(peak, state.position.y);
    }
    expect(peak).toBeLessThan(1.5);
    expect(state.position.y).toBe(1);
  });

  it('stands still while the run is not moving', () => {
    const state = rideStep(startRide(), intent({ edge: 1 }), false, STEP, flat).ride;
    expect(state.position).toEqual(startRide().position);
  });
});
