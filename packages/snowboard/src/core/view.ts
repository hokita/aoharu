import { wrapAngle } from './angle.ts';
import type { Game } from './game.ts';
import type { Ride, Vec3 } from './ride.ts';
import type { Riding } from './riderPose.ts';

const DEGREES = Math.PI / 180;

export const CHASE_BACK = 3.2;
export const CHASE_UP = 1.5;
const LOOK_AHEAD = 6;
const LOOK_HEIGHT = 0.3;
const CHASE_SWING = -22 * DEGREES;
const AIM_TOWARD_TRAVEL = 0.6;
const AIM_OFF_RIDER = 14 * DEGREES;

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

export function ridingOf(spin: number): Riding {
  return Math.cos(spin) < 0 ? 'switch' : 'regular';
}

export function riderYaw(heading: number): number {
  return heading - Math.PI / 2;
}

export function panTowardLean(cameraLag: number): number {
  return Math.sign(cameraLag) === Math.sign(CHASE_SWING) ? cameraLag : 0;
}

export function lookTarget(eye: Vec3, rider: Vec3, heading: number, scale: number, pan = 0): Vec3 {
  const toRider = Math.atan2(rider.x - eye.x, rider.z - eye.z);
  const turn = wrapAngle(heading - toRider) * AIM_TOWARD_TRAVEL;
  const look = toRider + Math.max(-AIM_OFF_RIDER, Math.min(AIM_OFF_RIDER, turn)) + pan;
  return {
    x: rider.x + Math.sin(look) * LOOK_AHEAD * scale,
    y: rider.y + LOOK_HEIGHT * scale,
    z: rider.z + Math.cos(look) * LOOK_AHEAD * scale,
  };
}

export function chaseCamera(rider: Vec3, heading: number): { position: Vec3; target: Vec3 } {
  const behind = heading + CHASE_SWING;
  const position = {
    x: rider.x - Math.sin(behind) * CHASE_BACK,
    y: rider.y + CHASE_UP,
    z: rider.z - Math.cos(behind) * CHASE_BACK,
  };
  return { position, target: lookTarget(position, rider, heading, 1) };
}

const LANDSCAPE_FOV = 55;
const MIN_ACROSS_RADIANS = 40 * DEGREES;

export function verticalFov(aspect: number): number {
  const portrait = (2 * Math.atan(Math.tan(MIN_ACROSS_RADIANS / 2) / aspect) * 180) / Math.PI;
  return Math.max(LANDSCAPE_FOV, portrait);
}
