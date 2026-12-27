import type { LifeState } from '../state';
import { revealStep } from './advance';
import { nextSeq, nextTurn } from './shared';

export function skipTurn(state: LifeState): LifeState {
  if (state.finished) return state;
  if (state.last !== null && revealStep(state.last) < 2) return state;
  return { ...state, turn: nextTurn(state.players, state.turn), seq: nextSeq(state) };
}
