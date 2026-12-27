import { canChoose, jobById } from '../jobs';
import type { LifeState } from '../state';
import { employed, nextSeq, nextTurn, standingLog } from './shared';

export function mustChoose(state: LifeState): boolean {
  if (state.finished) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return employed(state, player) && player.job == null;
}

export function chooseJob(state: LifeState, id: string): LifeState {
  if (!mustChoose(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const job = jobById(id);
  if (job === null || !canChoose(job, player.stats, player.graduated ?? null)) return state;

  const seq = nextSeq(state);
  const players = state.players.map((p, i) => (i === index ? { ...p, job: job.id } : p));
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: { ...standingLog(index, player, seq), job: job.id },
  };
}
