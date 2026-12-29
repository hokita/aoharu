import { describe, expect, it } from 'vitest';

import { chunkAt, chunkStart, type Obstacle } from '../core/snow/course';
import { laneCentre } from '../core/snow/lane';
import {
  airSeconds,
  landingZ,
  type Ramp,
  rampAt,
  rampHeightAt,
  speedAtZ,
  visibleRamps,
} from '../core/snow/ramps';
import { initialRide, type Ride, stepRide } from '../core/snow/ride';
import {
  CARVE_SPEED,
  CHUNK_LENGTH,
  CORRIDOR_HALF,
  MAX_SPEED,
  PAD_SECONDS,
  RAMP_FIRST_CHUNK,
  RAMP_HEIGHT,
  RAMP_LENGTH,
  RAMP_MAX_X,
  RAMP_PERIOD,
  RAMP_SLOTS,
  RAMP_WIDTH,
  RIDER_R,
  SPEED_GAIN,
  START_SPEED,
  STEP_MS,
  VIEW_AHEAD,
} from '../core/snow/tuning';

const SEEDS = [1, 7, 42, 1234];
const BLOCKS = 20;
const APPROACH = RAMP_LENGTH + 6;
const PAD_STEPS = Math.round((PAD_SECONDS * 1000) / STEP_MS);
const ROCK_FREE_PAST_LIP = 1.5;
const ROCK_FREE_BEFORE_LANDING = 4;

function rampsOf(seed: number): { index: number; ramp: Ramp }[] {
  const found: { index: number; ramp: Ramp }[] = [];
  for (let index = 0; index < RAMP_FIRST_CHUNK + BLOCKS * RAMP_PERIOD; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null) found.push({ index, ramp });
  }
  return found;
}

function obstaclesAround(seed: number, index: number): Obstacle[] {
  return [-1, 0, 1, 2, 3].flatMap((offset) => chunkAt(seed, index + offset));
}

const padEnd = (ramp: Ramp) => landingZ(ramp) + speedAtZ(ramp.z) * PAD_SECONDS;
const reachesPad = (ramp: Ramp, o: Obstacle) => o.z - o.r - RIDER_R <= padEnd(ramp);
const inBand = (ramp: Ramp, o: Obstacle) => Math.abs(o.x - ramp.x) <= CORRIDOR_HALF;

describe('rampAt', () => {
  it('places one kicker in the first 4 chunks of every 7-chunk block from chunk 5', () => {
    expect([RAMP_FIRST_CHUNK, RAMP_PERIOD, RAMP_SLOTS]).toEqual([5, 7, 4]);
    for (const seed of SEEDS) {
      for (let block = 0; block < BLOCKS; block++) {
        const first = RAMP_FIRST_CHUNK + block * RAMP_PERIOD;
        const slots = Array.from({ length: RAMP_PERIOD }, (_, i) => i).filter(
          (i) => rampAt(seed, first + i) !== null,
        );
        expect(slots).toHaveLength(1);
        expect(slots[0]).toBeLessThan(RAMP_SLOTS);
      }
    }
  });

  it('keeps the runway and the first 5 chunks free of kickers', () => {
    for (const seed of SEEDS) {
      for (let index = -2; index < RAMP_FIRST_CHUNK; index++)
        expect(rampAt(seed, index)).toBeNull();
    }
  });

  it('puts the lip mid-chunk on the safe lane, at most 3.5 m off centre', () => {
    for (const seed of SEEDS) {
      for (const { index, ramp } of rampsOf(seed)) {
        expect(ramp.z).toBe(chunkStart(index) + CHUNK_LENGTH / 2);
        expect(Math.abs(ramp.x)).toBeLessThanOrEqual(RAMP_MAX_X);
        const lane = laneCentre(seed, index);
        expect(ramp.x).toBe(Math.max(-RAMP_MAX_X, Math.min(RAMP_MAX_X, lane)));
      }
    }
  });

  it('gives the same kicker for the same seed and index, and varies the slot between seeds', () => {
    expect(rampAt(7, rampsOf(7)[0].index)).toEqual(rampsOf(7)[0].ramp);
    const firstSlots = new Set(
      Array.from({ length: 40 }, (_, seed) => rampsOf(seed + 1)[0].index - RAMP_FIRST_CHUNK),
    );
    expect(firstSlots.size).toBe(RAMP_SLOTS);
  });
});

describe('flight', () => {
  it('knows the speed at a distance without simulating', () => {
    expect(speedAtZ(0)).toBe(START_SPEED);
    expect(speedAtZ(500)).toBeCloseTo(14.83, 2);
    expect(speedAtZ(5000)).toBe(MAX_SPEED);
  });

  it('flies 0.86 s at 10 m/s and 1.29 s at 24 m/s', () => {
    expect(airSeconds(10)).toBeCloseTo(0.863, 2);
    expect(airSeconds(24)).toBeCloseTo(1.294, 2);
  });

  it('lands 10 m past a lip at 140 m and 31 m past one at top speed', () => {
    expect(landingZ({ x: 0, z: 140 }) - 140).toBeCloseTo(10.5, 0);
    expect(landingZ({ x: 0, z: 3000 }) - 3000).toBeCloseTo(31.05, 1);
  });
});

