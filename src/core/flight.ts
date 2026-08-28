import { FLAP_VY, GRAVITY, MAX_FALL_VY, TILT_DOWN, TILT_UP } from './tuning';

export interface FlightState {
  y: number;
  vy: number;
}

export function createFlight(y: number): FlightState {
  return { y, vy: 0 };
}

export function step(state: FlightState, dtMs: number): FlightState {
  const dt = dtMs / 1000;
  const vy = Math.min(state.vy + GRAVITY * dt, MAX_FALL_VY);
  return { y: state.y + vy * dt, vy };
}

/** A set, not an add — repeated taps must not stack into a launch. */
export function flap(state: FlightState): FlightState {
  return { y: state.y, vy: FLAP_VY };
}

/** Visual rotation: nose-up right after a flap, tipping toward nose-down as fall speed grows. */
export function tiltOf(state: FlightState): number {
  const t = (state.vy - FLAP_VY) / (MAX_FALL_VY - FLAP_VY);
  const clamped = Math.min(Math.max(t, 0), 1);
  return TILT_UP + clamped * (TILT_DOWN - TILT_UP);
}
