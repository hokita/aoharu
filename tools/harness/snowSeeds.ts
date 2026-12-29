import { initialRide, stepRide } from '../../src/core/snow/ride';
import { STEP_MS } from '../../src/core/snow/tuning';

const GIVE_UP_MS = 60_000;

export const SNOW_SEEDS = { survivesStraight: 42, crashesEarly: 5, jumps: 7 } as const;

export function straightCrashMs(seed: number): number {
  let ride = initialRide(seed);
  for (let ms = 0; ms < GIVE_UP_MS; ms += STEP_MS) {
    ride = stepRide(ride, 0, STEP_MS);
    if (ride.crashed) return ride.t * 1000;
  }
  return GIVE_UP_MS;
}
