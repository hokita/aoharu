import { wrapAngle } from './angle.ts';
import { fadeLevel } from './clips.ts';
import type { Ride, Vec3 } from './ride.ts';
import { riderYaw } from './view.ts';

export type View = { position: Vec3; target: Vec3 };

export const SWING_SECONDS = 1;
export const INTRO_BACK = 4.4;
const INTRO_UP = 1.1;
const INTRO_AIM_UP = 1.9;

export function introView(ride: Ride): View {
  const chest = riderYaw(ride.heading);
  const { x, y, z } = ride.position;
  return {
    position: {
      x: x + Math.sin(chest) * INTRO_BACK,
      y: y + INTRO_UP,
      z: z + Math.cos(chest) * INTRO_BACK,
    },
    target: { x, y: y + INTRO_AIM_UP, z },
  };
}

export function swingLevel(elapsed: number, reduceMotion: boolean): number {
  return reduceMotion ? 1 : fadeLevel(elapsed, SWING_SECONDS);
}

const mix = (from: number, to: number, level: number) => from + (to - from) * level;

function around(eye: Vec3, rider: Vec3) {
  const x = eye.x - rider.x;
  const z = eye.z - rider.z;
  return { azimuth: Math.atan2(x, z), distance: Math.hypot(x, z), height: eye.y - rider.y };
}

function aimOf(view: View, rider: Vec3) {
  const toRider = Math.atan2(rider.x - view.position.x, rider.z - view.position.z);
  const x = view.target.x - view.position.x;
  const z = view.target.z - view.position.z;
  return {
    turn: wrapAngle(Math.atan2(x, z) - toRider),
    reach: Math.hypot(x, z),
    rise: view.target.y - view.position.y,
  };
}

export function swingView(from: View, to: View, rider: Vec3, level: number): View {
  if (level <= 0) return from;
  if (level >= 1) return to;
  const start = around(from.position, rider);
  const end = around(to.position, rider);
  const azimuth = start.azimuth + wrapAngle(end.azimuth - start.azimuth) * level;
  const distance = mix(start.distance, end.distance, level);
  const position = {
    x: rider.x + Math.sin(azimuth) * distance,
    y: rider.y + mix(start.height, end.height, level),
    z: rider.z + Math.cos(azimuth) * distance,
  };
  const fromAim = aimOf(from, rider);
  const toAim = aimOf(to, rider);
  const look = azimuth + Math.PI + mix(fromAim.turn, toAim.turn, level);
  const reach = mix(fromAim.reach, toAim.reach, level);
  return {
    position,
    target: {
      x: position.x + Math.sin(look) * reach,
      y: position.y + mix(fromAim.rise, toAim.rise, level),
      z: position.z + Math.cos(look) * reach,
    },
  };
}
