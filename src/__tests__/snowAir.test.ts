import { describe, expect, it } from 'vitest';

import { chunkAt } from '../core/snow/course';
import { airSeconds, landingZ, type Ramp, rampAt } from '../core/snow/ramps';
import { initialRide, type Ride, type Steer, stepRide } from '../core/snow/ride';
import {
  CARVE_RELEASE,
  CARVE_SPEED,
  HALF_WIDTH,
  LAUNCH_BASE,
  LAUNCH_PER_SPEED,
  RAMP_HEIGHT,
  RAMP_LENGTH,
  RAMP_WIDTH,
  SPEED_GAIN,
  START_SPEED,
  STEP_MS,
} from '../core/snow/tuning';

const SEED = 7;
const T = 10;
const V = START_SPEED + SPEED_GAIN * T;
const MAX_FLIGHT_STEPS = 200;

function firstRamp(seed: number): Ramp {
  for (let index = 0; index < 40; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null) return ramp;
  }
  throw new Error(`seed ${seed} has no kicker in its first 40 chunks`);
}

function beforeLip(ramp: Ramp, seed = SEED, dx = 0): Ride {
  return { ...initialRide(seed), t: T, x: ramp.x + dx, z: ramp.z - 0.05 };
}

function fly(ride: Ride, steer: Steer = 0): { landed: Ride; steps: number } {
  let next = stepRide(ride, steer, STEP_MS);
  let steps = 1;
  while (next.air !== null && !next.crashed && steps < MAX_FLIGHT_STEPS) {
    next = stepRide(next, steer, STEP_MS);
    steps += 1;
  }
  return { landed: next, steps };
}

describe('takeoff', () => {
  const ramp = firstRamp(SEED);

  it('starts on the ground', () => {
    expect(initialRide(SEED)).toMatchObject({ y: 0, air: null });
  });

  it('launches when the lip is crossed inside the kicker, from lip height', () => {
    const next = stepRide(beforeLip(ramp), 0, STEP_MS);
    expect(next.air?.vy).toBeCloseTo(LAUNCH_BASE + LAUNCH_PER_SPEED * V, 1);
    expect(next.y).toBeCloseTo(RAMP_HEIGHT, 1);
    expect(next.crashed).toBe(false);
  });

  it('launches at the edge of the kicker and not just beside it', () => {
    const inside = RAMP_WIDTH / 2 - 0.01;
    expect(stepRide(beforeLip(ramp, SEED, inside), 0, STEP_MS).air).not.toBeNull();
    expect(stepRide(beforeLip(ramp, SEED, RAMP_WIDTH / 2 + 0.01), 0, STEP_MS).air).toBeNull();
    expect(stepRide(beforeLip(ramp, SEED, -1.3), 0, STEP_MS).air).toBeNull();
  });

  it('rides up the kicker before the lip', () => {
    const halfway = { ...beforeLip(ramp), z: ramp.z - RAMP_LENGTH / 2 - V * (STEP_MS / 1000) };
    expect(stepRide(halfway, 0, STEP_MS).y).toBeCloseTo(RAMP_HEIGHT / 4, 1);
    expect(stepRide({ ...halfway, x: ramp.x + 3 }, 0, STEP_MS).y).toBe(0);
  });
});

describe('flight', () => {
  const ramp = firstRamp(SEED);

  it('lands after the airtime for its speed, on the snow, still riding', () => {
    const { landed, steps } = fly(beforeLip(ramp));
    expect(Math.abs(steps * (STEP_MS / 1000) - airSeconds(V))).toBeLessThan(0.04);
    expect(landed).toMatchObject({ y: 0, air: null, crashed: false });
  });

  it('rises, peaks above the lip and comes down', () => {
    let ride = stepRide(beforeLip(ramp), 0, STEP_MS);
    let peak = ride.y;
    while (ride.air !== null) {
      ride = stepRide(ride, 0, STEP_MS);
      peak = Math.max(peak, ride.y);
    }
    expect(peak).toBeGreaterThan(RAMP_HEIGHT + 0.5);
    expect(peak).toBeLessThan(3.5);
  });

  it('keeps moving forward at the ground speed', () => {
    const { landed, steps } = fly(beforeLip(ramp));
    const seconds = steps * (STEP_MS / 1000);
    expect(landed.z - ramp.z).toBeCloseTo(V * seconds, 0);
    expect(landed.v).toBeCloseTo(START_SPEED + SPEED_GAIN * landed.t);
  });

  it('lets lateral speed die at 20 m/s² whatever is held', () => {
    for (const steer of [-1, 0, 1] as const) {
      const start = { ...beforeLip(ramp), vx: CARVE_SPEED };
      const airborne = stepRide(start, 0, STEP_MS);
      const next = stepRide(airborne, steer, STEP_MS);
      expect(next.vx).toBeCloseTo(airborne.vx - CARVE_RELEASE * (STEP_MS / 1000));
      const { landed } = fly(start, steer);
      expect(landed.vx).toBe(0);
      expect(landed.x - start.x).toBeLessThan(1.35);
    }
  });

  it('gives the same jump in one 50 ms step as in three 1/60 s steps', () => {
    const start = beforeLip(ramp);
    const slow = stepRide(start, 0, 50);
    let fast = start;
    for (let i = 0; i < 3; i++) fast = stepRide(fast, 0, STEP_MS);
    expect(slow.air?.vy).toBeCloseTo(fast.air?.vy ?? Number.NaN, 6);
    expect(slow.y).toBeCloseTo(fast.y, 6);
    expect(slow.z).toBeCloseTo(fast.z, 6);
  });
});

describe('obstacles and the edge while airborne', () => {
  function rockUnderFlight(): { seed: number; ramp: Ramp; rock: { x: number; z: number } } {
    for (let seed = 1; seed <= 300; seed++) {
      for (let index = 5; index < 80; index++) {
        const ramp = rampAt(seed, index);
        if (ramp === null) continue;
        const rock = [0, 1, 2]
          .flatMap((offset) => chunkAt(seed, index + offset))
          .find(
            (o) =>
              o.kind === 'rock' &&
              Math.abs(o.x - ramp.x) < RAMP_WIDTH / 2 - 0.2 &&
              o.z > ramp.z + 3 &&
              o.z < landingZ(ramp) - 5,
          );
        if (rock !== undefined) return { seed, ramp, rock };
      }
    }
    throw new Error('no seed in 1-300 has a rock under a flight path');
  }

  it('flies over a rock that ends the same line ridden on the ground', () => {
    const { seed, ramp, rock } = rockUnderFlight();
    const t = (Math.sqrt(START_SPEED ** 2 + 2 * SPEED_GAIN * ramp.z) - START_SPEED) / SPEED_GAIN;
    const start: Ride = { ...initialRide(seed), t, x: rock.x, z: ramp.z - 0.05 };
    const { landed } = fly(start);
    expect(landed.z).toBeGreaterThan(rock.z);
    expect(landed.crashed).toBe(false);
    const onSnow: Ride = { ...start, z: rock.z - 2, x: rock.x };
    let ride = onSnow;
    for (let i = 0; i < 30 && !ride.crashed; i++) ride = stepRide(ride, 0, STEP_MS);
    expect(ride.crashed).toBe(true);
  });

  it('crashes when it drifts past the course edge in the air', () => {
    const ramp = firstRamp(SEED);
    const airborne = stepRide(beforeLip(ramp), 0, STEP_MS);
    const drifting = { ...airborne, x: HALF_WIDTH - 0.01, vx: CARVE_SPEED };
    expect(stepRide(drifting, 0, STEP_MS).crashed).toBe(true);
  });
});
