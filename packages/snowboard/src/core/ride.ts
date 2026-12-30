import type { Intent } from './input.ts';
import type { RunEvent } from './run.ts';

export type Vec3 = { x: number; y: number; z: number };

export type Ride = { position: Vec3; heading: number; speed: number; climb: number; air: boolean };

export type Ground = (x: number, z: number) => number;

export const CRUISE_SPEED = 8;
const TURN_RATE = 1.6;
export const GRAVITY = 9.81;
const OLLIE_SPEED = 3.2;
const CHARGE_SPEED = 1.5;
const BRAKE_DECEL = 6;
const PICKUP_ACCEL = 2;
const MAX_RAMP_GRADE = 0.5;

function nextSpeed(speed: number, braking: boolean, dt: number): number {
  return braking
    ? Math.max(0, speed - BRAKE_DECEL * dt)
    : Math.min(CRUISE_SPEED, speed + PICKUP_ACCEL * dt);
}

export function startRide(): Ride {
  return {
    position: { x: 0, y: 0, z: 0 },
    heading: 0,
    speed: CRUISE_SPEED,
    climb: 0,
    air: false,
  };
}

type Step = { ride: Ride; event: RunEvent | null };

function glide(ride: Ride, intent: Intent, dt: number, ground: Ground): Step {
  const heading = ride.heading - intent.edge * TURN_RATE * dt;
  const speed = nextSpeed(ride.speed, intent.skid, dt);
  const x = ride.position.x + Math.sin(heading) * speed * dt;
  const z = ride.position.z + Math.cos(heading) * speed * dt;
  const surface = ground(x, z);
  const rise = (surface - ride.position.y) / dt;
  const surfaceClimb = rise > speed * MAX_RAMP_GRADE ? 0 : rise;
  const falling = ride.climb - GRAVITY * dt;
  if (intent.jump !== null || surfaceClimb < falling) {
    const climb =
      intent.jump !== null ? ride.climb + OLLIE_SPEED + CHARGE_SPEED * intent.jump : falling;
    const y = ride.position.y + climb * dt;
    return { ride: { position: { x, y, z }, heading, speed, climb, air: true }, event: 'takeoff' };
  }
  return {
    ride: { position: { x, y: surface, z }, heading, speed, climb: surfaceClimb, air: false },
    event: null,
  };
}

function fly(ride: Ride, dt: number, ground: Ground): Step {
  const x = ride.position.x + Math.sin(ride.heading) * ride.speed * dt;
  const z = ride.position.z + Math.cos(ride.heading) * ride.speed * dt;
  const climb = ride.climb - GRAVITY * dt;
  const y = ride.position.y + climb * dt;
  const surface = ground(x, z);
  if (y > surface) return { ride: { ...ride, position: { x, y, z }, climb }, event: null };
  return {
    ride: { ...ride, position: { x, y: surface, z }, climb: 0, air: false },
    event: 'clean-landing',
  };
}

export function rideStep(
  ride: Ride,
  intent: Intent,
  moving: boolean,
  dt: number,
  ground: Ground,
): Step {
  if (!moving) return { ride, event: null };
  return ride.air ? fly(ride, dt, ground) : glide(ride, intent, dt, ground);
}
