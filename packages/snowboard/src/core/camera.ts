import { groundHeight } from './course.ts';
import type { Ride, Vec3 } from './ride.ts';
import { chaseCamera } from './view.ts';

export const PINE_CLEARANCE = 2.3;
const FOLLOW_RATE = 12;
const HEIGHT_RATE = 4;
const AIM_HEIGHT_RATE = 6;
const TURN_RATE = 5;
const TRAVEL_MIN_SPEED = 2;
const SNAP_DISTANCE = 15;
const GROUND_CLEARANCE = 0.8;
const SHAKE_AMPLITUDE = 0.12;
const SHAKE_HZ = 14;
const SHAKE_DECAY = 8;

export type Rig = {
  base: Vec3;
  position: Vec3;
  target: Vec3;
  heading: number;
  shake: number;
  shakeSeconds: number;
};

export type PineSpot = { x: number; z: number; scale: number };

export type RigInput = {
  ride: Ride;
  landed: boolean;
  reduceMotion: boolean;
  pines: PineSpot[];
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const approach = (from: number, to: number, t: number) => from + (to - from) * t;

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function travelHeading(ride: Ride, fallback: number): number {
  const { x, z } = ride.velocity;
  return Math.hypot(x, z) > TRAVEL_MIN_SPEED ? Math.atan2(x, z) : fallback;
}

function rigAt(ride: Ride, heading: number): Rig {
  const view = chaseCamera(ride.position, heading);
  return {
    base: view.position,
    position: view.position,
    target: view.target,
    heading,
    shake: 0,
    shakeSeconds: 0,
  };
}

export function startRig(ride: Ride): Rig {
  return rigAt(ride, travelHeading(ride, ride.heading));
}

function clearOfPines(eye: Vec3, rider: Vec3, pines: PineSpot[]): Vec3 {
  let reach = 1;
  const dx = eye.x - rider.x;
  const dz = eye.z - rider.z;
  const a = dx * dx + dz * dz;
  if (a === 0) return pushedOutOfCrowns(eye, pines);
  for (const pine of pines) {
    const radius = PINE_CLEARANCE * pine.scale;
    const fx = rider.x - pine.x;
    const fz = rider.z - pine.z;
    const c = fx * fx + fz * fz - radius * radius;
    if (c <= 0) continue;
    const b = 2 * (fx * dx + fz * dz);
    const disc = b * b - 4 * a * c;
    if (disc <= 0) continue;
    const enter = (-b - Math.sqrt(disc)) / (2 * a);
    if (enter >= 0 && enter < reach) reach = enter;
  }
  return pushedOutOfCrowns({ x: rider.x + dx * reach, y: eye.y, z: rider.z + dz * reach }, pines);
}

const PUSH_PASSES = 16;

function pushedOutOfCrowns(eye: Vec3, pines: PineSpot[]): Vec3 {
  let { x, z } = eye;
  for (let pass = 0; pass < PUSH_PASSES; pass++) {
    let moved = false;
    for (const pine of pines) {
      const radius = PINE_CLEARANCE * pine.scale;
      const away = Math.hypot(x - pine.x, z - pine.z);
      if (away >= radius - 1e-9 || away === 0) continue;
      x = pine.x + ((x - pine.x) / away) * radius;
      z = pine.z + ((z - pine.z) / away) * radius;
      moved = true;
    }
    if (!moved) break;
  }
  return { ...eye, x, z };
}

function aboveGround(eye: Vec3): Vec3 {
  return { ...eye, y: Math.max(eye.y, groundHeight(eye.x, eye.z) + GROUND_CLEARANCE) };
}

export function followRig(rig: Rig, input: RigInput, dt: number): Rig {
  const { ride } = input;
  const turn = wrapAngle(travelHeading(ride, rig.heading) - rig.heading);
  const heading = rig.heading + turn * ease(TURN_RATE, dt);
  const goal = chaseCamera(ride.position, heading);
  const gap = Math.hypot(
    goal.position.x - rig.base.x,
    goal.position.y - rig.base.y,
    goal.position.z - rig.base.z,
  );
  if (gap > SNAP_DISTANCE) return rigAt(ride, heading);

  const follow = ease(FOLLOW_RATE, dt);
  const sprung = {
    x: approach(rig.base.x, goal.position.x, follow),
    y: approach(rig.base.y, goal.position.y, ease(HEIGHT_RATE, dt)),
    z: approach(rig.base.z, goal.position.z, follow),
  };
  const base = aboveGround(clearOfPines(sprung, ride.position, input.pines));
  const target = {
    x: approach(rig.target.x, goal.target.x, follow),
    y: approach(rig.target.y, goal.target.y, ease(AIM_HEIGHT_RATE, dt)),
    z: approach(rig.target.z, goal.target.z, follow),
  };

  const landing = input.landed && !input.reduceMotion;
  const shake = landing ? 1 : rig.shake * Math.exp(-SHAKE_DECAY * dt);
  const shakeSeconds = landing ? 0 : rig.shakeSeconds + dt;
  const bob = shake * SHAKE_AMPLITUDE * Math.sin(2 * Math.PI * SHAKE_HZ * (shakeSeconds + dt));
  return {
    base,
    position: { ...base, y: base.y + bob },
    target,
    heading,
    shake,
    shakeSeconds,
  };
}

const FADED = 0.2;
const FADE_BAND = 1;

function distanceToSight(point: PineSpot, eye: Vec3, rider: Vec3): number {
  const dx = rider.x - eye.x;
  const dz = rider.z - eye.z;
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : ((point.x - eye.x) * dx + (point.z - eye.z) * dz) / length;
  const along = Math.min(1, Math.max(0, t));
  return Math.hypot(point.x - (eye.x + dx * along), point.z - (eye.z + dz * along));
}

export function crownFade(pine: PineSpot, eye: Vec3, rider: Vec3): number {
  const inside = PINE_CLEARANCE * pine.scale;
  const t = Math.min(1, Math.max(0, (distanceToSight(pine, eye, rider) - inside) / FADE_BAND));
  return FADED + (1 - FADED) * t * t * (3 - 2 * t);
}
