import type { LifeState, Player } from '../state';
import { revealStep } from './advance';
import { mustChoose } from './choose';
import { mustExam } from './exam';

export function freeToAct(state: LifeState): Player | null {
  if (state.finished || mustChoose(state) || mustExam(state)) return null;
  if (state.last !== null && revealStep(state.last) < 2) return null;

  return state.players[state.turn] ?? null;
}
