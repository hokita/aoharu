import { aimedAtHips, airPull, pulledBack, pullShown } from './airCamera.ts';
import { wrapAngle } from './angle.ts';
import { groundHeight } from './course.ts';
import { clearOfCrowns, isClear, type PineSpot } from './crowns.ts';
import type { Ride, Vec3 } from './ride.ts';
import { chaseCamera, dollyScale, lookTarget, speedFovBoost } from './view.ts';

const FOLLOW_RATE = 12;
const HEIGHT_RATE = 4;
const DODGE_RATE = 20;
const TURN_RATE = 5;
const TRAVEL_MIN_SPEED = 2;
const SNAP_DISTANCE = 15;
const GROUND_CLEARANCE = 0.8;
const SHORTEST_SCALE = 0.15;
const SHAKE_AMPLITUDE = 0.12;
const SHAKE_HZ = 14;
const SHAKE_DECAY = 8;
const FOV_RATE = 6;
const TURN_LEAD = 1 / TURN_RATE;
const YAW_RATE_EASE = 10;
const MAX_YAW_RATE = 2;

export type Rig = {
  rider: Vec3;
  free: Vec3;
  view: Vec3;
  position: Vec3;
  target: Vec3;
  heading: number;
  travel: number;
  yawRate: number;
  boost: number;
  fov: number;
  shake: number;
  shakeSeconds: number;
  airPull: number;
};

export type RigInput = {
  ride: Ride;
  landed: boolean;
  longAir: boolean;
  reduceMotion: boolean;
  pines: PineSpot[];
  fov: number;
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const approach = (from: number, to: number, t: number) => from + (to - from) * t;
const approachVec = (from: Vec3, to: Vec3, t: number) => ({
  x: approach(from.x, to.x, t),
  y: approach(from.y, to.y, t),
  z: approach(from.z, to.z, t),
});
const across = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

function travelHeading(ride: Ride, fallback: number): number {
  const { x, z } = ride.velocity;
  return Math.hypot(x, z) > TRAVEL_MIN_SPEED ? Math.atan2(x, z) : fallback;
}

function boomScale(eye: Vec3, free: Vec3, rider: Vec3): number {
  return Math.min(1, Math.max(SHORTEST_SCALE, across(eye, rider) / (across(free, rider) || 1)));
}

function dodged(free: Vec3, rider: Vec3, pines: PineSpot[]): Vec3 {
  const clear = clearOfCrowns(free, rider, pines);
  const y = rider.y + (free.y - rider.y) * boomScale(clear, free, rider);
  return { ...clear, y: Math.max(y, groundHeight(clear.x, clear.z) + GROUND_CLEARANCE) };
}

const speedOf = (ride: Ride) => Math.hypot(ride.velocity.x, ride.velocity.z);

function rigAt(ride: Ride, heading: number, pines: PineSpot[], baseFov: number): Rig {
  const boost = speedFovBoost(speedOf(ride));
  const fov = baseFov + boost;
  const dolly = dollyScale(baseFov, fov);
  const free = chaseCamera(ride.position, heading, dolly).position;
  const eye = dodged(free, ride.position, pines);
  return {
    rider: ride.position,
    free,
    view: eye,
    position: eye,
    target: lookTarget(eye, ride.position, boomScale(eye, free, ride.position) * dolly),
    heading,
    travel: heading,
    yawRate: 0,
    boost,
    fov,
    shake: 0,
    shakeSeconds: 0,
    airPull: 0,
  };
}

export function startRig(ride: Ride, pines: PineSpot[], baseFov: number): Rig {
  return rigAt(ride, travelHeading(ride, ride.heading), pines, baseFov);
}

function leadHeading(rig: Rig, ride: Ride, dt: number) {
  const travel = travelHeading(ride, rig.travel);
  const measured = dt > 0 ? wrapAngle(travel - rig.travel) / dt : 0;
  const clamped = Math.max(-MAX_YAW_RATE, Math.min(MAX_YAW_RATE, measured));
  const yawRate = approach(rig.yawRate, clamped, ease(YAW_RATE_EASE, dt));
  const goal = travel + yawRate * TURN_LEAD;
  const heading = rig.heading + wrapAngle(goal - rig.heading) * ease(TURN_RATE, dt);
  return { travel, yawRate, heading };
}

export function followRig(rig: Rig, input: RigInput, dt: number): Rig {
  const { ride, pines } = input;
  const { travel, yawRate, heading } = leadHeading(rig, ride, dt);
  const boost = approach(rig.boost, speedFovBoost(speedOf(ride)), ease(FOV_RATE, dt));
  const fov = input.fov + boost;
  const dolly = dollyScale(input.fov, fov);
  const moved = { x: ride.position.x - rig.rider.x, y: 0, z: ride.position.z - rig.rider.z };
  if (Math.hypot(moved.x, ride.position.y - rig.rider.y, moved.z) > SNAP_DISTANCE) {
    return rigAt(ride, heading, pines, input.fov);
  }
  const carried = (v: Vec3) => ({ x: v.x + moved.x, y: v.y, z: v.z + moved.z });
  const goal = chaseCamera(ride.position, heading, dolly).position;

  const follow = ease(FOLLOW_RATE, dt);
  const was = carried(rig.free);
  const free = {
    x: approach(was.x, goal.x, follow),
    y: approach(was.y, goal.y, ease(HEIGHT_RATE, dt)),
    z: approach(was.z, goal.z, follow),
  };
  const airPulled = airPull(rig.airPull, input.longAir && !input.reduceMotion, dt);
  const shown = pullShown(airPulled);
  const boom = pulledBack(free, heading, shown);
  const eye = dodged(boom, ride.position, pines);
  const eased = approachVec(carried(rig.view), eye, ease(DODGE_RATE, dt));
  const view = isClear(eased, ride.position, pines) ? eased : eye;
  const chase = lookTarget(view, ride.position, boomScale(view, boom, ride.position) * dolly);
  const target = aimedAtHips(chase, ride.position, shown);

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
    travel,
    yawRate,
    boost,
    fov,
    shake,
    shakeSeconds,
    airPull: airPulled,
  };
}
