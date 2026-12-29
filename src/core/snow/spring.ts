export interface Spring {
  value: number;
  velocity: number;
}

export const MAX_WIND = 0.8;
const STIFFNESS = 60;
const DAMPING = 11;
const MAX_STEP_S = 1 / 30;

const clampTo = (cap: number, value: number) => Math.max(-cap, Math.min(cap, value));

export function stepSpring(state: Spring, target: number, dtMs: number, cap = MAX_WIND): Spring {
  const capped = (value: number) => clampTo(cap, value);
  const dt = Math.min(Math.max(dtMs, 0) / 1000, MAX_STEP_S);
  const accel = STIFFNESS * (capped(target) - state.value) - DAMPING * state.velocity;
  const velocity = state.velocity + accel * dt;
  const free = state.value + velocity * dt;
  const value = capped(free);
  return { value, velocity: value === free ? velocity : 0 };
}

export function settleWind(target: number, cap = MAX_WIND): Spring {
  return { value: clampTo(cap, target), velocity: 0 };
}
