import {
  billAmount,
  type Card,
  cardById,
  forcedRollOf,
  handOf,
  MAX_ROLL_DELTA,
  rollDeltaOf,
  shieldOf,
  stressAmount,
} from '../cards';
import type { LifeState, Player } from '../state';
import { applyEffects } from '../stats';
import { freeToAct } from './gate';
import { nextSeq, ROULETTE_MAX, standingLog } from './shared';

interface PlayCard {
  card: string;
  target?: number;
  face?: number;
}

interface CardEffect {
  self: Partial<Player>;
  hit: Partial<Player> | null;
  target?: number;
}

export function cardPlayable(state: LifeState, player: Player, card: Card): boolean {
  if (card.kind === 'attack') return state.players.length >= 2;
  if (card.id === 'charm') return !shieldOf(player);
  if (card.id === 'boots') return rollDeltaOf(player) < MAX_ROLL_DELTA;
  return true;
}

export function canPlay(state: LifeState): boolean {
  const player = freeToAct(state);
  if (player === null) return false;
  return handOf(player).some((id) => {
    const card = cardById(id);
    return card !== null && cardPlayable(state, player, card);
  });
}

function isSeat(state: LifeState, target: number | undefined, index: number): target is number {
  return (
    typeof target === 'number' &&
    Number.isInteger(target) &&
    target >= 0 &&
    target < state.players.length &&
    target !== index
  );
}

function attackEffect(state: LifeState, card: Card, action: PlayCard): CardEffect | null {
  const { target } = action;
  if (!isSeat(state, target, state.turn)) return null;

  const victim = state.players[target];
  if (card.id === 'mischief') return { self: {}, hit: { forcedRoll: 1 }, target };
  if (card.id === 'bill') {
    const amount = billAmount(state.stage);
    const player = state.players[state.turn];
    return {
      self: { stats: applyEffects(player.stats, { money: amount }) },
      hit: { stats: applyEffects(victim.stats, { money: -amount }) },
      target,
    };
  }
  return {
    self: {},
    hit: { stats: applyEffects(victim.stats, { stress: stressAmount(state.stage) }) },
    target,
  };
}

function selfEffect(player: Player, card: Card, face: number | undefined): Partial<Player> | null {
  if (card.id === 'boots') return { rollDelta: Math.min(MAX_ROLL_DELTA, rollDeltaOf(player) + 3) };
  if (card.id === 'charm') return { shield: true };
  if (card.id !== 'aim') return null;
  if (typeof face !== 'number' || !Number.isInteger(face) || face < 1 || face > ROULETTE_MAX) {
    return null;
  }
  return face === forcedRollOf(player) ? null : { forcedRoll: face };
}

function effectOf(state: LifeState, card: Card, action: PlayCard): CardEffect | null {
  if (card.kind === 'attack') return attackEffect(state, card, action);
  const self = selfEffect(state.players[state.turn], card, action.face);
  return self === null ? null : { self, hit: null };
}

export function playCard(state: LifeState, action: PlayCard): LifeState {
  if (!canPlay(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = cardById(action.card);
  const hand = handOf(player);
  const at = hand.indexOf(action.card);
  if (card === null || at === -1 || !cardPlayable(state, player, card)) return state;

  const effect = effectOf(state, card, action);
  if (effect === null) return state;

  const { self, hit, target } = effect;
  const cards = [...hand.slice(0, at), ...hand.slice(at + 1)];
  const seq = nextSeq(state);
  const players = state.players.map((p, i) => {
    if (i === index) return { ...p, ...self, cards };
    if (hit !== null && i === target) return { ...p, ...hit };
    return p;
  });
  const played = { id: card.id, left: cards.length, ...(target === undefined ? {} : { target }) };
  return { ...state, players, seq, last: { ...standingLog(index, player, seq), card: played } };
}
