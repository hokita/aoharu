import { UNIVERSITY_STAGE } from '../exam';
import { JOB_STAGE } from '../jobs';
import type { LifeState, Player, TurnLog } from '../state';

export const ROULETTE_MAX = 6;
export const SEQ_CEILING = Number.MAX_SAFE_INTEGER;

export function nextSeq(state: LifeState): number {
  const seq = state.seq + 1;
  return seq >= SEQ_CEILING ? 0 : seq;
}

export function nextTurn(players: Player[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const candidate = (from + i) % players.length;
    if (!players[candidate].goal) return candidate;
  }
  return from;
}

export function employed(state: LifeState, player: Player): boolean {
  if (state.stage === JOB_STAGE) return true;
  return state.stage === UNIVERSITY_STAGE && player.graduated === false;
}

export function standingLog(index: number, player: Player, seq: number): TurnLog {
  return {
    player: index,
    roll: 0,
    from: player.position,
    to: player.position,
    event: null,
    advancedFrom: null,
    step: 2,
    seq,
  };
}
