// The game's whole state, as a plain value.
//
// Nothing here is a class instance, a function, or a Phaser reference, so the
// state serializes to a Firestore document unchanged — the shape an online
// game needs. The sample runs with one player; `players` is a list because
// that is the only difference between this and the multiplayer version.

import { drawEvent, GOAL_INDEX, type LifeEvent, STAGES } from './board';
import { applyEffects, START_STATS, type Stats } from './stats';

export interface Player {
  id: string;
  name: string;
  /** Index into the current stage's board. */
  position: number;
  stats: Stats;
  goal: boolean;
}

/** What the last transition did. The scene animates from this. */
export interface TurnLog {
  /** Index into `players` of whoever moved. */
  player: number;
  roll: number;
  from: number;
  to: number;
  /** The event drawn on landing, or null on a square with no tier. */
  event: LifeEvent | null;
  /**
   * The stage this spin closed out, or null. Positions are already reset by
   * the time the scene reads this log, so without it the advance is
   * indistinguishable from an ordinary landing on ゴール.
   */
  advancedFrom: number | null;
}

export interface LifeState {
  players: Player[];
  /** Index into `players` of whoever acts next. */
  turn: number;
  /** Index into STAGES: which of the four boards is being walked. */
  stage: number;
  last: TurnLog | null;
  finished: boolean;
}

/**
 * `roll` moves the token; `draw` — a number in [0, 1) — picks the event off
 * the landing square's pool. Both are minted by the caller for the same
 * reason: see `rollRoulette`.
 */
export type LifeAction = { type: 'spin'; roll: number; draw: number };

export const ROULETTE_MAX = 6;

export function createLife(names: string[]): LifeState {
  return {
    players: names.map((name, i) => ({
      id: `p${i}`,
      name,
      position: 0,
      stats: START_STATS,
      goal: false,
    })),
    turn: 0,
    stage: 0,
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
  // The event comes off the square landed *on*, so it cannot be drawn before
  // the move is resolved — which is why the action carries a raw draw rather
  // than an event the caller picked.
  const square = STAGES[state.stage].board[to];
  const event = square.tier ? drawEvent(state.stage, square.tier, action.draw) : null;
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(player.stats, event.effects) : player.stats,
    goal: to === GOAL_INDEX,
  };
  let players = state.players.map((p, i) => (i === index ? moved : p));

  // The stage turns over only when the *last* player reaches ゴール — early
  // finishers park there and get skipped by nextTurn until then. On the
  // final stage there is nothing to advance into: the match ends instead.
  const allGoal = players.every((p) => p.goal);
  const advance = allGoal && state.stage < STAGES.length - 1;
  if (advance) {
    players = players.map((p) => ({ ...p, position: 0, goal: false }));
  }

  return {
    players,
    stage: advance ? state.stage + 1 : state.stage,
    // Player 0 opens every stage; mid-stage the turn passes as before.
    turn: advance ? 0 : nextTurn(players, index),
    last: {
      player: index,
      roll: action.roll,
      from: player.position,
      to,
      event,
      advancedFrom: advance ? state.stage : null,
    },
    finished: allGoal && state.stage === STAGES.length - 1,
  };
}
