export const STEP_SECONDS = 1 / 60;
export const MAX_STEPS = 5;
const ROUNDING_SLACK = 1e-6;

export type Tick = { steps: number; carry: number; alpha: number };

export function advance(carry: number, delta: number): Tick {
  const total = carry + delta;
  const due = Math.floor(total / STEP_SECONDS + ROUNDING_SLACK);
  const steps = Math.min(due, MAX_STEPS);
  const left = due > MAX_STEPS ? total % STEP_SECONDS : Math.max(0, total - steps * STEP_SECONDS);
  return { steps, carry: left, alpha: left / STEP_SECONDS };
}
