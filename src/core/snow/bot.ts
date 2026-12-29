import { initialRide, type Ride, type Steer, scoreOf, stepRide } from './ride';
import { STEP_MS } from './tuning';

const BOT_DECIDE_MS = 250;
export const BOT_REACTION_MS = 200;
const BOT_HORIZON_MS = 750;
const MAX_RUN_MS = 10 * 60 * 1000;
const CHOICES: readonly Steer[] = [0, -1, 1];

export interface BotRun {
  metres: number;
  seconds: number;
  crashed: boolean;
}

const HORIZON_STEPS = Math.round(BOT_HORIZON_MS / STEP_MS);

function survivedSteps(ride: Ride, steer: Steer): number {
  let next = ride;
  for (let step = 0; step < HORIZON_STEPS; step++) {
    next = stepRide(next, steer, STEP_MS);
    if (next.crashed) return step;
  }
  return HORIZON_STEPS;
}

export function botSteer(ride: Ride): Steer {
  let best: Steer = 0;
  let bestSteps = -1;
  for (const steer of CHOICES) {
    const steps = survivedSteps(ride, steer);
    if (steps > bestSteps) {
      best = steer;
      bestSteps = steps;
    }
  }
  return best;
}

export function botRun(seed: number, reactionMs = BOT_REACTION_MS): BotRun {
  const decideEvery = Math.round(BOT_DECIDE_MS / STEP_MS);
  const lag = Math.round(reactionMs / STEP_MS);
  const pending: { at: number; steer: Steer }[] = [];
  let ride = initialRide(seed);
  let steer: Steer = 0;
  for (let step = 0; step * STEP_MS < MAX_RUN_MS && !ride.crashed; step++) {
    if (step % decideEvery === 0) pending.push({ at: step + lag, steer: botSteer(ride) });
    while (pending.length > 0 && pending[0].at <= step) steer = pending.shift()?.steer ?? steer;
    ride = stepRide(ride, steer, STEP_MS);
  }
  return { metres: scoreOf(ride), seconds: ride.t, crashed: ride.crashed };
}
