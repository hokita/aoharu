import type { SnowPhase } from './flow';
import type { Ride, Steer } from './ride';
import { RIDER_CLOCK_START, type RiderClock, tickRiderClock } from './riderClock';
import { approachPose, CRASH_TUMBLE_MS, type PoseTarget, riderPose } from './riderPose';

export interface RiderMotion {
  clock: RiderClock;
  pose: PoseTarget | null;
}

export interface MotionFrame {
  phase: SnowPhase;
  ride: Ride;
  steer: Steer;
  dtMs: number;
  still: boolean;
}

export const RIDER_MOTION_START: RiderMotion = { clock: RIDER_CLOCK_START, pose: null };

export function stepRiderMotion(
  motion: RiderMotion,
  frame: MotionFrame,
): { clock: RiderClock; pose: PoseTarget } {
  const { phase, ride, dtMs, still } = frame;
  const clock = tickRiderClock(motion.clock, frame, dtMs);
  const elapsed = clock.crashMs ?? 0;
  const crashMs = still ? Math.max(elapsed, CRASH_TUMBLE_MS) : elapsed;
  const target = riderPose({ phase, ride, steerIdleMs: clock.steerIdleMs, crashMs });
  const pose = motion.pose === null || still ? target : approachPose(motion.pose, target, dtMs);
  return { clock, pose };
}
