import type { Intent } from './input.ts';
import { impactQuality, worstOf } from './landing.ts';
import type { RunEvent } from './run.ts';
import { SLOPE_RADIANS } from './slope.ts';

export type Vec3 = { x: number; y: number; z: number };

export type Ride = { position: Vec3; velocity: Vec3; heading: number; air: boolean };

export type Motion = { velocity: Vec3; grounded: boolean };

export type Contact = { grounded: boolean; hit: boolean; sketchy: boolean };

export type Before = { wasGrounded: boolean; impact: number; jumped: boolean };

const GRAVITY = 9.81;
export const SLOPE_GRAVITY: Vec3 = {
  x: 0,
  y: -GRAVITY * Math.cos(SLOPE_RADIANS),
  z: GRAVITY * Math.sin(SLOPE_RADIANS),
};
export const PUSH_OFF_SPEED = 4;
export const TOP_SPEED = 60 / 3.6;
export const TURN_RATE = 1.1;
const TURN_FADE_SPEED = 30;
const SNOW_FRICTION = 0.04;
const CARVE_DRAG = 0.08;
const BRAKE_DECEL = 6;
const FRICTION_PULL = -SNOW_FRICTION * SLOPE_GRAVITY.y;
const AIR_DRAG = (SLOPE_GRAVITY.z - FRICTION_PULL) / TOP_SPEED ** 2;
export const OLLIE_HEIGHT = { tap: 0.25, full: 0.7 };

export function popSpeed(charge: number): number {
  const height = OLLIE_HEIGHT.tap + (OLLIE_HEIGHT.full - OLLIE_HEIGHT.tap) * charge;
  return Math.sqrt(2 * -SLOPE_GRAVITY.y * height);
}

function turnRate(speed: number): number {
  return TURN_RATE / (1 + speed / TURN_FADE_SPEED);
}

export function groundSpeed(velocity: Vec3): number {
  return Math.hypot(velocity.x, velocity.z);
}

export function startRide(): Ride {
  return {
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: PUSH_OFF_SPEED },
    heading: 0,
    air: false,
  };
}

export function steer(
  heading: number,
  intent: Intent,
  motion: Motion,
  dt: number,
): { heading: number; velocity: Vec3 } {
  if (!motion.grounded) return { heading, velocity: motion.velocity };
  const turned = heading - intent.edge * turnRate(groundSpeed(motion.velocity)) * dt;
  const ahead = { x: Math.sin(turned), z: Math.cos(turned) };
  const along = Math.max(0, motion.velocity.x * ahead.x + motion.velocity.z * ahead.z);
  const resist =
    FRICTION_PULL +
    AIR_DRAG * along * along +
    CARVE_DRAG * Math.abs(intent.edge) * along +
    (intent.skid ? BRAKE_DECEL : 0);
  const speed = Math.min(TOP_SPEED, Math.max(0, along - resist * dt));
  const pop = intent.jump === null ? 0 : popSpeed(intent.jump);
  const climb = intent.jump === null ? motion.velocity.y : Math.max(0, motion.velocity.y) + pop;
  return { heading: turned, velocity: { x: ahead.x * speed, y: climb, z: ahead.z * speed } };
}

export function contactEvent(before: Before, contact: Contact): RunEvent | null {
  if (contact.hit) return 'crash';
  if (before.jumped) return 'takeoff';
  if (before.wasGrounded && !contact.grounded) return 'takeoff';
  if (!before.wasGrounded && contact.grounded) {
    const quality = worstOf([impactQuality(-before.impact), contact.sketchy ? 'sketchy' : 'clean']);
    if (quality === 'fall') return 'crash';
    return quality === 'sketchy' ? 'sketchy-landing' : 'clean-landing';
  }
  return null;
}
