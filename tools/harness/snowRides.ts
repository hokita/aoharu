import { chunkIndexAt } from '../../src/core/snow/course';
import { type Ramp, rampAt } from '../../src/core/snow/ramps';
import { initialRide, type Ride, type Steer, stepRide } from '../../src/core/snow/ride';
import { STEP_MS } from '../../src/core/snow/tuning';

const GIVE_UP_MS = 60_000;
const ON_LINE = 0.15;

export const RAMP_SHOT_MS = -1200;
export const AIR_SHOT_MS = 450;

function nextKicker(ride: Ride): Ramp | null {
  const index = chunkIndexAt(ride.z);
  for (let offset = 0; offset < 8; offset++) {
    const ramp = rampAt(ride.seed, index + offset);
    if (ramp !== null && ramp.z > ride.z) return ramp;
  }
  return null;
}

function towardKicker(ride: Ride): Steer {
  const ramp = nextKicker(ride);
  if (ramp === null || Math.abs(ramp.x - ride.x) < ON_LINE) return 0;
  return ramp.x > ride.x ? 1 : -1;
}

export function kickerRide(seed: number, sinceTakeoffMs: number): Ride {
  const path: Ride[] = [initialRide(seed)];
  let takeoff = -1;
  const wanted = () => takeoff + Math.round(sinceTakeoffMs / STEP_MS);
  while (takeoff < 0 || path.length <= wanted()) {
    const last = path[path.length - 1];
    if (last.crashed || last.t * 1000 > GIVE_UP_MS) {
      throw new Error(`seed ${seed} does not reach ${sinceTakeoffMs} ms from its first takeoff`);
    }
    const next = stepRide(last, towardKicker(last), STEP_MS);
    if (takeoff < 0 && next.air !== null) takeoff = path.length;
    path.push(next);
  }
  return path[wanted()];
}
