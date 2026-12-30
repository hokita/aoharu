import type { Intent } from './input.ts';
import type { RunEvent } from './run.ts';

export type Vec3 = { x: number; y: number; z: number };

export type Ride = { position: Vec3; heading: number; speed: number; climb: number };

export const CRUISE_SPEED = 8;
const TURN_RATE = 1.6;
export const GRAVITY = 9.81;
const OLLIE_SPEED = 3.2;
const CHARGE_SPEED = 1.5;
const BRAKE_DECEL = 6;
const PICKUP_ACCEL = 2;

function nextSpeed(speed: number, braking: boolean, dt: number): number {
  return braking
    ? Math.max(0, speed - BRAKE_DECEL * dt)
    : Math.min(CRUISE_SPEED, speed + PICKUP_ACCEL * dt);
}

export function startRide(): Ride {
  return { position: { x: 0, y: 0, z: 0 }, heading: 0, speed: CRUISE_SPEED, climb: 0 };
}

export function rideStep(
  ride: Ride,
  intent: Intent,
  moving: boolean,
  dt: number,
): { ride: Ride; event: RunEvent | null } {
  if (!moving) return { ride, event: null };
  const grounded = ride.position.y === 0 && ride.climb === 0;
  const takeoff = grounded && intent.jump !== null;
  const climb = takeoff
    ? OLLIE_SPEED + CHARGE_SPEED * (intent.jump ?? 0)
    : grounded
      ? 0
      : ride.climb - GRAVITY * dt;
  const heading = grounded ? ride.heading - intent.edge * TURN_RATE * dt : ride.heading;
  const speed = grounded ? nextSpeed(ride.speed, intent.skid, dt) : ride.speed;
  const rise = ride.position.y + climb * dt;
  const landing = !grounded && rise <= 0;
  const position = {
    x: ride.position.x + Math.sin(heading) * speed * dt,
    y: landing ? 0 : Math.max(0, rise),
    z: ride.position.z + Math.cos(heading) * speed * dt,
  };
  return {
    ride: { position, heading, speed, climb: landing ? 0 : climb },
    event: takeoff ? 'takeoff' : landing ? 'clean-landing' : null,
  };
}
