import { describe, expect, it } from 'vitest';

import { drawEvent, GOAL_INDEX, STAGES } from '../core/life/board';
import {
  createLife,
  type LifeState,
  type RevealStep,
  ROULETTE_MAX,
  reduce,
  revealStep,
  rollRoulette,
  type TurnLog,
} from '../core/life/state';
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

function advance(state: LifeState): LifeState {
  return reduce(state, { type: 'advance' });
}

describe('createLife', () => {
  it('starts everyone on the first square with the starting stats', () => {
    const state = createLife(['あなた']);

    expect(state.players).toEqual([
      { id: 'p0', name: 'あなた', position: 0, stats: START_STATS, goal: false },
    ]);
    expect(state.turn).toBe(0);
    expect(state.stage).toBe(0);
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
    const tier = STAGES[0].board[3].tier;
    if (!tier) throw new Error('square 3 is expected to have a tier');

    expect(state.players[0].position).toBe(3);
    expect(state.players[0].stats).toEqual(
      applyEffects(START_STATS, drawEvent(0, tier, 0.5).effects),
    );
  });

  // The reducer must fold the same action to the same state on every client —
  // which is only true while the randomness arrives *in* the action.
  it('draws from the tier of the square landed on, not the square left', () => {
    const tier = STAGES[0].board[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(spin(createLife(['あなた']), 2, 0.9).last?.event).toBe(drawEvent(0, tier, 0.9));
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
    const tier = STAGES[0].board[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(state.last).toEqual({
      player: 0,
      roll: 2,
      from: 0,
      to: 2,
      event: drawEvent(0, tier, 0.1),
      advancedFrom: null,
      step: 0,
    });
  });

  // The endpoints have no pool. The scene reads a null event as "skip the
  // popup", so it has to actually be null rather than an empty event.
  it('logs no event for a square without a tier', () => {
    // The goal (tier-less square) returns null for event, advancing the stage.
    const state = spin(createLife(['あなた']), GOAL_INDEX);

    expect(state.last?.event).toBeNull();
    expect(state.last?.advancedFrom).toBe(0);
  });

  it('leaves the state it was given untouched', () => {
    const before = createLife(['あなた']);

    spin(before, 3);

    expect(before.players[0].position).toBe(0);
    expect(before.players[0].stats).toEqual(START_STATS);
    expect(before.last).toBeNull();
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
});

/** Walks a fresh single-player game to the end of `stages` stages (4 spins of 6 each). */
function throughStages(stages: number): LifeState {
  return spinTimes(createLife(['あなた']), 6, 4 * stages);
}

describe('stages', () => {
  it('clamps at the goal rather than running off the board', () => {
    // 3 spins of 6 reach square 18; the 4th would overshoot 23 and clamps.
    const atGoalSpin = spinTimes(createLife(['あなた']), 6, 4);

    expect(atGoalSpin.last?.to).toBe(GOAL_INDEX);
  });

  it('advances a full room to the next stage with everything reset but the stats', () => {
    const advanced = throughStages(1);

    expect(advanced.stage).toBe(1);
    expect(advanced.finished).toBe(false);
    expect(advanced.turn).toBe(0);
    expect(advanced.players[0].position).toBe(0);
    expect(advanced.players[0].goal).toBe(false);
    expect(advanced.last?.advancedFrom).toBe(0);
    // Stats survive the advance: three tiered landings happened on the way.
    expect(advanced.players[0].stats).not.toEqual(START_STATS);
  });

  it('waits at the goal until every player arrives', () => {
    // a walks to the goal; b crawls. Until b lands on ゴール, no advance.
    let state = createLife(['a', 'b']);
    for (let i = 0; i < 4; i++) {
      state = spin(state, 6); // a
      if (!state.finished && state.turn === 1) state = spin(state, 1); // b
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.stage).toBe(0);
    expect(state.last?.advancedFrom).toBeNull();
    expect(state.turn).toBe(1); // a is parked on ゴール and gets skipped
  });

  it("draws events from the current stage's pools", () => {
    const inStageTwo = spin(throughStages(1), 2, 0.9);
    const tier = STAGES[1].board[2].tier;
    if (!tier) throw new Error('stage 1 square 2 is expected to have a tier');

    expect(inStageTwo.last?.event).toBe(drawEvent(1, tier, 0.9));
  });

  it('finishes only after 社会人, not before', () => {
    expect(throughStages(3).finished).toBe(false);
    expect(throughStages(3).stage).toBe(3);

    const done = throughStages(4);
    expect(done.finished).toBe(true);
    expect(done.stage).toBe(3);
    expect(done.players[0].goal).toBe(true);
  });
});

describe('state transitions', () => {
  // A double tap, or later a duplicate message off the network, must not
  // move anyone after the game is over.
  it('ignores a spin once everyone has finished', () => {
    const finished = throughStages(4);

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

describe('reveal step', () => {
  // The popup is what `step` paces, so a square with no event is born
  // already-closed rather than making every caller special-case it.
  it('opens a drawn event at step 0', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);
    if (state.last === null) throw new Error('a spin always writes a log');

    expect(state.last.event).not.toBeNull();
    expect(state.last.step).toBe(0);
  });

  // スタート and ゴール are the board's only tierless squares, and ゴール is
  // the only one a spin can land on. A square that deals nothing has no popup
  // to pace, so it is born closed rather than making callers special-case it.
  it('starts an eventless square already closed', () => {
    const state = spin(createLife(['あなた']), GOAL_INDEX);

    expect(STAGES[0].board[GOAL_INDEX].tier).toBeNull();
    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
  });

  it('advances one step at a time', () => {
    const zero = spin(createLife(['あなた']), 3, 0.5);
    const one = advance(zero);
    const two = advance(one);

    expect(one.last?.step).toBe(1);
    expect(two.last?.step).toBe(2);
  });

  it('stops at closed rather than running past it', () => {
    let state = spin(createLife(['あなた']), 3, 0.5);
    for (let i = 0; i < 5; i++) state = advance(state);

    expect(state.last?.step).toBe(2);
  });

  it('changes nothing but the step', () => {
    const before = spin(createLife(['あなた', 'ともだち']), 3, 0.5);
    const after = advance(before);

    expect(after.players).toEqual(before.players);
    expect(after.turn).toBe(before.turn);
    expect(after.finished).toBe(before.finished);
    expect({ ...after.last, step: 0 }).toEqual({ ...before.last, step: 0 });
  });

  it('does nothing before anyone has moved', () => {
    const fresh = createLife(['あなた']);

    expect(advance(fresh)).toEqual(fresh);
  });

  // A document written before `step` existed has no `step` at all — the
  // same case `isRenderable` deliberately accepts. `revealStep` reads that
  // absence as already-closed (2), not the card (0): the old client that
  // minted this log dismissed its popup locally and will never write an
  // `advance`, so treating it as open would sync a popup nobody can ever
  // close. `advance` on such a log is therefore a no-op — importantly, not
  // NaN, which raw `undefined` arithmetic would produce and which would fail
  // isRenderable on every connected client.
  it('does nothing to a log with step absent, and does not produce NaN', () => {
    const zero = spin(createLife(['あなた']), 3, 0.5);
    if (zero.last === null) throw new Error('a spin always writes a log');
    const legacy: LifeState = {
      ...zero,
      last: { ...zero.last, step: undefined as unknown as RevealStep },
    };

    const advanced = advance(legacy);

    expect(advanced).toEqual(legacy);
    expect(advanced.last?.step).not.toBeNaN();
  });

  // The `finished` guard is narrowed to `spin` rather than blanket. This
  // state is not one `reduce` can produce today — the goal square is
  // tierless, so the spin that sets `finished` is always born `step: 2` —
  // but a future board whose goal square deals an event would need
  // `advance` to keep working here, and this pins that a blanket guard
  // would break it.
  it('advances the popup even when the match is already finished', () => {
    const finished: LifeState = {
      ...createLife(['あなた']),
      finished: true,
      last: { player: 0, roll: 1, from: 0, to: 1, event: null, advancedFrom: null, step: 0 },
    };

    expect(advance(finished).last?.step).toBe(1);
  });

  it('still refuses a spin once the match is finished', () => {
    const walked = throughStages(4);

    expect(spin(walked, 3)).toBe(walked);
  });
});

describe('revealStep', () => {
  /** A log fixture, loosely typed so `step` can be forced to shapes reduce() never produces. */
  function logWith(step: unknown): TurnLog {
    return { player: 0, roll: 1, from: 0, to: 1, event: null, step } as unknown as TurnLog;
  }

  // The whole point of this helper: an absent step reads as closed, not the
  // card — see LEGACY_STEP's own comment for why the direction matters.
  it('reads an absent step as closed (2)', () => {
    expect(revealStep(logWith(undefined))).toBe(2);
  });

  it.each([0, 1, 2] as const)('reads a stored step %i as itself', (step) => {
    expect(revealStep(logWith(step))).toBe(step);
  });

  // Reached from isRenderable-adjacent defensive code, so it must survive
  // garbage off the network, not just the well-typed TurnLog its signature
  // promises.
  it('is total: never throws, and defaults anything else to closed', () => {
    for (const garbage of [null, undefined, 'nope', 3, {}, []]) {
      expect(() => revealStep(garbage as unknown as TurnLog)).not.toThrow();
    }
    expect(revealStep(null as unknown as TurnLog)).toBe(2);
    expect(revealStep(logWith(3))).toBe(2);
    expect(revealStep(logWith(-1))).toBe(2);
    expect(revealStep(logWith('1'))).toBe(2);
  });
});
