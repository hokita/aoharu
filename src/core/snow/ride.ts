import { type Air, airStep, dropOff, leavesLip, takeoff } from './air';
import { hitsObstacle, offCourse } from './collide';
import { chunkAt, chunkIndexAt } from './course';
import { approach, speedAt } from './motion';
import { rampAt, rampHeightAt } from './ramps';
import type { Landing } from './tricks';
import {
  CARVE_ACCEL,
  CARVE_RELEASE,
  CARVE_SPEED,
  MAX_FRAME_MS,
  RAMP_CLIMB_PER_SPEED,
  RAMP_HEIGHT,
  START_SPEED,
  STEP_MS,
} from './tuning';

export type Steer = -1 | 0 | 1;

const NEIGHBOURS = [-1, 0, 1] as const;

export interface Ride {
  t: number;
  x: number;
  vx: number;
  z: number;
  v: number;
  crashed: boolean;
  seed: number;
  y: number;
  air: Air | null;
  bonus: number;
  landed: Landing | null;
  missed: number | null;
}

export function initialRide(seed: number): Ride {
  return {
    t: 0,
    x: 0,
    vx: 0,
    z: 0,
    v: START_SPEED,
    crashed: false,
    seed,
    y: 0,
    air: null,
    bonus: 0,
    landed: null,
    missed: null,
  };
}

function crashes(seed: number, x: number, z: number): boolean {
  if (offCourse(x)) return true;
  const index = chunkIndexAt(z);
  return NEIGHBOURS.some((offset) => hitsObstacle(x, z, chunkAt(seed, index + offset)));
}

function groundStep(ride: Ride, steer: Steer, dt: number): Ride {
  const t = ride.t + dt;
  const v = speedAt(t);
  const rate = steer === 0 ? CARVE_RELEASE : CARVE_ACCEL;
  const vx = approach(ride.vx, steer * CARVE_SPEED, rate * dt);
  const x = ride.x + vx * dt;
  const z = ride.z + v * dt;
  const moved = { ...ride, t, v, vx, x, z };
  const ramp = rampAt(ride.seed, chunkIndexAt(z));
  const climbed = ride.y + RAMP_CLIMB_PER_SPEED * v * dt;
  if (ramp !== null && leavesLip(ramp, ride.z, x, z)) {
    return takeoff({ ...moved, y: Math.min(RAMP_HEIGHT, climbed) }, steer);
  }
  const surface = ramp === null ? 0 : rampHeightAt(ramp, x, z);
  if (surface < ride.y) return dropOff(moved);
  return { ...moved, y: Math.min(surface, climbed), crashed: crashes(ride.seed, x, z) };
}

function flightStep(ride: Ride, air: Air, steer: Steer, dt: number): Ride {
  const next = airStep(ride, air, steer, dt);
  if (next.air !== null || next.crashed) return next;
  return { ...next, crashed: crashes(next.seed, next.x, next.z) };
}

function substep(ride: Ride, steer: Steer, dt: number): Ride {
  return ride.air === null ? groundStep(ride, steer, dt) : flightStep(ride, ride.air, steer, dt);
}

export function stepRide(ride: Ride, steer: Steer, dtMs: number): Ride {
  let remaining = Math.min(Math.max(dtMs, 0), MAX_FRAME_MS);
  let next = ride;
  while (remaining > 0 && !next.crashed) {
    const slice = Math.min(STEP_MS, remaining);
    next = substep(next, steer, slice / 1000);
    remaining -= slice;
  }
  return next;
}

export function distanceOf(ride: Ride): number {
  return Math.floor(ride.z);
}

export function scoreOf(ride: Ride): number {
  return distanceOf(ride) + ride.bonus;
}
