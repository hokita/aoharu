import { wrapAngle } from './angle.ts';
import type { Game } from './game.ts';
import type { Ride, Vec3 } from './ride.ts';
import type { Riding } from './riderPose.ts';

const DEGREES = Math.PI / 180;

export const CHASE_BACK = 3.2;
export const CHASE_UP = 1.5;
const LOOK_AHEAD = 6;
const LOOK_HEIGHT = 0.3;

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

function shownAngle(previous: Game, current: Game, alpha: number, angle: (game: Game) => number) {
  const to = angle(current);
  if (previous.respawns !== current.respawns) return to;
  const from = angle(previous);
  return from + wrapAngle(to - from) * alpha;
}

export function shownSpin(previous: Game, current: Game, alpha: number): number {
  return shownAngle(previous, current, alpha, (game) => game.spin.angle);
}

export function shownFlip(previous: Game, current: Game, alpha: number): number {
  return shownAngle(previous, current, alpha, (game) => game.flip.angle);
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

export function lookTarget(eye: Vec3, rider: Vec3, scale: number): Vec3 {
  const toRider = Math.atan2(rider.x - eye.x, rider.z - eye.z);
  return {
    x: rider.x + Math.sin(toRider) * LOOK_AHEAD * scale,
    y: rider.y + LOOK_HEIGHT * scale,
    z: rider.z + Math.cos(toRider) * LOOK_AHEAD * scale,
  };
}

export function chaseCamera(
  rider: Vec3,
  heading: number,
  scale = 1,
): { position: Vec3; target: Vec3 } {
  const position = {
    x: rider.x - Math.sin(heading) * CHASE_BACK * scale,
    y: rider.y + CHASE_UP * scale,
    z: rider.z - Math.cos(heading) * CHASE_BACK * scale,
  };
  return { position, target: lookTarget(position, rider, scale) };
}

const BOOST_FROM = 20 / 3.6;
const BOOST_FULL = 70 / 3.6;
const MAX_BOOST = 7;

export function speedFovBoost(speed: number): number {
  const t = Math.min(1, Math.max(0, (speed - BOOST_FROM) / (BOOST_FULL - BOOST_FROM)));
  return MAX_BOOST * t;
}

export function dollyScale(baseFov: number, fov: number): number {
  return Math.tan((baseFov * DEGREES) / 2) / Math.tan((fov * DEGREES) / 2);
}

const LANDSCAPE_FOV = 55;
const MIN_ACROSS_RADIANS = 40 * DEGREES;

export function verticalFov(aspect: number): number {
  const portrait = (2 * Math.atan(Math.tan(MIN_ACROSS_RADIANS / 2) / aspect) * 180) / Math.PI;
  return Math.max(LANDSCAPE_FOV, portrait);
}

export const GRIND_LEAN = 0.2;
const SLIDE_TURN_SECONDS = 0.12;

export function grindLean(balance: number): number {
  return GRIND_LEAN * Math.max(-1, Math.min(1, balance));
}

export function slideTurn(current: number, grindTurn: number | null, dt: number): number {
  if (grindTurn !== null) return grindTurn;
  return current * Math.exp(-dt / SLIDE_TURN_SECONDS);
}

export const PRESS_PITCH = 8 * (Math.PI / 180);
const PRESS_EASE_SECONDS = 0.08;
const BOARD_HALF_LENGTH = 0.775;

export function easePress(current: number, end: 'nose' | 'tail' | null, dt: number): number {
  const target = end === 'nose' ? -PRESS_PITCH : end === 'tail' ? PRESS_PITCH : 0;
  return current + (target - current) * (1 - Math.exp(-dt / PRESS_EASE_SECONDS));
}

export function pressPivot(pitch: number): number {
  if (pitch === 0) return 0;
  return pitch < 0 ? BOARD_HALF_LENGTH : -BOARD_HALF_LENGTH;
}
