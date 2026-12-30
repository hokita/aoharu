import { groundHeight } from './course.ts';
import { clearOfCrowns, isClear, type PineSpot } from './crowns.ts';
import type { Ride, Vec3 } from './ride.ts';
import { chaseCamera, LOOK_AHEAD, LOOK_HEIGHT } from './view.ts';

const FOLLOW_RATE = 12;
const HEIGHT_RATE = 4;
const AIM_HEIGHT_RATE = 6;
const DODGE_RATE = 20;
const TURN_RATE = 5;
const TRAVEL_MIN_SPEED = 2;
const SNAP_DISTANCE = 15;
const GROUND_CLEARANCE = 0.8;
const SHORTEST_SCALE = 0.15;
const SHAKE_AMPLITUDE = 0.12;
const SHAKE_HZ = 14;
const SHAKE_DECAY = 8;

export type Rig = {
  rider: Vec3;
  free: Vec3;
  view: Vec3;
  position: Vec3;
  target: Vec3;
  heading: number;
  shake: number;
  shakeSeconds: number;
};

export type RigInput = {
  ride: Ride;
  landed: boolean;
  reduceMotion: boolean;
  pines: PineSpot[];
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const approach = (from: number, to: number, t: number) => from + (to - from) * t;
const approachVec = (from: Vec3, to: Vec3, t: number) => ({
  x: approach(from.x, to.x, t),
  y: approach(from.y, to.y, t),
  z: approach(from.z, to.z, t),
});
const across = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function travelHeading(ride: Ride, fallback: number): number {
  const { x, z } = ride.velocity;
  return Math.hypot(x, z) > TRAVEL_MIN_SPEED ? Math.atan2(x, z) : fallback;
}

function aimThrough(eye: Vec3, rider: Vec3, scale: number): Vec3 {
  const length = across(rider, eye) || 1;
  return {
    x: rider.x + ((rider.x - eye.x) / length) * LOOK_AHEAD * scale,
    y: rider.y + LOOK_HEIGHT * scale,
    z: rider.z + ((rider.z - eye.z) / length) * LOOK_AHEAD * scale,
  };
}

function dodged(free: Vec3, rider: Vec3, pines: PineSpot[]): { eye: Vec3; scale: number } {
  const clear = clearOfCrowns(free, rider, pines);
  const scale = Math.min(
    1,
    Math.max(SHORTEST_SCALE, across(clear, rider) / (across(free, rider) || 1)),
  );
  const y = rider.y + (free.y - rider.y) * scale;
  return {
    eye: { ...clear, y: Math.max(y, groundHeight(clear.x, clear.z) + GROUND_CLEARANCE) },
    scale,
  };
}

function rigAt(ride: Ride, heading: number, pines: PineSpot[]): Rig {
  const free = chaseCamera(ride.position, heading).position;
  const { eye, scale } = dodged(free, ride.position, pines);
  return {
    rider: ride.position,
    free,
    view: eye,
    position: eye,
    target: aimThrough(eye, ride.position, scale),
    heading,
    shake: 0,
    shakeSeconds: 0,
  };
}

export function startRig(ride: Ride, pines: PineSpot[]): Rig {
  return rigAt(ride, travelHeading(ride, ride.heading), pines);
}

export function followRig(rig: Rig, input: RigInput, dt: number): Rig {
  const { ride, pines } = input;
  const turn = wrapAngle(travelHeading(ride, rig.heading) - rig.heading);
  const heading = rig.heading + turn * ease(TURN_RATE, dt);
  const moved = { x: ride.position.x - rig.rider.x, y: 0, z: ride.position.z - rig.rider.z };
  if (Math.hypot(moved.x, ride.position.y - rig.rider.y, moved.z) > SNAP_DISTANCE) {
    return rigAt(ride, heading, pines);
  }
  const carried = (v: Vec3) => ({ x: v.x + moved.x, y: v.y, z: v.z + moved.z });
  const goal = chaseCamera(ride.position, heading).position;

  const follow = ease(FOLLOW_RATE, dt);
  const was = carried(rig.free);
  const free = {
    x: approach(was.x, goal.x, follow),
    y: approach(was.y, goal.y, ease(HEIGHT_RATE, dt)),
    z: approach(was.z, goal.z, follow),
  };
  const { eye, scale } = dodged(free, ride.position, pines);
  const eased = approachVec(carried(rig.view), eye, ease(DODGE_RATE, dt));
  const view = isClear(eased, ride.position, pines) ? eased : eye;
  const aim = aimThrough(view, ride.position, scale);
  const aimed = carried(rig.target);
  const target = {
    x: approach(aimed.x, aim.x, follow),
    y: approach(aimed.y, aim.y, ease(AIM_HEIGHT_RATE, dt)),
    z: approach(aimed.z, aim.z, follow),
  };

  const landing = input.landed && !input.reduceMotion;
  const shake = landing ? 1 : rig.shake * Math.exp(-SHAKE_DECAY * dt);
  const shakeSeconds = landing ? 0 : rig.shakeSeconds + dt;
  const bob = shake * SHAKE_AMPLITUDE * Math.sin(2 * Math.PI * SHAKE_HZ * (shakeSeconds + dt));
  return {
    rider: ride.position,
    free,
    view,
    position: { ...view, y: view.y + bob },
    target,
    heading,
    shake,
    shakeSeconds,
  };
}
