// The game's whole state, as a plain value.
//
// Nothing here is a class instance, a function, or a Phaser reference, so the
// state serializes to a Firestore document unchanged — the shape an online
// game needs. The sample runs with one player; `players` is a list because
// that is the only difference between this and the multiplayer version.

import { BOARD, GOAL_INDEX, START_MONEY } from './board';

export interface Player {
  id: string;
  name: string;
  /** Index into BOARD. */
  position: number;
  /** 万円. May go negative — the board can bankrupt you. */
  money: number;
  goal: boolean;
}

/** What the last transition did. The scene animates from this. */
export interface TurnLog {
  /** Index into `players` of whoever moved. */
  player: number;
  roll: number;
  from: number;
  to: number;
  label: string;
  /** The delta applied, not the resulting total. */
  money: number;
}

export interface LifeState {
  players: Player[];
  /** Index into `players` of whoever acts next. */
  turn: number;
  last: TurnLog | null;
  finished: boolean;
}

export type LifeAction = { type: 'spin'; roll: number };

export const ROULETTE_MAX = 6;

export function createLife(names: string[]): LifeState {
  return {
    players: names.map((name, i) => ({
      id: `p${i}`,
      name,
      position: 0,
      money: START_MONEY,
      goal: false,
    })),
    turn: 0,
    last: null,
    finished: false,
  };
}

/**
 * A roulette result, 1..ROULETTE_MAX.
 *
 * Deliberately outside `reduce`: randomness belongs to whoever *mints* the
 * action, not to whoever applies it. That leaves every transition
 * deterministic — which is what a server-authoritative game needs, where the
 * server rolls once and every client folds the same action to the same state.
 */
export function rollRoulette(random: () => number): number {
  return Math.min(ROULETTE_MAX, Math.floor(random() * ROULETTE_MAX) + 1);
}

/** The next player still short of the goal, or `from` if nobody is. */
function nextTurn(players: Player[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const candidate = (from + i) % players.length;
    if (!players[candidate].goal) return candidate;
  }
  return from;
}

export function reduce(state: LifeState, action: LifeAction): LifeState {
  // A late or duplicate action moves no one.
  if (state.finished) return state;

  const index = state.turn;
  const player = state.players[index];
  const to = Math.min(player.position + action.roll, GOAL_INDEX);
  const square = BOARD[to];
  const moved: Player = {
    ...player,
    position: to,
    money: player.money + square.money,
    goal: to === GOAL_INDEX,
  };
  const players = state.players.map((p, i) => (i === index ? moved : p));

  return {
    players,
    turn: nextTurn(players, index),
    last: {
      player: index,
      roll: action.roll,
      from: player.position,
      to,
      label: square.label,
      money: square.money,
    },
    finished: players.every((p) => p.goal),
  };
}
