import { buyPrice, drawCard, HAND_CAP, handOf } from '../cards';
import type { LifeState } from '../state';
import { freeToAct } from './gate';
import { nextSeq, standingLog } from './shared';

export function canBuy(state: LifeState): boolean {
  const player = freeToAct(state);
  if (player === null) return false;
  return handOf(player).length < HAND_CAP && player.stats.money >= buyPrice(state.stage);
}

export function buyCard(state: LifeState, draw: number): LifeState {
  if (!canBuy(state)) return state;
  if (typeof draw !== 'number' || !(draw >= 0 && draw <= 1)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = drawCard(draw, state.players.length);
  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index
      ? {
          ...p,
          cards: [...handOf(p), card.id],
          stats: { ...p.stats, money: p.stats.money - buyPrice(state.stage) },
        }
      : p,
  );
  return { ...state, players, seq, last: { ...standingLog(index, player, seq), bought: card.id } };
}
