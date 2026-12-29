import { describe, expect, it } from 'vitest';

import { initialRide, type Ride, scoreOf, stepRide } from '../core/snow/ride';
import { MAX_SPEED, START_SPEED } from '../core/snow/tuning';

const FRAME_MS = 1000 / 60;

function ride(seconds: number, steer: -1 | 0 | 1, from: Ride = initialRide(1)): Ride {
  let r = from;
  for (let i = 0; i < Math.round(seconds * 60); i++) r = stepRide(r, steer, FRAME_MS);
  return r;
}

describe('initialRide', () => {
  it('starts in the middle at the start speed', () => {
    expect(initialRide(4)).toEqual({
      t: 0,
      x: 0,
      vx: 0,
      z: 0,
      v: START_SPEED,
      crashed: false,
      seed: 4,
      y: 0,
      air: null,
      bonus: 0,
      landed: null,
      missed: null,
    });
  });
});

describe('stepRide', () => {
  it('advances at most 50 ms of motion for a huge frame', () => {
    const r = stepRide(initialRide(1), 0, 5000);
    expect(r.t).toBeCloseTo(0.05);
    expect(r.z).toBeLessThan(START_SPEED * 0.051);
  });

  it('gives the same result for one 50 ms frame and three 16.7 ms frames', () => {
    const one = stepRide(initialRide(1), 1, 50);
    const three = ride(0.05, 1);
    expect(one.x).toBeCloseTo(three.x, 6);
    expect(one.z).toBeCloseTo(three.z, 6);
  });

  it('speeds up by 0.12 m/s each second', () => {
    expect(ride(1, 0).v).toBeCloseTo(START_SPEED + 0.12, 3);
  });

  it('reaches 24 m/s and stays there', () => {
    const open = { ...initialRide(1), t: 116 };
    const later = ride(2, 0, open);
    expect(later.v).toBe(MAX_SPEED);
    expect(ride(1, 0, later).v).toBe(MAX_SPEED);
  });

  it('carves right at 7 m/s after holding right for 1 s', () => {
    const r = ride(1, 1);
    expect(r.vx).toBeCloseTo(7);
    expect(r.x).toBeGreaterThan(0);
  });

  it('carves left for a left hold', () => {
    const r = ride(1, -1);
    expect(r.vx).toBeCloseTo(-7);
    expect(r.x).toBeLessThan(0);
  });

  it('reaches full carve speed in about 0.23 s', () => {
    expect(ride(0.2, 1).vx).toBeLessThan(7);
    expect(ride(0.25, 1).vx).toBeCloseTo(7);
  });

  it('straightens out after the hold is released', () => {
    const carving = ride(0.5, 1);
    expect(ride(0.2, 0, carving).vx).toBeCloseTo(3, 0);
    expect(ride(0.5, 0, carving).vx).toBe(0);
  });

  it('crashes past the tree line', () => {
    const r = stepRide({ ...initialRide(1), x: 6.1 }, 0, FRAME_MS);
    expect(r.crashed).toBe(true);
  });

  it('crashes into an obstacle of the course', () => {
    let crashed = false;
    for (let seed = 1; seed <= 20 && !crashed; seed++)
      crashed = ride(30, 0, initialRide(seed)).crashed;
    expect(crashed).toBe(true);
  });

  it('stays clear of obstacles on the 30 m runway', () => {
    for (let seed = 1; seed <= 50; seed++)
      expect(ride(2.5, 0, initialRide(seed)).crashed).toBe(false);
  });

  it('stops moving once crashed', () => {
    const crashed = { ...initialRide(1), crashed: true, z: 12 };
    expect(stepRide(crashed, 1, FRAME_MS)).toEqual(crashed);
  });

  it('does not mutate its input', () => {
    const start = initialRide(1);
    stepRide(start, 1, FRAME_MS);
    expect(start).toEqual(initialRide(1));
  });
});

describe('scoreOf', () => {
  it('floors the distance in metres', () => {
    expect(scoreOf({ ...initialRide(1), z: 1240.9 })).toBe(1240);
  });
});
