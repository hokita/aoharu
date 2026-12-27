import type { LifeState, RevealStep, TurnLog } from '../state';

export const LEGACY_STEP: RevealStep = 2;

export function revealStep(log: TurnLog): RevealStep {
  return log.step;
}

export function advance(state: LifeState): LifeState {
  const last = state.last;
  if (last === null) return state;

  if (revealStep(last) >= 2) return state;

  return { ...state, last: { ...last, step: 2 } };
}
