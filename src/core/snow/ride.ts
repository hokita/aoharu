import { type Air, airStep, leavesLip, takeoff } from './air';
import { hitsObstacle, offCourse } from './collide';
import { chunkAt, chunkIndexAt } from './course';
import { approach, speedAt } from './motion';
import { rampAt, rampHeightAt } from './ramps';
import {
  CARVE_ACCEL,
  CARVE_RELEASE,
  CARVE_SPEED,
  MAX_FRAME_MS,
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
}

export function initialRide(seed: number): Ride {
  return { t: 0, x: 0, vx: 0, z: 0, v: START_SPEED, crashed: false, seed, y: 0, air: null };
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
  if (ramp !== null && leavesLip(ramp, ride.z, x, z)) return takeoff(moved);
  const y = ramp === null ? 0 : rampHeightAt(ramp, x, z);
  return { ...moved, y, crashed: crashes(ride.seed, x, z) };
}

function substep(ride: Ride, steer: Steer, dt: number): Ride {
  return ride.air === null ? groundStep(ride, steer, dt) : airStep(ride, ride.air, dt);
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

export function scoreOf(ride: Ride): number {
  return Math.floor(ride.z);
}
