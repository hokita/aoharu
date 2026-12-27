import { examPasses, examRequiredRoll, UNIVERSITY_STAGE } from '../exam';
import type { LifeState } from '../state';
import { nextSeq, nextTurn, ROULETTE_MAX, standingLog } from './shared';

export function mustExam(state: LifeState): boolean {
  if (state.finished) return false;
  if (state.stage !== UNIVERSITY_STAGE) return false;

  const player = state.players[state.turn];
  return player != null && player.graduated == null;
}

export function takeExam(state: LifeState, roll: number): LifeState {
  if (!mustExam(state)) return state;
  if (!Number.isInteger(roll) || roll < 1 || roll > ROULETTE_MAX) return state;

  const index = state.turn;
  const player = state.players[index];
  const required = examRequiredRoll(player.stats.smart);
  const passed = examPasses(player.stats.smart, roll);

  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index ? { ...p, graduated: passed, job: null } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: { ...standingLog(index, player, seq), exam: { roll, required, passed } },
  };
}