describe('cleared zone', () => {
  it('leaves no tree within 3.2 m of the kicker line that the rider could touch from 11 m before the lip to the pad end', () => {
    for (const seed of SEEDS) {
      for (const { index, ramp } of rampsOf(seed)) {
        const trees = obstaclesAround(seed, index).filter(
          (o) =>
            o.kind === 'tree' && inBand(ramp, o) && o.z >= ramp.z - APPROACH && reachesPad(ramp, o),
        );
        expect(trees).toEqual([]);
      }
    }
  });

  it('leaves no rock on the approach or on the landing pad', () => {
    for (const seed of SEEDS) {
      for (const { index, ramp } of rampsOf(seed)) {
        const rocks = obstaclesAround(seed, index).filter(
          (o) => o.kind === 'rock' && inBand(ramp, o),
        );
        const onApproach = rocks.filter(
          (o) => o.z >= ramp.z - APPROACH && o.z <= ramp.z + ROCK_FREE_PAST_LIP,
        );
        const onPad = rocks.filter(
          (o) => o.z >= landingZ(ramp) - ROCK_FREE_BEFORE_LANDING && reachesPad(ramp, o),
        );
        expect([...onApproach, ...onPad]).toEqual([]);
      }
    }
  });

  function ridesPad(seed: number, ramp: Ramp, dx: number, vx: number): Ride | null {
    const z = ramp.z - 0.05;
    const v = speedAtZ(z);
    const x = ramp.x + dx;
    let ride: Ride = {
      ...initialRide(seed),
      t: (v - START_SPEED) / SPEED_GAIN,
      v,
      x,
      vx,
      z,
      y: rampHeightAt(ramp, x, z),
    };
    ride = stepRide(ride, 0, STEP_MS);
    if (ride.air === null || ride.air.vy <= 0) return null;
    while (ride.air !== null) ride = stepRide(ride, 0, STEP_MS);
    for (let step = 0; step < PAD_STEPS && !ride.crashed; step++) ride = stepRide(ride, 0, STEP_MS);
    return ride;
  }

  it('rides 0.6 s past the real touchdown without a crash from the kicker edge at 1,720 m, seed 37', () => {
    const found = rampsOf(37).find(({ ramp }) => ramp.z === 1720);
    if (found === undefined) throw new Error('seed 37 has no kicker at 1,720 m');
    expect(ridesPad(37, found.ramp, -1.19, 0)?.crashed).toBe(false);
  });

  it('rides 0.6 s past the real touchdown without a crash on every kicker, unsteered', () => {
    const crashes: string[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      for (const { ramp } of rampsOf(seed)) {
        for (const dx of [-1.19, 0, 1.19]) {
          for (const vx of [-CARVE_SPEED, 0, CARVE_SPEED]) {
            if (ridesPad(seed, ramp, dx, vx)?.crashed === true)
              crashes.push(`${seed} ${ramp.z} ${dx} ${vx}`);
          }
        }
      }
    }
    expect(crashes).toEqual([]);
  });

  it('keeps rocks under the flight path', () => {
    const under = Array.from({ length: 200 }, (_, i) => i + 1).flatMap((seed) =>
      rampsOf(seed).flatMap(({ index, ramp }) =>
        obstaclesAround(seed, index).filter(
          (o) =>
            o.kind === 'rock' &&
            inBand(ramp, o) &&
            o.z > ramp.z + ROCK_FREE_PAST_LIP &&
            o.z < landingZ(ramp) - ROCK_FREE_BEFORE_LANDING,
        ),
      ),
    );
    expect(under.length).toBeGreaterThan(0);
  });

  it('leaves obstacles outside the band alone', () => {
    const { index, ramp } = rampsOf(7)[8];
    const outside = obstaclesAround(7, index).filter(
      (o) => Math.abs(o.x - ramp.x) > CORRIDOR_HALF + o.r,
    );
    expect(outside.length).toBeGreaterThan(0);
  });
});

describe('rampHeightAt', () => {
  const ramp: Ramp = { x: 1, z: 200 };

  it('rises as the square of the way along the kicker, up to 0.9 m at the lip', () => {
    expect(RAMP_HEIGHT).toBe(0.9);
    expect(rampHeightAt(ramp, 1, 200)).toBeCloseTo(RAMP_HEIGHT);
    expect(rampHeightAt(ramp, 1, 200 - RAMP_LENGTH / 2)).toBeCloseTo(RAMP_HEIGHT / 4);
    expect(rampHeightAt(ramp, 1, 200 - RAMP_LENGTH)).toBe(0);
  });

  it('is flat beside the kicker, before it and past the lip', () => {
    expect(rampHeightAt(ramp, 1 + RAMP_WIDTH / 2 + 0.01, 199)).toBe(0);
    expect(rampHeightAt(ramp, 1, 200 - RAMP_LENGTH - 1)).toBe(0);
    expect(rampHeightAt(ramp, 1, 200.01)).toBe(0);
  });
});

describe('visibleRamps', () => {
  it('lists the kickers from one chunk behind to the end of the view', () => {
    const { ramp } = rampsOf(7)[0];
    expect(visibleRamps(7, ramp.z - 50)).toContainEqual(ramp);
    expect(visibleRamps(7, ramp.z + 5)).toContainEqual(ramp);
    expect(visibleRamps(7, ramp.z - VIEW_AHEAD - 2 * CHUNK_LENGTH)).not.toContainEqual(ramp);
    expect(visibleRamps(7, ramp.z + 2 * CHUNK_LENGTH)).not.toContainEqual(ramp);
  });
});
