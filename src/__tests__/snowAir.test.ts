import { describe, expect, it } from 'vitest';

import { chunkAt, chunkIndexAt } from '../core/snow/course';
import {
  airSeconds,
  landingZ,
  type Ramp,
  rampAt,
  rampHeightAt,
  speedAtZ,
} from '../core/snow/ramps';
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
  RIDER_R,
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
  const x = ramp.x + dx;
  const z = ramp.z - 0.05;
  return { ...initialRide(seed), t: T, x, z, y: rampHeightAt(ramp, x, z) };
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

  it('rides up the kicker surface from its foot, even at top speed', () => {
    for (const t of [T, 200]) {
      let ride: Ride = { ...beforeLip(ramp), t, z: ramp.z - RAMP_LENGTH - 0.2, y: 0 };
      while (ride.z < ramp.z - RAMP_LENGTH / 2) ride = stepRide(ride, 0, STEP_MS);
      expect(Math.abs(ride.y - rampHeightAt(ramp, ride.x, ride.z))).toBeLessThan(0.02);
    }
    const beside = { ...beforeLip(ramp), x: ramp.x + 3, z: ramp.z - 2, y: 0 };
    expect(stepRide(beside, 0, STEP_MS).y).toBe(0);
  });
});

describe('entering and leaving a kicker by its side', () => {
  const ramp = firstRamp(SEED);
  const MAX_CLIMB_PER_STEP = 0.21;
  const side = RAMP_WIDTH / 2;

  function heights(start: Ride, steer: Steer, steps: number): Ride[] {
    const path = [start];
    for (let i = 0; i < steps; i++) path.push(stepRide(path[i], steer, STEP_MS));
    return path;
  }

  it('climbs onto the surface over a few steps instead of popping up', () => {
    const start = {
      ...beforeLip(ramp),
      x: ramp.x - side - 0.05,
      vx: CARVE_SPEED,
      z: ramp.z - 2.5,
      y: 0,
    };
    const path = heights(start, 1, 10);
    for (let i = 1; i < path.length; i++) {
      expect(path[i].y - path[i - 1].y).toBeLessThanOrEqual(MAX_CLIMB_PER_STEP);
      expect(path[i].y).toBeGreaterThanOrEqual(path[i - 1].y);
    }
    const on = path[path.length - 1];
    expect(on.y).toBeCloseTo(rampHeightAt(ramp, on.x, on.z), 1);
    expect(on.y).toBeGreaterThan(0.4);
  });

  it('launches from where the rider is when the lip corner is cut', () => {
    const start = { ...beforeLip(ramp), x: ramp.x - side - 0.08, vx: CARVE_SPEED, y: 0 };
    const next = stepRide(start, 1, STEP_MS);
    expect(next.air?.vy).toBeCloseTo(LAUNCH_BASE + LAUNCH_PER_SPEED * V, 1);
    expect(next.y).toBeLessThanOrEqual(MAX_CLIMB_PER_STEP);
  });

  it('falls off the side from its height instead of snapping to the snow', () => {
    const z = ramp.z - 0.8;
    const y = rampHeightAt(ramp, ramp.x, z);
    const start = { ...beforeLip(ramp), x: ramp.x + side - 0.05, vx: CARVE_SPEED, z, y };
    const off = stepRide(start, 1, STEP_MS);
    expect(Math.abs(off.x - ramp.x)).toBeGreaterThan(side);
    expect(off.air?.vy).toBeLessThanOrEqual(0);
    expect(off.air?.vy).toBeGreaterThan(-0.5);
    expect(y - off.y).toBeLessThan(0.05);
    const { landed, steps } = fly(off, 1);
    expect(steps).toBeGreaterThan(10);
    expect(landed).toMatchObject({ y: 0, air: null, crashed: false });
  });

  it('crashes when a fall off the side comes down on a rock', () => {
    const seed = 3;
    const kicker = [...Array(80).keys()]
      .map((index) => rampAt(seed, index))
      .find((found) => found !== null && Math.abs(found.z - 1160) < 0.5);
    if (kicker === undefined || kicker === null) throw new Error('seed 3 has no kicker at 1,160 m');
    const z = kicker.z - 0.5;
    const t = (speedAtZ(z) - START_SPEED) / SPEED_GAIN;
    const start: Ride = {
      ...initialRide(seed),
      t,
      v: speedAtZ(z),
      x: kicker.x + side - 0.05,
      vx: CARVE_SPEED,
      z,
      y: rampHeightAt(kicker, kicker.x, z),
    };
    const { landed } = fly(start, 1);
    const under = [-1, 0, 1]
      .flatMap((offset) => chunkAt(seed, chunkIndexAt(landed.z) + offset))
      .filter((o) => Math.hypot(o.x - landed.x, o.z - landed.z) < o.r + RIDER_R);
    expect(under.map((o) => o.kind)).toEqual(['rock']);
    expect(landed).toMatchObject({ y: 0, air: null, crashed: true });
  });

  it('never moves the rider more than one step of climb or fall on any side crossing', () => {
    for (const fromLip of [0.3, 1, 2, 3, 4.5]) {
      for (const direction of [-1, 1] as const) {
        const start = {
          ...beforeLip(ramp),
          x: ramp.x - direction * (side + 0.3),
          vx: direction * CARVE_SPEED,
          z: ramp.z - fromLip,
          y: 0,
        };
        const path = heights(start, direction, 30);
        for (let i = 1; i < path.length; i++) {
          expect(Math.abs(path[i].y - path[i - 1].y)).toBeLessThanOrEqual(MAX_CLIMB_PER_STEP);
        }
      }
    }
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
