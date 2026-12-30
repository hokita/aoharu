import type { Ride, Vec3 } from './ride.ts';

export const CHASE_BACK = 4.5;
export const CHASE_UP = 1.8;
const LOOK_AHEAD = 6;
const LOOK_HEIGHT = 0.9;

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
