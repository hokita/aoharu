import { offCourse } from './collide';
import { approach, speedAt } from './motion';
import { launchSpeed, type Ramp } from './ramps';
import { halfTurns, type Landing, landsClean, stepSpin, trickBonus } from './tricks';
import { CARVE_RELEASE, GRAVITY, RAMP_WIDTH } from './tuning';

export interface Air {
  vy: number;
  spin: number;
  armed: boolean;
  launched: boolean;
}

type Steer = -1 | 0 | 1;

interface Flying {
  t: number;
  x: number;
  vx: number;
  z: number;
  v: number;
  y: number;
  air: Air | null;
  crashed: boolean;
  bonus: number;
  landed: Landing | null;
  missed: number | null;
}

export function leavesLip(ramp: Ramp, fromZ: number, x: number, z: number): boolean {
  return fromZ < ramp.z && z >= ramp.z && Math.abs(x - ramp.x) <= RAMP_WIDTH / 2;
}

export function takeoff<R extends Flying>(ride: R, steer: Steer): R {
  return { ...ride, air: { vy: launchSpeed(ride.v), spin: 0, armed: steer === 0, launched: true } };
}

export function dropOff<R extends Flying>(ride: R): R {
  return { ...ride, air: { vy: 0, spin: 0, armed: false, launched: false } };
}

function touchdown<R extends Flying>(ride: R, spin: number): R {
  const grounded = { ...ride, y: 0, air: null };
  if (!landsClean(spin)) return { ...grounded, crashed: true, missed: spin };
  const turns = halfTurns(spin);
  const bonus = trickBonus(turns);
  return { ...grounded, bonus: ride.bonus + bonus, landed: { turns, bonus, t: ride.t } };
}

export function airStep<R extends Flying>(ride: R, air: Air, steer: Steer, dt: number): R {
  const t = ride.t + dt;
  const v = speedAt(t);
  const vx = approach(ride.vx, 0, CARVE_RELEASE * dt);
  const x = ride.x + vx * dt;
  const z = ride.z + v * dt;
  const turned = stepSpin(air, steer, dt);
  const vy = air.vy - GRAVITY * dt;
  const y = ride.y + vy * dt;
  const moved = { ...ride, t, v, vx, x, z, crashed: offCourse(x) };
  return y > 0 ? { ...moved, y, air: { ...turned, vy } } : touchdown(moved, turned.spin);
}
