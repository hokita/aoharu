import { initialRide, type Ride, type Steer, scoreOf, stepRide } from './ride';
import { STEP_MS } from './tuning';

export const BOT_DECIDE_MS = 250;
export const BOT_HORIZON_MS = 750;
const MAX_RUN_MS = 10 * 60 * 1000;
const CHOICES: readonly Steer[] = [0, -1, 1];

export interface BotRun {
  metres: number;
  seconds: number;
  crashed: boolean;
}

function survivedMs(ride: Ride, steer: Steer): number {
  let next = ride;
  for (let ms = 0; ms < BOT_HORIZON_MS; ms += STEP_MS) {
    next = stepRide(next, steer, STEP_MS);
    if (next.crashed) return ms;
  }
  return BOT_HORIZON_MS;
}

export function botSteer(ride: Ride): Steer {
  let best: Steer = 0;
  let bestMs = -1;
  for (const steer of CHOICES) {
    const ms = survivedMs(ride, steer);
    if (ms > bestMs) {
      best = steer;
      bestMs = ms;
    }
  }
  return best;
}

export function botRun(seed: number): BotRun {
  let ride = initialRide(seed);
  let steer: Steer = 0;
  let decideAt = 0;
  for (let ms = 0; ms < MAX_RUN_MS && !ride.crashed; ms += STEP_MS) {
    if (ms >= decideAt) {
      steer = botSteer(ride);
      decideAt += BOT_DECIDE_MS;
    }
    ride = stepRide(ride, steer, STEP_MS);
  }
  return { metres: scoreOf(ride), seconds: ride.t, crashed: ride.crashed };
}
