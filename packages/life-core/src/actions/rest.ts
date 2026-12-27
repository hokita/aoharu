import { REST_STRESS_MIN, restRelief } from '../board';
import type { LifeState } from '../state';
import { applyEffects } from '../stats';
import { freeToAct } from './gate';
import { nextSeq, nextTurn, standingLog } from './shared';

export function canRest(state: LifeState): boolean {
  const player = freeToAct(state);
  return player !== null && player.stats.stress >= REST_STRESS_MIN;
}

export function restTurn(state: LifeState): LifeState {
  if (!canRest(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const shed = Math.min(restRelief(state.stage), player.stats.stress);

  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index ? { ...p, stats: applyEffects(p.stats, { stress: -shed }) } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: { ...standingLog(index, player, seq), rest: { stress: shed } },
  };
}
