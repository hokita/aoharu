import { describe, expect, it } from 'vitest';

import { BOARD, drawEvent, GOAL_INDEX } from '../core/life/board';
import { createLife, type LifeState, ROULETTE_MAX, reduce, rollRoulette } from '../core/life/state';
import { applyEffects, START_STATS } from '../core/life/stats';

/** A spin with a fixed draw, so a test that is about movement stays about movement. */
function spin(state: LifeState, roll: number, draw = 0): LifeState {
  return reduce(state, { type: 'spin', roll, draw });
}

/** Spins `roll` `times` times in a row — enough to walk someone to the goal. */
function spinTimes(state: LifeState, roll: number, times: number): LifeState {
  let next = state;
  for (let i = 0; i < times; i++) next = spin(next, roll);
  return next;
}

describe('createLife', () => {
  it('starts everyone on the first square with the starting stats', () => {
    const state = createLife(['あなた']);

    expect(state.players).toEqual([
      { id: 'p0', name: 'あなた', position: 0, stats: START_STATS, goal: false },
    ]);
    expect(state.turn).toBe(0);
    expect(state.last).toBeNull();
    expect(state.finished).toBe(false);
  });

  it('takes as many players as it is given names', () => {
    expect(createLife(['a', 'b', 'c']).players).toHaveLength(3);
  });
});

describe('reduce', () => {
  it('moves the acting player by the roll and applies the drawn event', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);
    const tier = BOARD[3].tier;
    if (!tier) throw new Error('square 3 is expected to have a tier');

    expect(state.players[0].position).toBe(3);
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, drawEvent(tier, 0.5).effects));
  });

  // The reducer must fold the same action to the same state on every client —
  // which is only true while the randomness arrives *in* the action.
  it('draws from the tier of the square landed on, not the square left', () => {
    const tier = BOARD[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(spin(createLife(['あなた']), 2, 0.9).last?.event).toBe(drawEvent(tier, 0.9));
  });

  it('is deterministic: the same action folds to the same state', () => {
    const start = createLife(['あなた']);

    expect(spin(start, 4, 0.37)).toEqual(spin(start, 4, 0.37));
  });

  it('a different draw on the same square can land a different event', () => {
    const start = createLife(['あなた']);
    const events = [0, 0.25, 0.5, 0.75, 0.99].map((draw) => spin(start, 1, draw).last?.event);

    expect(new Set(events).size).toBeGreaterThan(1);
  });

  it('records what happened, for the scene to animate', () => {
    const state = spin(createLife(['あなた']), 2, 0.1);
    const tier = BOARD[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(state.last).toEqual({
      player: 0,
      roll: 2,
      from: 0,
      to: 2,
      event: drawEvent(tier, 0.1),
    });
  });

  // The endpoints have no pool. The scene reads a null event as "skip the
  // popup", so it has to actually be null rather than an empty event.
  it('logs no event for a square without a tier', () => {
    const state = spinTimes(createLife(['あなた']), 6, 4);

    expect(state.players[0].position).toBe(GOAL_INDEX);
    expect(state.last?.event).toBeNull();
  });

  it('leaves the state it was given untouched', () => {
    const before = createLife(['あなた']);

    spin(before, 3);

    expect(before.players[0].position).toBe(0);
    expect(before.players[0].stats).toEqual(START_STATS);
    expect(before.last).toBeNull();
  });

  it('clamps at the goal rather than running off the board', () => {
    // 4 x 6 = 24 steps, past the last index at 23.
    const state = spinTimes(createLife(['あなた']), 6, 4);

    expect(state.players[0].position).toBe(GOAL_INDEX);
    expect(state.players[0].goal).toBe(true);
    expect(state.finished).toBe(true);
  });

  it('moves only the player whose turn it is', () => {
    const state = spin(createLife(['a', 'b']), 3);

    expect(state.players[0].position).toBe(3);
    expect(state.players[1].position).toBe(0);
    expect(state.players[1].stats).toEqual(START_STATS);
  });

  // The sample ships with one player; this is the test that keeps the
  // multiplayer shape honest rather than merely asserted.
  it('alternates turns between two players', () => {
    let state = createLife(['a', 'b']);
    expect(state.turn).toBe(0);

    state = spin(state, 1);
    expect(state.turn).toBe(1);

    state = spin(state, 1);
    expect(state.turn).toBe(0);
    expect(state.players[1].position).toBe(1);
  });

  it('skips a player who has already reached the goal', () => {
    // a walks to the goal on their own turns; b stays near the start.
    let state = createLife(['a', 'b']);
    for (let i = 0; i < 4; i++) {
      state = spin(state, 6); // a
      if (!state.finished) state = spin(state, 1); // b
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.finished).toBe(false);
    expect(state.turn).toBe(1);

    state = spin(state, 1);
    expect(state.turn).toBe(1); // still b: a is done and gets skipped
    expect(state.players[0].position).toBe(GOAL_INDEX);
  });

  // A double tap, or later a duplicate message off the network, must not
  // move anyone after the game is over.
  it('ignores a spin once everyone has finished', () => {
    const finished = spinTimes(createLife(['あなた']), 6, 4);

    expect(spin(finished, 6)).toBe(finished);
  });
});

describe('rollRoulette', () => {
  it('is 1 at the bottom of the range', () => {
    expect(rollRoulette(() => 0)).toBe(1);
  });

  it('is the maximum at the top of the range', () => {
    expect(rollRoulette(() => 0.999999)).toBe(ROULETTE_MAX);
  });

  it('never leaves the range, even for a random that returns exactly 1', () => {
    expect(rollRoulette(() => 1)).toBe(ROULETTE_MAX);
  });

  it('spreads across the whole range', () => {
    const seen = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((v) => rollRoulette(() => v)));

    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
