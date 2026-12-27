import type { LifeState, RevealStep, TurnLog } from '../state';

export const LEGACY_STEP: RevealStep = 2;

export function revealStep(log: TurnLog): RevealStep {
  return log.step;
}

export function advance(state: LifeState): LifeState {
  const last = state.last;
  if (last === null) return state;

  const step = revealStep(last);
  if (step >= 2) return state;

  return { ...state, last: { ...last, step: step === 0 ? 1 : 2 } };
}
