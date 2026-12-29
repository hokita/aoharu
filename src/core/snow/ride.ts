import { hitsObstacle, offCourse } from './collide';
import { chunkAt, chunkIndexAt } from './course';
import {
  CARVE_ACCEL,
  CARVE_RELEASE,
  CARVE_SPEED,
  MAX_FRAME_MS,
  MAX_SPEED,
  SPEED_GAIN,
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
}

export function initialRide(seed: number): Ride {
  return { t: 0, x: 0, vx: 0, z: 0, v: START_SPEED, crashed: false, seed };
}

function approach(value: number, target: number, maxDelta: number): number {
  if (Math.abs(target - value) <= maxDelta) return target;
  return value + Math.sign(target - value) * maxDelta;
}

function crashes(seed: number, x: number, z: number): boolean {
  if (offCourse(x)) return true;
  const index = chunkIndexAt(z);
  return NEIGHBOURS.some((offset) => hitsObstacle(x, z, chunkAt(seed, index + offset)));
}

function substep(ride: Ride, steer: Steer, dt: number): Ride {
  const t = ride.t + dt;
  const v = Math.min(START_SPEED + SPEED_GAIN * t, MAX_SPEED);
  const rate = steer === 0 ? CARVE_RELEASE : CARVE_ACCEL;
  const vx = approach(ride.vx, steer * CARVE_SPEED, rate * dt);
  const x = ride.x + vx * dt;
  const z = ride.z + v * dt;
  return { ...ride, t, v, vx, x, z, crashed: crashes(ride.seed, x, z) };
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
