import type { Intent } from './input.ts';
import type { RunEvent } from './run.ts';

export type Vec3 = { x: number; y: number; z: number };

export type Ride = { position: Vec3; heading: number; speed: number; climb: number; air: boolean };

export type Ground = (x: number, z: number) => number;

export const GRAVITY = 9.81;
export const PUSH_OFF_SPEED = 4;
export const TOP_SPEED = 60 / 3.6;
const TURN_RATE = 1.6;
const SLOPE_ANGLE = (12 * Math.PI) / 180;
const SNOW_FRICTION = 0.04;
const CARVE_DRAG = 0.08;
const OLLIE_SPEED = 3.2;
const CHARGE_SPEED = 1.5;
const BRAKE_DECEL = 6;
const DOWNHILL_PULL = GRAVITY * Math.sin(SLOPE_ANGLE);
const FRICTION_PULL = SNOW_FRICTION * GRAVITY * Math.cos(SLOPE_ANGLE);
const AIR_DRAG = (DOWNHILL_PULL - FRICTION_PULL) / TOP_SPEED ** 2;
const MAX_RAMP_GRADE = 0.5;

function nextSpeed(speed: number, heading: number, intent: Intent, dt: number): number {
  const accel =
    DOWNHILL_PULL * Math.cos(heading) -
    FRICTION_PULL -
    AIR_DRAG * speed * speed -
    CARVE_DRAG * Math.abs(intent.edge) * speed -
    (intent.skid ? BRAKE_DECEL : 0);
  return Math.min(TOP_SPEED, Math.max(0, speed + accel * dt));
}

export function startRide(): Ride {
  return {
    position: { x: 0, y: 0, z: 0 },
    heading: 0,
    speed: PUSH_OFF_SPEED,
    climb: 0,
    air: false,
  };
}

type Step = { ride: Ride; event: RunEvent | null };

function glide(ride: Ride, intent: Intent, dt: number, ground: Ground): Step {
  const heading = ride.heading - intent.edge * TURN_RATE * dt;
  const speed = nextSpeed(ride.speed, heading, intent, dt);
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
