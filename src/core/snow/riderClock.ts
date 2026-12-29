import type { SnowPhase } from './flow';
import type { Ride, Steer } from './ride';

export interface RiderClock {
  steerIdleMs: number;
  crashMs: number | null;
}

export const RIDER_CLOCK_START: RiderClock = { steerIdleMs: 0, crashMs: null };

function idleTime(clock: RiderClock, phase: SnowPhase, steer: Steer, dtMs: number): number {
  if (phase === 'paused') return clock.steerIdleMs;
  if (phase !== 'riding' || steer !== 0) return 0;
  return clock.steerIdleMs + dtMs;
}

export function tickRiderClock(
  clock: RiderClock,
  input: { phase: SnowPhase; ride: Ride; steer: Steer },
  dtMs: number,
): RiderClock {
  const crashMs = !input.ride.crashed ? null : clock.crashMs === null ? 0 : clock.crashMs + dtMs;
  return { steerIdleMs: idleTime(clock, input.phase, input.steer, dtMs), crashMs };
}
