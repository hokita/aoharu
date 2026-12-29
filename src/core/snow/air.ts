import { offCourse } from './collide';
import { approach, speedAt } from './motion';
import { launchSpeed, type Ramp } from './ramps';
import { CARVE_RELEASE, GRAVITY, RAMP_WIDTH } from './tuning';

export interface Air {
  vy: number;
}

interface Flying {
  t: number;
  x: number;
  vx: number;
  z: number;
  v: number;
  y: number;
  air: Air | null;
  crashed: boolean;
}

export function leavesLip(ramp: Ramp, fromZ: number, x: number, z: number): boolean {
  return fromZ < ramp.z && z >= ramp.z && Math.abs(x - ramp.x) <= RAMP_WIDTH / 2;
}

export function takeoff<R extends Flying>(ride: R): R {
  return { ...ride, air: { vy: launchSpeed(ride.v) } };
}

export function dropOff<R extends Flying>(ride: R): R {
  return { ...ride, air: { vy: 0 } };
}

export function airStep<R extends Flying>(ride: R, air: Air, dt: number): R {
  const t = ride.t + dt;
  const v = speedAt(t);
  const vx = approach(ride.vx, 0, CARVE_RELEASE * dt);
  const x = ride.x + vx * dt;
  const z = ride.z + v * dt;
  const vy = air.vy - GRAVITY * dt;
  const y = ride.y + vy * dt;
  const moved = { ...ride, t, v, vx, x, z, crashed: offCourse(x) };
  return y > 0 ? { ...moved, y, air: { vy } } : { ...moved, y: 0, air: null };
}
