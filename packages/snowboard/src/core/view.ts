import { wrapAngle } from './angle.ts';
import type { Game } from './game.ts';
import type { Ride, Vec3 } from './ride.ts';

export const CHASE_BACK = 3.4;
export const CHASE_UP = 1.9;
export const LOOK_AHEAD = 6;
export const LOOK_HEIGHT = 0.9;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function blendRide(previous: Ride, current: Ride, alpha: number): Ride {
  return {
    ...current,
    position: {
      x: mix(previous.position.x, current.position.x, alpha),
      y: mix(previous.position.y, current.position.y, alpha),
      z: mix(previous.position.z, current.position.z, alpha),
    },
    heading: mix(previous.heading, current.heading, alpha),
  };
}

export function shownRide(previous: Game, current: Game, alpha: number): Ride {
  if (previous.respawns !== current.respawns) return current.ride;
  return blendRide(previous.ride, current.ride, alpha);
}

export function shownSpin(previous: Game, current: Game, alpha: number): number {
  const to = current.spin.angle;
  if (previous.respawns !== current.respawns) return to;
  const from = previous.spin.angle;
  return from + wrapAngle(to - from) * alpha;
}

export function riderLocal(value: number, spin: number): number {
  return value * Math.cos(spin);
}

export function riderYaw(heading: number): number {
  return heading - Math.PI / 2;
}

export function chaseCamera(rider: Vec3, heading: number): { position: Vec3; target: Vec3 } {
  const dx = Math.sin(heading);
  const dz = Math.cos(heading);
  return {
    position: { x: rider.x - dx * CHASE_BACK, y: rider.y + CHASE_UP, z: rider.z - dz * CHASE_BACK },
    target: {
      x: rider.x + dx * LOOK_AHEAD,
      y: rider.y + LOOK_HEIGHT,
      z: rider.z + dz * LOOK_AHEAD,
    },
  };
}

const LANDSCAPE_FOV = 55;
const MIN_ACROSS_RADIANS = (46 * Math.PI) / 180;

export function verticalFov(aspect: number): number {
  const portrait = (2 * Math.atan(Math.tan(MIN_ACROSS_RADIANS / 2) / aspect) * 180) / Math.PI;
  return Math.max(LANDSCAPE_FOV, portrait);
}
