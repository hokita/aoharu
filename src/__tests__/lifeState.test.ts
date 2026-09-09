import { describe, expect, it } from 'vitest';

import { downgradeTier, drawEvent, GOAL_INDEX, STAGES, STRESS_LIMIT } from '../core/life/board';
import {
  billAmount,
  buyPrice,
  CARDS,
  cardById,
  drawCard,
  HAND_CAP,
  MAX_ROLL_DELTA,
  stressAmount,
} from '../core/life/cards';
import { examRequiredRoll, UNIVERSITY_STAGE } from '../core/life/exam';
import { drawJobEvent, JOB_STAGE, type Job, jobById } from '../core/life/jobs';
import { heartPool, romancePool } from '../core/life/romance';
import { isRenderable, type Room } from '../core/life/room';
import {
  canBuy,
  canPlay,
  createLife,
  type LifeState,
  mustChoose,
  mustExam,
  type Player,
  type RevealStep,
  ROULETTE_MAX,
  reduce,
  revealStep,
  rollRoulette,
  SEQ_CEILING,
  type TurnLog,
} from '../core/life/state';
import { applyEffects, MAX_STAT_MAGNITUDE, START_STATS } from '../core/life/stats';

/**
 * A minimal `Room` around `state`, well-shaped enough for `isRenderable`,
 * which only ever reads `phase`, `state`, and `owners` off it (never
 * `seats`/`names`) — see room.ts's own body.
 */
function roomFor(state: LifeState): Room {
  const owners = state.players.map((_, i) => `cid-${i}`);
  return {
    phase: 'playing',
    seats: owners,
    names: state.players.map((p) => p.name),
    owners,
    state,
    version: 0,
  };
}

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

/**
 * Enough spins of 6 to clear one stage from スタート: short of this many, a
 * roll of 6 every turn still falls short of `GOAL_INDEX`; at this many it
 * overshoots and clamps there instead. Derived rather than hardcoded so a
 * future board-length change doesn't quietly desync this from `GOAL_INDEX`.
 */
const SPINS_PER_STAGE = Math.ceil(GOAL_INDEX / 6);

function advance(state: LifeState): LifeState {
  return reduce(state, { type: 'advance' });
}

/** Chooses for the current player. */
function choose(state: LifeState, job: string): LifeState {
  return reduce(state, { type: 'choose', job });
}

/** Makes whatever choices 社会人 is waiting on, so spins keep working. */
function employed(state: LifeState): LifeState {
  let next = state;
  while (mustChoose(next)) next = choose(next, 'freeter');
  return next;
}

/** Sits whatever exam 大学 is waiting on, so spins keep working. */
function enrolled(state: LifeState): LifeState {
  let next = state;
  while (mustExam(next)) next = reduce(next, { type: 'exam', roll: 6 });
  return next;
}

/**
 * Pins every player's stress to zero. A fixture walked here on real spins
 * has picked up enough stress to trip the downgrade, and a test about which
 * *pool* deals should not quietly become a test about which *tier* does.
 */
function calm(state: LifeState): LifeState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, stats: { ...p.stats, stress: 0 } })),
  };
}

describe('createLife', () => {
  it('starts everyone on the first square with the starting stats', () => {
    const state = createLife(['あなた']);

    expect(state.players).toEqual([
      {
        id: 'p0',
        name: 'あなた',
        position: 0,
        stats: START_STATS,
        goal: false,
        job: null,
        graduated: null,
        partner: 'none',
        children: 0,
        cards: [],
        rollDelta: 0,
        forcedRoll: null,
        shield: false,
      },
    ]);
    expect(state.turn).toBe(0);
    expect(state.stage).toBe(0);
    expect(state.last).toBeNull();
    expect(state.finished).toBe(false);
    expect(state.seq).toBe(0);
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

    // Draw 0 lands the pool's first event under any pool size: the romance
    // events ride behind the base pool, which the romance suite covers on
    // its own.
    expect(spin(createLife(['あなた']), 2, 0).last?.event).toBe(drawEvent(0, tier, 0));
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
      tier,
      advancedFrom: null,
      step: 0,
      seq: state.seq,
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
    for (let i = 0; i < SPINS_PER_STAGE; i++) {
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

/**
 * Walks a fresh single-player game to the end of `stages` stages
 * (`SPINS_PER_STAGE` spins of 6 each), choosing フリーター wherever 社会人
 * demands it — except after the final spin, so `throughStages(JOB_STAGE)`
 * hands back the un-chosen state the job tests are about.
 */
function throughStages(stages: number): LifeState {
  let state = createLife(['あなた']);
  for (let i = 0; i < SPINS_PER_STAGE * stages; i++) {
    state = spin(state, 6);
    if (i < SPINS_PER_STAGE * stages - 1) state = enrolled(employed(state));
  }
  return state;
}

describe('stages', () => {
  it('clamps at the goal rather than running off the board', () => {
    // SPINS_PER_STAGE - 1 spins of 6 leave the walker short of GOAL_INDEX;
    // one more overshoots it and clamps there instead.
    const atGoalSpin = spinTimes(createLife(['あなた']), 6, SPINS_PER_STAGE);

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
    for (let i = 0; i < SPINS_PER_STAGE; i++) {
      state = spin(state, 6); // a
      if (!state.finished && state.turn === 1) state = spin(state, 1); // b
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.stage).toBe(0);
    expect(state.last?.advancedFrom).toBeNull();
    expect(state.turn).toBe(1); // a is parked on ゴール and gets skipped
  });

  it("draws events from the current stage's pools", () => {
    const inStageTwo = spin(throughStages(1), 2, 0.1);
    const tier = STAGES[1].board[2].tier;
    if (!tier) throw new Error('stage 1 square 2 is expected to have a tier');

    expect(inStageTwo.last?.event).toBe(drawEvent(1, tier, 0.1));
  });

  it('finishes only after 社会人, not before', () => {
    expect(throughStages(JOB_STAGE).finished).toBe(false);
    expect(throughStages(JOB_STAGE).stage).toBe(JOB_STAGE);

    const done = throughStages(STAGES.length);
    expect(done.finished).toBe(true);
    expect(done.stage).toBe(STAGES.length - 1);
    expect(done.players[0].goal).toBe(true);
  });
});

describe('jobs', () => {
  it('starts every player jobless', () => {
    expect(createLife(['あなた']).players[0].job).toBeNull();
  });

  it('refuses a spin while the turn player must choose', () => {
    const atJobStage = throughStages(JOB_STAGE);

    expect(atJobStage.stage).toBe(JOB_STAGE);
    expect(spin(atJobStage, 3)).toBe(atJobStage);
  });

  it('choosing sets the job, passes the turn, and logs it born closed', () => {
    const chosen = choose(throughStages(JOB_STAGE), 'freeter');

    expect(chosen.players[0].job).toBe('freeter');
    expect(chosen.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      job: 'freeter',
      seq: chosen.seq,
    });
  });

  it('refuses to choose outside 社会人', () => {
    const fresh = createLife(['あなた']);

    expect(choose(fresh, 'freeter')).toBe(fresh);
  });

  it('refuses an unknown job and an unmet requirement', () => {
    const atJobStage = throughStages(JOB_STAGE);
    expect(choose(atJobStage, 'ninja')).toBe(atJobStage);

    // A run of lucky squares may or may not reach 医者's floor, so pin the
    // stats to something that cannot qualify.
    const broke: LifeState = {
      ...atJobStage,
      players: atJobStage.players.map((p) => ({ ...p, stats: START_STATS })),
    };
    expect(choose(broke, 'doctor')).toBe(broke);
  });

  it('refuses a second job', () => {
    const chosen = choose(throughStages(JOB_STAGE), 'freeter');

    expect(choose(chosen, 'freeter')).toBe(chosen);
  });

  it('makes every player choose, in turn order, before any 社会人 spin', () => {
    let state = createLife(['a', 'b']);
    while (state.stage < JOB_STAGE) state = enrolled(spin(state, 6));

    expect(state.turn).toBe(0);
    expect(spin(state, 3)).toBe(state); // a must choose first
    state = choose(state, 'freeter');
    expect(state.turn).toBe(1);
    expect(spin(state, 3)).toBe(state); // now b must
    state = choose(state, 'freeter');
    expect(state.turn).toBe(0);
    expect(spin(state, 3)).not.toBe(state); // choices done, play resumes
  });

  it('draws 社会人 events from the job pool, not the stage pool', () => {
    const chosen = choose(throughStages(JOB_STAGE), 'freeter');
    const landed = spin(calm(chosen), 2, 0.2);
    const tier = STAGES[JOB_STAGE].board[2].tier;
    if (!tier) throw new Error('社会人 square 2 is expected to have a tier');
    const freeter = jobById('freeter');
    if (!freeter) throw new Error('freeter must exist');

    expect(landed.last?.event).toBe(drawJobEvent(freeter, tier, 0.2));
  });

  // Firestore rejects a document with an undefined-valued field, so a spin
  // log must omit the key entirely rather than carry `job: undefined`.
  it('a spin log carries no job key at all', () => {
    const landed = spin(createLife(['あなた']), 3, 0.5);

    expect(landed.last !== null && 'job' in landed.last).toBe(false);
  });
});

describe('interaction events', () => {
  // Found rather than hard-coded: rebalancing board.ts may move the event to
  // another square or pool slot, and these tests are about the reducer, not
  // the content. One spin from スタート keeps the fixture a single reduce.
  const found = (() => {
    for (let square = 1; square <= ROULETTE_MAX; square++) {
      const tier = STAGES[0].board[square].tier;
      if (!tier) continue;
      const pool = STAGES[0].events[tier];
      const index = pool.findIndex((event) => event.others !== undefined);
      if (index !== -1) return { square, index, tier, pool, event: pool[index] };
    }
    return null;
  })();
  // The reducer appends the romance events a single player qualifies for
  // behind the base pool, so the draw has to divide by the *merged* length
  // to land the base index it aims at.
  const poolLength = found ? found.pool.length + romancePool(0, found.tier, 'none').length : 1;
  const draw = found ? (found.index + 0.5) / poolLength : 0;

  it('ships at least one within a spin of スタート, so the mechanic exists', () => {
    expect(found).not.toBeNull();
  });

  it('applies others to every other player, and effects to the lander', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const state = spin(createLife(['a', 'b', 'c']), found.square, draw);

    expect(state.last?.event).toBe(found.event);
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, found.event.effects));
    expect(state.players[1].stats).toEqual(applyEffects(START_STATS, found.event.others));
    expect(state.players[2].stats).toEqual(applyEffects(START_STATS, found.event.others));
  });

  it('moves nobody but the lander', () => {
    if (!found) throw new Error('no interaction event in reach');
    const state = spin(createLife(['a', 'b']), found.square, draw);

    expect(state.players[1].position).toBe(0);
    expect(state.players[1].goal).toBe(false);
  });

  it('reaches a player already parked on ゴール', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const base = createLife(['a', 'b']);
    const parked: LifeState = {
      ...base,
      players: base.players.map((p, i) =>
        i === 1 ? { ...p, position: GOAL_INDEX, goal: true } : p,
      ),
    };
    const state = spin(parked, found.square, draw);

    expect(state.players[1].stats).toEqual(applyEffects(START_STATS, found.event.others));
  });

  it('does nothing extra when the drawn event has no others', () => {
    if (!found) throw new Error('no interaction event in reach');
    const plain = found.pool.findIndex((event) => event.others === undefined);
    if (plain === -1) throw new Error('the pool has only interaction events');
    const state = spin(createLife(['a', 'b']), found.square, (plain + 0.5) / poolLength);

    expect(state.players[1].stats).toEqual(START_STATS);
  });

  it('is a no-op crowd with a single player', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const state = spin(createLife(['あなた']), found.square, draw);

    expect(state.players).toHaveLength(1);
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, found.event.effects));
  });
});

describe('mustChoose', () => {
  it('is false through school, true at 社会人 until the turn player chose', () => {
    expect(mustChoose(createLife(['あなた']))).toBe(false);

    const atJobStage = throughStages(JOB_STAGE);
    expect(mustChoose(atJobStage)).toBe(true);
    expect(mustChoose(choose(atJobStage, 'freeter'))).toBe(false);
  });

  // A document from before jobs existed has no `job` key at all; its holder
  // (on a new bundle) should still be asked to choose.
  it('reads an absent job as unchosen', () => {
    const atJobStage = throughStages(JOB_STAGE);
    const legacy: LifeState = {
      ...atJobStage,
      players: atJobStage.players.map((p) => {
        const { job: _job, ...rest } = p;
        return rest as unknown as typeof p;
      }),
    };

    expect(mustChoose(legacy)).toBe(true);
    expect(spin(legacy, 2, 0.9)).toBe(legacy);
  });

  it('is false once the match is finished', () => {
    expect(mustChoose({ ...throughStages(JOB_STAGE), finished: true })).toBe(false);
  });
});

describe('a job carried into 大学 by an out-of-date client', () => {
  // Only a client predating 大学 can do this: it reads stage 3 as 社会人 and
  // writes a job there. The room stays playable, but the job must not act.
  const atUniversityHoldingAJob = (): LifeState => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = enrolled(spin(state, 6));
    return {
      ...state,
      players: state.players.map((p) => ({ ...p, job: 'doctor' })),
    };
  };

  it('draws 大学 events, not the career pool, while still at 大学', () => {
    const state = enrolled(atUniversityHoldingAJob());
    const next = spin(calm(state), 2, 0.5);
    const tier = STAGES[UNIVERSITY_STAGE].board[2].tier;
    if (tier === null) throw new Error('fixture square deals no event');

    expect(next.last?.event).toBe(drawEvent(UNIVERSITY_STAGE, tier, 0.5));
    expect(next.last?.event).not.toBe(drawJobEvent(jobById('doctor') as Job, tier, 0.5));
  });

  it('is cleared on the way into 社会人, so 就職 still asks', () => {
    let state = enrolled(atUniversityHoldingAJob());
    while (state.stage === UNIVERSITY_STAGE) state = spin(state, 6);

    expect(state.stage).toBe(JOB_STAGE);
    expect(state.players[0].job).toBeNull();
    expect(mustChoose(state)).toBe(true);
  });
});

describe('a failed 大学受験', () => {
  // Pinned smart rather than walked: a board rebalance could push what the
  // school years deal past the automatic bar, and the exam would silently
  // pass. 80 keeps the bar at 4 whatever the events above dealt.
  const FAILING_SMART = 80;

  /** One player at the head of 大学, having sat the exam and missed the bar. */
  const rejected = (): LifeState => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const pinned: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, stats: { ...p.stats, smart: FAILING_SMART } })),
    };
    return reduce(pinned, { type: 'exam', roll: examRequiredRoll(FAILING_SMART) - 1 });
  };

  /** The same player, having taken the one job that asks for nothing. */
  const working = (): LifeState => choose(rejected(), 'freeter');

  it('asks for a job instead of sending them onto the 大学 board', () => {
    const state = rejected();

    expect(state.players[0].graduated).toBe(false);
    expect(mustChoose(state)).toBe(true);
  });

  it('blocks their spin until they have chosen', () => {
    const state = rejected();

    expect(spin(state, 3)).toBe(state);
    expect(spin(working(), 3)).not.toBe(working());
  });

  // The degree is exactly what they just failed to get; 就職's own gate
  // already says so, and the reducer holds it here rather than trusting the
  // modal to have drawn the row locked.
  it('refuses the three jobs that need the degree', () => {
    const state = rejected();

    for (const id of ['doctor', 'lawyer', 'researcher']) {
      expect(reduce(state, { type: 'choose', job: id })).toBe(state);
    }
    expect(mustChoose(state)).toBe(true);
  });

  it('draws that career on the 大学 board, not the stage pool', () => {
    const next = spin(calm(working()), 2, 0.2);
    const tier = STAGES[UNIVERSITY_STAGE].board[2].tier;
    if (tier === null) throw new Error('fixture square deals no event');
    const freeter = jobById('freeter');
    if (!freeter) throw new Error('freeter must exist');

    expect(next.last?.event).toBe(drawJobEvent(freeter, tier, 0.2));
    expect(next.last?.event).not.toBe(drawEvent(UNIVERSITY_STAGE, tier, 0.2));
  });

  // The year early is the whole point of the choice: 社会人 must not clear
  // the job and ask again, the way it clears one a pre-大学 client wrote.
  it('keeps the job into 社会人, where 就職 no longer asks', () => {
    let state = working();
    while (state.stage === UNIVERSITY_STAGE) state = spin(state, 6);

    expect(state.stage).toBe(JOB_STAGE);
    expect(state.players[0].job).toBe('freeter');
    expect(mustChoose(state)).toBe(false);
  });

  // Only a client predating 大学 can put a job on a player before the exam:
  // it reads this stage index as 社会人 and writes one there. `isRenderable`
  // lets that room through on purpose — rejecting it would strand every
  // up-to-date client on the error screen over one stale tab — so the exam
  // has to be what clears it. Otherwise 不合格 would hand the player the very
  // career the degree gates, deal 医者's events on a student's board, and
  // carry it into 社会人 unchosen.
  it('clears a job written before the exam, and asks properly instead', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const stale: LifeState = {
      ...state,
      players: state.players.map((p) => ({
        ...p,
        job: 'doctor',
        stats: { ...p.stats, smart: FAILING_SMART },
      })),
    };

    const failed = reduce(stale, { type: 'exam', roll: examRequiredRoll(FAILING_SMART) - 1 });
    expect(failed.players[0].job).toBeNull();
    expect(mustChoose(failed)).toBe(true);
    expect(reduce(failed, { type: 'choose', job: 'doctor' })).toBe(failed);
  });

  it('clears one written before a passed exam too, so 就職 still asks', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const stale: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, job: 'doctor' })),
    };

    let passed = reduce(stale, { type: 'exam', roll: 6 });
    expect(passed.players[0].job).toBeNull();

    while (passed.stage === UNIVERSITY_STAGE) passed = spin(passed, 6);
    expect(mustChoose(passed)).toBe(true);
  });

  it('leaves a player who cleared the bar on the 大学 pool', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const passed = reduce(state, { type: 'exam', roll: 6 });
    expect(passed.players[0].graduated).toBe(true);
    expect(mustChoose(passed)).toBe(false);

    const next = spin(calm(passed), 2, 0.5);
    const tier = STAGES[UNIVERSITY_STAGE].board[2].tier;
    if (tier === null) throw new Error('fixture square deals no event');

    expect(next.last?.event).toBe(drawEvent(UNIVERSITY_STAGE, tier, 0.5));
  });

  // Two players: the failed one is held at the modal while the other is
  // still owed their exam, so neither gate can swallow the other's turn.
  it('passes the turn on, and holds the table on whoever owes something', () => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    state = {
      ...state,
      players: state.players.map((p) => ({ ...p, stats: { ...p.stats, smart: FAILING_SMART } })),
    };

    state = reduce(state, { type: 'exam', roll: examRequiredRoll(FAILING_SMART) - 1 });
    expect(state.turn).toBe(1);
    expect(mustExam(state)).toBe(true); // あいて has not thrown yet
    expect(mustChoose(state)).toBe(false);

    state = reduce(state, { type: 'exam', roll: 6 });
    expect(state.players[1].graduated).toBe(true);
    expect(state.turn).toBe(0);
    expect(mustChoose(state)).toBe(true); // back to あなた, who owes a job
  });
});

describe('mustExam', () => {
  // Single player: with two, taking the exam passes the turn on to the next
  // ungraduated player (same as chooseJob), which would keep mustExam true
  // and confound the "stops asking" case below. One player isolates the
  // flag itself, exactly as throughStages does for the analogous mustChoose
  // test.
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0 });
    }
    return state;
  };

  it('asks nobody through school', () => {
    expect(mustExam(createLife(['あなた']))).toBe(false);
  });

  it('asks the turn player at the head of 大学', () => {
    expect(mustExam(atUniversity())).toBe(true);
  });

  it('stops asking once they have thrown', () => {
    const done = reduce(atUniversity(), { type: 'exam', roll: 6 });
    expect(mustExam(done)).toBe(false);
  });

  // A document written before this feature has no `graduated` key at all;
  // its holder should sit the exam like anyone else — same reading
  // `mustChoose` gives an absent `job`.
  it('asks a player whose flag was never written', () => {
    const state = atUniversity();
    const legacy = {
      ...state,
      players: state.players.map(({ graduated: _drop, ...rest }) => rest),
    } as LifeState;

    expect(mustExam(legacy)).toBe(true);
  });
});

describe('the exam action', () => {
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0 });
    }
    return state;
  };

  it('blocks a spin until it is answered', () => {
    const state = atUniversity();
    expect(reduce(state, { type: 'spin', roll: 3, draw: 0 })).toBe(state);
  });

  it('graduates a player who clears the bar and passes the turn on', () => {
    const state = atUniversity();
    const smart = state.players[0].stats.smart;
    const next = reduce(state, { type: 'exam', roll: examRequiredRoll(smart) });

    expect(next.players[0].graduated).toBe(true);
    expect(next.turn).toBe(1);
  });

  it('fails a player who does not, without moving a stat', () => {
    const base = atUniversity();
    // Pinned rather than walked: a board rebalance could push the smart this
    // path deals past the automatic bar, and a skip on required === 1 would
    // turn this into a silent pass. 80 keeps the bar comfortably above 1
    // (required 4) regardless of what the events above happened to deal.
    const smart = 80;
    const state: LifeState = {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, stats: { ...p.stats, smart } } : p)),
    };
    const required = examRequiredRoll(smart);

    const next = reduce(state, { type: 'exam', roll: required - 1 });
    expect(next.players[0].graduated).toBe(false);
    expect(next.players[0].stats).toEqual(state.players[0].stats);
  });

  it('mints a closed log carrying the throw', () => {
    const state = atUniversity();
    const next = reduce(state, { type: 'exam', roll: 6 });

    expect(next.last?.exam).toEqual({
      roll: 6,
      required: examRequiredRoll(state.players[0].stats.smart),
      passed: true,
    });
    // Born closed: the result has its own splash, not the event popup.
    expect(next.last?.step).toBe(2);
    expect(next.last?.player).toBe(0);
    expect(next.last?.event).toBeNull();
  });

  it('refuses a roll outside the die', () => {
    const state = atUniversity();
    for (const roll of [0, 7, 1.5, Number.NaN]) {
      expect(reduce(state, { type: 'exam', roll })).toBe(state);
    }
  });

  it('refuses an exam taken outside 大学', () => {
    const state = createLife(['あなた']);
    expect(reduce(state, { type: 'exam', roll: 6 })).toBe(state);
  });
});

describe('state transitions', () => {
  // A double tap, or later a duplicate message off the network, must not
  // move anyone after the game is over.
  it('ignores a spin once everyone has finished', () => {
    const finished = throughStages(STAGES.length);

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
    const walked = throughStages(STAGES.length);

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

// The P2 fix: `left` alone cannot separate two identical consecutive plays
// once a buy in between is missed by a coalescing Firestore listener — see
// the regression test in lifeEvent.test.ts, which is what this monotonic
// counter exists to fix. These tests hold state.ts to its half of the
// contract: every NEW log gets a fresh seq, `advance` never touches it, and
// a legacy document (no seq at all) still folds without producing NaN.
describe('seq', () => {
  it('createLife starts at 0', () => {
    expect(createLife(['あなた']).seq).toBe(0);
  });

  it('a spin increments seq and stamps the same value on its log', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);

    expect(state.seq).toBe(1);
    expect(state.last?.seq).toBe(1);
  });

  it('a buy increments seq and stamps the same value on its log', () => {
    const state = reduce(createLife(['あなた']), { type: 'buy', draw: 0 });

    expect(state.seq).toBe(1);
    expect(state.last?.seq).toBe(1);
  });

  it('a play increments seq and stamps the same value on its log', () => {
    const base = createLife(['あなた', 'あいて']);
    const armed: LifeState = {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: ['charm'] } : p)),
    };
    const state = reduce(armed, { type: 'play', card: 'charm' });

    expect(state.seq).toBe(1);
    expect(state.last?.seq).toBe(1);
  });

  it('a choose increments seq and stamps the same value on its log', () => {
    const base = throughStages(JOB_STAGE);
    const state = choose(base, 'freeter');

    expect(state.seq).toBe(base.seq + 1);
    expect(state.last?.seq).toBe(state.seq);
  });

  it('an exam increments seq and stamps the same value on its log', () => {
    let base = createLife(['あなた']);
    while (base.stage < UNIVERSITY_STAGE) base = spin(base, 6);

    const state = reduce(base, { type: 'exam', roll: 6 });

    expect(state.seq).toBe(base.seq + 1);
    expect(state.last?.seq).toBe(state.seq);
  });

  it('advance leaves both state.seq and last.seq untouched across every reveal step', () => {
    const zero = spin(createLife(['あなた']), 3, 0.5);
    const one = advance(zero);
    const two = advance(one);

    expect(one.seq).toBe(zero.seq);
    expect(one.last?.seq).toBe(zero.last?.seq);
    expect(two.seq).toBe(zero.seq);
    expect(two.last?.seq).toBe(zero.last?.seq);
  });

  // A document written before this field existed has no `seq` key at all.
  // Reading that as 0 (rather than `undefined + 1`) is what keeps the
  // increment from poisoning the state with NaN, which would fail
  // isRenderable on every connected client.
  it('a legacy state with no seq still folds without producing NaN', () => {
    const base = createLife(['あなた']);
    const { seq: _seq, ...rest } = base;
    const legacy = rest as unknown as LifeState;

    const state = spin(legacy, 3, 0.5);

    expect(state.seq).toBe(1);
    expect(Number.isNaN(state.seq)).toBe(false);
    expect(state.last?.seq).toBe(1);
  });

  // Only a forged document reaches this value — no real match mints 9e15
  // actions — but isRenderable's own ceiling exists precisely so that one
  // never has to: this is the belt to that braces. currentSeq must hold the
  // line on its own too, or a state that slipped past the validator would
  // mint an unsafe seq and every client would reject the write forever after.
  it('a state whose seq sits at MAX_SAFE_INTEGER still folds a spin to a safe seq', () => {
    const base = createLife(['あなた']);
    const forged: LifeState = { ...base, seq: Number.MAX_SAFE_INTEGER };

    const state = spin(forged, 3, 0.5);

    expect(Number.isSafeInteger(state.seq)).toBe(true);
    expect(state.last?.seq).toBe(state.seq);
  });
});

// Finding 1: a monotonically incrementing counter with a ceiling must wrap,
// not merely be bounded — rejecting the penultimate value only relocates the
// same problem to a new "top", forever. Wrapping is the only fix that
// terminates the class. See SEQ_CEILING and nextSeq in state.ts.
describe('seq rollover', () => {
  it('a state at the top of the seq range folds a spin into one whose seq wraps to 0', () => {
    const base = createLife(['あなた']);
    const atCeiling: LifeState = { ...base, seq: SEQ_CEILING - 1 };

    const state = spin(atCeiling, 3, 0.5);

    expect(state.seq).toBe(0);
    expect(state.last?.seq).toBe(0);
  });

  // Every action that mints a NEW log shares nextSeq, not just spin.
  it('a play at the top of the seq range also wraps to 0', () => {
    const base = createLife(['あなた', 'あいて']);
    const armed: LifeState = {
      ...base,
      seq: SEQ_CEILING - 1,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: ['charm'] } : p)),
    };

    const state = reduce(armed, { type: 'play', card: 'charm' });

    expect(state.seq).toBe(0);
    expect(state.last?.seq).toBe(0);
  });

  it('isRenderable accepts the wrapped successor', () => {
    const base = createLife(['あなた']);
    const atCeiling: LifeState = { ...base, seq: SEQ_CEILING - 1 };
    const state = spin(atCeiling, 3, 0.5);

    expect(isRenderable(roomFor(state))).toBe(true);
  });
});

// Finding 2: an unbounded stat write on a forged player already sitting at
// MAX_STAT_MAGNITUDE folds into a successor isRenderable rejects, wedging
// every client. bill/stressball are the new offenders; the ordinary event
// path (applyEffects) had the identical hazard already, and is fixed at the
// same seam — see applyEffects's own comment.
describe('stat mutations stay within MAX_STAT_MAGNITUDE', () => {
  const armed = (card: string, victimStats: Record<string, number>): LifeState => {
    const base = createLife(['あなた', 'あいて', 'だれか']);
    return {
      ...base,
      players: base.players.map((p, i) => {
        if (i === 0) return { ...p, cards: [card] };
        if (i === 1) return { ...p, stats: { ...p.stats, ...victimStats } };
        return p;
      }),
    };
  };

  it('せいきゅう書 on a forged victim at the money bound stays within it', () => {
    const state = armed('bill', { money: MAX_STAT_MAGNITUDE });

    const after = reduce(state, { type: 'play', card: 'bill', target: 1 });

    expect(Math.abs(after.players[1].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  it('せいきゅう書 on a forged player at the money bound stays within it too', () => {
    const base = createLife(['あなた', 'あいて']);
    const forged: LifeState = {
      ...base,
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, cards: ['bill'], stats: { ...p.stats, money: MAX_STAT_MAGNITUDE } } : p,
      ),
    };

    const after = reduce(forged, { type: 'play', card: 'bill', target: 1 });

    expect(Math.abs(after.players[0].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  it('ストレスだま on a forged victim at the stress bound stays within it', () => {
    const state = armed('stressball', { stress: MAX_STAT_MAGNITUDE });

    const after = reduce(state, { type: 'play', card: 'stressball', target: 1 });

    expect(Math.abs(after.players[1].stats.stress)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  // The event path carries the same hazard, unclamped before this fix: a
  // forged player at the bound landing on any ordinary money event would
  // fold into the same rejected shape. Found rather than hard-coded, like
  // the interaction-event fixture above — a board rebalance may move the
  // event, but this test is about the reducer's clamp, not the content.
  const moneyGain = (() => {
    for (let square = 1; square <= ROULETTE_MAX; square++) {
      const tier = STAGES[0].board[square].tier;
      if (!tier) continue;
      const pool = STAGES[0].events[tier];
      const index = pool.findIndex((event) => (event.effects.money ?? 0) > 0);
      if (index !== -1) return { square, index, tier, pool };
    }
    return null;
  })();
  const moneyGainPoolLength = moneyGain
    ? moneyGain.pool.length + romancePool(0, moneyGain.tier, 'none').length
    : 1;
  const moneyGainDraw = moneyGain ? (moneyGain.index + 0.5) / moneyGainPoolLength : 0;

  it('ships a money-gain event within a spin of スタート, so the fixture exists', () => {
    expect(moneyGain).not.toBeNull();
  });

  it('a forged player at the money bound stays within it after landing a money event', () => {
    if (!moneyGain) throw new Error('no money-gain event in reach');
    const base = createLife(['あなた']);
    const atBound: LifeState = {
      ...base,
      players: base.players.map((p) => ({
        ...p,
        stats: { ...p.stats, money: MAX_STAT_MAGNITUDE },
      })),
    };

    const state = spin(atBound, moneyGain.square, moneyGainDraw);

    expect(Math.abs(state.players[0].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });
});

describe('stress downgrades the landed tier', () => {
  /** Player 0 pinned to the given stress; nothing else touched. */
  const withStress = (state: LifeState, stress: number): LifeState => ({
    ...state,
    players: state.players.map((p, i) => (i === 0 ? { ...p, stats: { ...p.stats, stress } } : p)),
  });

  const tierAt = (stage: number, square: number) => {
    const tier = STAGES[stage].board[square].tier;
    if (tier === null) throw new Error('fixture square deals no event');
    return tier;
  };

  it('at STRESS_LIMIT the square deals one tier down, and the log says so', () => {
    const tier = tierAt(0, 2);
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT), 2, 0.9);

    expect(next.last?.event).toBe(drawEvent(0, downgradeTier(tier), 0.9));
    expect(next.last?.tier).toBe(downgradeTier(tier));
  });

  // Draw 0.2, not 0.9: the merged pool appends 初めての恋人 behind great's
  // seven, and a high draw would land romance rather than the stage event
  // the assertion names. 0.2 indexes the same event in both pool lengths.
  it('below the limit the square deals its own tier', () => {
    const tier = tierAt(0, 2);
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT - 1), 2, 0.2);

    expect(next.last?.event).toBe(drawEvent(0, tier, 0.2));
    expect(next.last?.tier).toBe(tier);
  });

  // The stress that matters is the stress carried *onto* the square: an
  // event that itself pushes the player over the limit is dealt from the
  // square's own tier, and only the next landing pays for it.
  it('measures stress before the event applies, not after', () => {
    const tier = tierAt(0, 2);
    // 0.6 lands 'テストで学年1位' (+10 stress, enough to cross from 99) at
    // the same index whether the romance event rides behind the pool or not.
    const draw = 0.6;
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT - 1), 2, draw);

    expect(next.players[0].stats.stress).toBeGreaterThanOrEqual(STRESS_LIMIT);
    expect(next.last?.event).toBe(drawEvent(0, tier, draw));
  });

  it('terrible has nowhere lower to go', () => {
    const tier = tierAt(0, 6);
    expect(tier).toBe('terrible');

    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT), 6, 0.9);

    expect(next.last?.event).toBe(drawEvent(0, tier, 0.9));
    expect(next.last?.tier).toBe(tier);
  });

  it('downgrades a job pool the same way it downgrades a stage pool', () => {
    const hired = choose(throughStages(JOB_STAGE), 'freeter');
    const freeter = jobById('freeter');
    if (!freeter) throw new Error('freeter must exist');
    const tier = tierAt(JOB_STAGE, 2);
    const next = spin(withStress(hired, STRESS_LIMIT), 2, 0.9);

    expect(next.last?.event).toBe(drawJobEvent(freeter, downgradeTier(tier), 0.9));
  });

  // Firestore rejects undefined-valued keys: a landing that deals no event
  // must leave the key off entirely, not write tier: undefined.
  it('writes no tier at all on a square that deals nothing', () => {
    const next = spin(createLife(['あなた']), 6 * 4 + 100, 0.5); // clamped onto ゴール

    expect(next.last?.event).toBeNull();
    expect(next.last).not.toHaveProperty('tier');
  });
});

describe('romance', () => {
  // Stage 0 square 2 is great, so a single player's pool there is the six
  // stage events with 初めての恋人 appended — a draw near 1 reaches it.
  const inLove = (): LifeState => spin(createLife(['あなた']), 2, 0.99);

  it('deals the appended romance event and moves the heart', () => {
    const state = inLove();

    expect(state.last?.event?.label).toBe('初めての恋人');
    expect(state.players[0].partner).toBe('dating');
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, { beauty: 40, stress: -30 }));
  });

  // requires/sets/babies are pool bookkeeping, not something every client
  // needs shipped through Firestore on each turn.
  it('logs a romance event as label and effects alone', () => {
    expect(inLove().last?.event).toEqual({
      label: '初めての恋人',
      effects: { beauty: 40, stress: -30 },
    });
  });

  it('offers no romance the player does not qualify for', () => {
    // Square 8 is great too; a dating player's pool there is the bare six,
    // so the same high draw lands the last stage event instead.
    const state = spin(inLove(), 6, 0.99);

    expect(state.last?.event).toBe(drawEvent(0, 'great', 0.99));
    expect(state.players[0].partner).toBe('dating');
  });

  it('breaks a dating heart on a terrible square', () => {
    // Square 6 is terrible; the merged pool ends in 初恋やぶれる.
    const state = spin(inLove(), 4, 0.99);

    expect(state.last?.event?.label).toBe('初恋やぶれる');
    expect(state.players[0].partner).toBe('none');
  });

  it('treats a document from before romance existed as single', () => {
    const base = createLife(['あなた']);
    const legacy: LifeState = {
      ...base,
      players: base.players.map((p) => {
        const { partner: _partner, children: _children, ...rest } = p;
        return rest as unknown as typeof p;
      }),
    };

    const state = spin(legacy, 2, 0.99);
    expect(state.last?.event?.label).toBe('初めての恋人');
    expect(state.players[0].partner).toBe('dating');
  });

  /** One 社会人 (freeter) at the start square, with the heart pinned. */
  const socialite = (partner: Player['partner'], children = 0): LifeState => {
    const base = createLife(['あなた']);
    return {
      ...base,
      stage: JOB_STAGE,
      players: base.players.map((p) => ({
        ...p,
        job: 'freeter',
        graduated: true,
        partner,
        children,
      })),
    };
  };

  it('marries a dating 社会人 off a great square', () => {
    // 社会人 square 2 is great: freeter's three events plus プロポーズ.
    const state = spin(socialite('dating'), 2, 0.99);

    expect(state.last?.event?.label).toBe('プロポーズ成功、結婚！');
    expect(state.players[0].partner).toBe('married');
  });

  it('delivers a baby to a married 社会人, and counts it', () => {
    const state = spin(socialite('married', 1), 2, 0.99);

    expect(state.last?.event?.label).toBe('赤ちゃんが生まれる');
    expect(state.players[0].partner).toBe('married');
    expect(state.players[0].children).toBe(2);
  });

  it('keeps the merged pool inside the deterministic contract', () => {
    const start = socialite('dating');

    expect(spin(start, 2, 0.99)).toEqual(spin(start, 2, 0.99));
  });
});

describe('the buy action', () => {
  const buy = (state: LifeState, draw = 0): LifeState => reduce(state, { type: 'buy', draw });

  it('sells the drawn card, charges the stage price, and keeps the turn', () => {
    const state = buy(createLife(['あなた', 'あいて']), 0.99);

    expect(state.players[0].cards).toEqual([drawCard(0.99, 2).id]);
    expect(state.players[0].stats.money).toBe(START_STATS.money - buyPrice(0));
    expect(state.turn).toBe(0); // still the buyer's turn — they haven't thrown
  });

  it('mints a closed log naming the card, moving nobody', () => {
    const state = buy(createLife(['あなた']), 0);

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      bought: drawCard(0, 1).id,
      seq: state.seq,
    });
  });

  it('refuses a buyer who cannot pay', () => {
    const base = createLife(['あなた']);
    const broke: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, stats: { ...p.stats, money: buyPrice(0) - 1 } })),
    };

    expect(buy(broke)).toBe(broke);
    expect(canBuy(broke)).toBe(false);
  });

  it('refuses a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'boots', 'boots'] })),
    };

    expect(full.players[0].cards).toHaveLength(HAND_CAP);
    expect(buy(full)).toBe(full);
  });

  it('refuses a bad draw and a finished match', () => {
    const fresh = createLife(['あなた']);
    for (const draw of [-0.1, 1.1, Number.NaN]) {
      expect(reduce(fresh, { type: 'buy', draw })).toBe(fresh);
    }
    const done: LifeState = { ...fresh, finished: true };
    expect(buy(done)).toBe(done);
  });

  it('waits its turn behind 入試 and 就職', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);

    expect(mustExam(state)).toBe(true);
    expect(buy(state)).toBe(state);
    expect(canBuy(state)).toBe(false);
  });

  it('a spin log carries no bought key at all', () => {
    const landed = spin(createLife(['あなた']), 3, 0);

    expect(landed.last !== null && 'bought' in landed.last).toBe(false);
  });
});

describe('playing self cards', () => {
  /** A fresh two-player game with `hand` in player 0's hand. */
  const holding = (...hand: string[]): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };
  const play = (state: LifeState, card: string, extra?: { target?: number; face?: number }) =>
    reduce(state, { type: 'play', card, ...extra });

  it('スピードくつ banks +3 for the next spin and stacks', () => {
    const once = play(holding('boots', 'boots'), 'boots');
    expect(once.players[0].rollDelta).toBe(3);
    expect(once.players[0].cards).toEqual(['boots']);
    expect(once.turn).toBe(0); // playing does not pass the turn

    const twice = play(once, 'boots');
    expect(twice.players[0].rollDelta).toBe(6);
    expect(twice.players[0].cards).toEqual([]);
  });

  // A forged rollDelta sitting right at MAX_ROLL_DELTA is otherwise legal —
  // isRenderable accepts it — so playCard has to keep it renderable too:
  // an accepted state must stay one the reducer can advance. Without the
  // clamp, this +3 would mint a rollDelta past the bound and every client
  // would reject the successor forever after.
  it('スピードくつ clamps rather than overflow the rollDelta bound', () => {
    const state = holding('boots');
    const forged = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, rollDelta: MAX_ROLL_DELTA } : p)),
    };

    const after = play(forged, 'boots');

    expect(after.players[0].rollDelta).toBe(MAX_ROLL_DELTA);
    expect(Math.abs(after.players[0].rollDelta)).toBeLessThanOrEqual(MAX_ROLL_DELTA);
  });

  it('おまもり arms the shield', () => {
    const state = play(holding('charm'), 'charm');
    expect(state.players[0].shield).toBe(true);
    expect(state.players[0].cards).toEqual([]);
  });

  it('ねらいうち forces the chosen face', () => {
    const state = play(holding('aim'), 'aim', { face: 5 });
    expect(state.players[0].forcedRoll).toBe(5);
  });

  it('refuses ねらいうち without a real face', () => {
    for (const face of [undefined, 0, 7, 2.5, Number.NaN] as const) {
      const state = holding('aim');
      expect(play(state, 'aim', { face })).toBe(state);
    }
  });

  it('mints a closed log naming the card and what is left', () => {
    const state = play(holding('charm', 'boots'), 'charm');

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      card: { id: 'charm', left: 1 },
      seq: state.seq,
    });
  });

  it('refuses a card not in hand, and an unknown card', () => {
    const empty = holding();
    expect(play(empty, 'boots')).toBe(empty);
    const state = holding('boots');
    expect(play(state, 'ninja')).toBe(state);
  });

  it('removes one copy, not every copy', () => {
    const state = play(holding('boots', 'boots'), 'boots');
    expect(state.players[0].cards).toEqual(['boots']);
  });

  it('waits its turn behind 入試, and canPlay agrees', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const armed: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, cards: ['boots'] })),
    };

    expect(play(armed, 'boots')).toBe(armed);
    expect(canPlay(armed)).toBe(false);
    expect(canPlay(holding('boots'))).toBe(true);
    expect(canPlay(holding())).toBe(false);
  });
});

describe('playing attack cards', () => {
  const armed = (card: string): LifeState => {
    const base = createLife(['あなた', 'あいて', 'だれか']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: [card] } : p)),
    };
  };
  const play = (state: LifeState, card: string, target?: number) =>
    reduce(state, { type: 'play', card, target });

  it('いじわる forces the target to a 1', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.players[1].forcedRoll).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].cards).toEqual([]);
    expect(state.turn).toBe(0);
  });

  it('せいきゅう書 moves the stage price from target to player', () => {
    const state = play(armed('bill'), 'bill', 2);

    expect(state.players[0].stats.money).toBe(START_STATS.money + billAmount(0));
    expect(state.players[2].stats.money).toBe(START_STATS.money - billAmount(0));
    expect(state.players[1].stats.money).toBe(START_STATS.money);
  });

  it('ストレスだま lands stage-scaled stress on the target alone', () => {
    const state = play(armed('stressball'), 'stressball', 1);

    expect(state.players[1].stats.stress).toBe(stressAmount(0));
    expect(state.players[0].stats.stress).toBe(0);
  });

  it('names the victim in the log', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.last?.card).toEqual({ id: 'mischief', target: 1, left: 0 });
  });

  it('refuses a missing, self, or out-of-range target', () => {
    for (const target of [undefined, 0, 3, -1, 1.5] as const) {
      const state = armed('bill');
      expect(play(state, 'bill', target)).toBe(state);
    }
  });
});

// canUseCards already gates the UI on this in room.ts; these tests hold the
// reducer itself to the same rule, since that is what makes it authoritative
// — a stale or hand-built action reaches `reduce` directly, past the UI.
describe('card actions wait for an open event reveal', () => {
  /** The turn player given plenty of money and a card, so only the reveal
   * gate — not means — can block canBuy/canPlay. */
  const withMeans = (state: LifeState): LifeState => ({
    ...state,
    players: state.players.map((p, i) =>
      i === state.turn
        ? { ...p, stats: { ...p.stats, money: buyPrice(state.stage) + 50 }, cards: ['boots'] }
        : p,
    ),
  });

  /**
   * A real event log — not hand-built — opened by spinning onto a tiered
   * square, then walked forward to `step` with the same `advance` action the
   * popup itself sends.
   */
  const openAt = (step: 0 | 1 | 2): LifeState => {
    let state = withMeans(spin(createLife(['あなた', 'あいて']), 2, 0.1));
    if (state.last === null || state.last.event === null) {
      throw new Error('square 2 is expected to have an event');
    }
    for (let i = 0; i < step; i++) state = advance(state);
    return state;
  };

  it('refuses a buy while the reveal is open (step 0 or 1)', () => {
    for (const step of [0, 1] as const) {
      const state = openAt(step);
      expect(canBuy(state)).toBe(false);
      expect(reduce(state, { type: 'buy', draw: 0 })).toBe(state);
    }
  });

  it('refuses a play while the reveal is open (step 0 or 1)', () => {
    for (const step of [0, 1] as const) {
      const state = openAt(step);
      expect(canPlay(state)).toBe(false);
      expect(reduce(state, { type: 'play', card: 'boots' })).toBe(state);
    }
  });

  it('allows both once the reveal is closed (step 2), and canBuy/canPlay agree', () => {
    const state = openAt(2);
    expect(canBuy(state)).toBe(true);
    expect(canPlay(state)).toBe(true);

    const turn = state.turn;
    const bought = reduce(state, { type: 'buy', draw: 0 });
    expect(bought).not.toBe(state);
    expect(bought.players[turn].cards.length).toBe(state.players[turn].cards.length + 1);

    const played = reduce(state, { type: 'play', card: 'boots' });
    expect(played).not.toBe(state);
    expect(played.players[turn].rollDelta).toBe(3);
  });
});

describe('spins consuming card effects', () => {
  /** Player 0 with the given pending fields, fresh board. */
  const pending = (fields: Partial<Player>): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, ...fields } : p)),
    };
  };

  it('adds rollDelta to the throw and clears it', () => {
    const state = spin(pending({ rollDelta: 3 }), 2);

    expect(state.players[0].position).toBe(5);
    expect(state.players[0].rollDelta).toBe(0);
  });

  // The seam between おまもり and the stress downgrade, decided when the two
  // features met: the charm blocks the tier actually about to be dealt, not
  // the one the square advertises. A stressed landing on a good square deals
  // a bad event, and that is precisely the landing the charm was bought for
  // — reading `square.tier` instead would leave it inert here and spend it
  // on a bad square that stress had already soured to terrible.
  it('おまもり fires on a good square that stress has soured to bad', () => {
    const square = STAGES[0].board.findIndex((s, i) => i >= 1 && i <= 6 && s.tier === 'good');
    if (square === -1) throw new Error('no good square in reach');
    const state = spin(
      pending({ shield: true, stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      square,
      0.5,
    );

    expect(state.last?.shielded).toBe(true);
    expect(state.last?.event).toBeNull();
    expect(state.players[0].shield).toBe(false);
  });

  // The other direction of the same rule: great sours only to good, which is
  // not what the charm blocks, so it stays armed for a landing that needs it.
  it('おまもり stays armed when stress only sours great to good', () => {
    const square = STAGES[0].board.findIndex((s, i) => i >= 1 && i <= 6 && s.tier === 'great');
    if (square === -1) throw new Error('no great square in reach');
    const state = spin(
      pending({ shield: true, stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      square,
      0,
    );

    expect(state.last?.event).not.toBeNull();
    expect(state.players[0].shield).toBe(true);
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });

  // Regression for the P1 crash: a malformed document can carry a fractional
  // rollDelta straight past Firestore rules (they cannot inspect individual
  // player fields). Before rollDeltaOf required an integer, this fed
  // `Math.max(1, action.roll + rollDeltaOf(player))` a fractional roll, which
  // made `to` fractional and `STAGES[stage].board[to]` undefined — a throw
  // inside the reducer's own spin path. With the fix, the fractional value
  // reads as 0 and the spin behaves exactly as if rollDelta were absent.
  it('a fractional rollDelta off a malformed document reads as 0 and does not throw', () => {
    const state = pending({ rollDelta: 0.5 });

    expect(() => spin(state, 2)).not.toThrow();
    const after = spin(state, 2);
    expect(after.players[0].position).toBe(2);
    expect(after.players[0].rollDelta).toBe(0);
  });

  // The forced face replaces the *thrown* face only; a pending rollDelta is
  // added on top of it rather than discarded — see the composing describe below.
  it('a forced roll wins over the thrown face, then clears', () => {
    const state = spin(pending({ forcedRoll: 1 }), 6);

    expect(state.players[0].position).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('records the effective roll in the log, so the die animates what happened', () => {
    const state = spin(pending({ forcedRoll: 1 }), 6);

    expect(state.last?.roll).toBe(1);
    expect(state.last?.to).toBe(1);
  });

  it('おまもり eats the event on a bad square and is consumed', () => {
    // Find a bad-or-terrible square within one enhanced spin of スタート.
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'bad' || s.tier === 'terrible'),
    );
    if (square === -1) throw new Error('no bad square in reach');

    const state = spin(pending({ shield: true }), square, 0.5);

    expect(state.players[0].shield).toBe(false);
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.last?.event).toBeNull();
    expect(state.last?.shielded).toBe(true);
    expect(state.last?.step).toBe(2);
  });

  it('おまもり ignores good squares and stays armed', () => {
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'good' || s.tier === 'great'),
    );
    if (square === -1) throw new Error('no good square in reach');

    const state = spin(pending({ shield: true }), square, 0);

    expect(state.players[0].shield).toBe(true);
    expect(state.last?.event).not.toBeNull();
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });
});

// 給料マス pay on pass, not on landing: the salary fires for every payday
// index the walk crosses, so a job's earnings accumulate across the stage
// rather than waiting on an exact roll. Only 社会人 has them, and only a
// chosen job names an amount.
describe('給料マス', () => {
  const paydays = (stage: number): number[] =>
    STAGES[stage].board.flatMap((square, index) => (square.payday === true ? [index] : []));

  /** A 社会人 table with `job`, parked at `position`, stress pinned to zero. */
  const working = (job: string | null, position: number): LifeState => {
    const base = createLife(['あなた']);
    return {
      ...base,
      stage: JOB_STAGE,
      players: base.players.map((p) => ({ ...p, job, position, stats: { ...START_STATS } })),
    };
  };

  const salaryOf = (id: string): number => {
    const job = jobById(id);
    if (job === null) throw new Error(`no such job: ${id}`);
    return job.salary;
  };

  it('pays when the walk passes over a payday without landing on it', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 2);

    expect(state.last?.to).toBe(first + 1);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  it('pays when the walk lands exactly on a payday', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 1);

    expect(state.last?.to).toBe(first);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  // The square the walk *starts* on has already been paid for, on the turn
  // that reached it: the window is (from, to], half-open at the bottom.
  it('does not pay again for the payday it is standing on', () => {
    const [first, second] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first)), second - first - 1);

    expect(state.last?.paid).toBeUndefined();
  });

  it('pays once per payday crossed when one roll clears two', () => {
    const [first, second] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), second - first + 1);

    expect(state.last?.to).toBe(second);
    expect(state.last?.paid).toBe(salaryOf('doctor') * 2);
  });

  // The walk is clamped at ゴール, so a big roll stops short of where it aimed
  // — but every payday it actually crossed still pays.
  it('pays for the paydays crossed even when the roll is clamped at ゴール', () => {
    const last = paydays(JOB_STAGE)[paydays(JOB_STAGE).length - 1];
    const state = spin(calm(working('doctor', last - 1)), MAX_ROLL_DELTA);

    expect(state.last?.to).toBe(GOAL_INDEX);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  it('pays each job its own salary', () => {
    const [first] = paydays(JOB_STAGE);
    const rich = spin(calm(working('president', first - 1)), 1);
    const poor = spin(calm(working('freeter', first - 1)), 1);

    expect(rich.last?.paid).toBe(salaryOf('president'));
    expect(poor.last?.paid).toBe(salaryOf('freeter'));
    expect(salaryOf('president')).toBeGreaterThan(salaryOf('freeter'));
  });

  // The salary lands before the square's own event, so a terrible landing
  // eats into fresh pay rather than the pay softening a debt already taken.
  it('applies the salary before the landing event', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 2);
    const event = state.last?.event;
    if (!event) throw new Error('expected the landing to deal an event');

    expect(state.players[0].stats.money).toBe(
      applyEffects(applyEffects(START_STATS, { money: salaryOf('doctor') }), event.effects).money,
    );
  });

  // A payday is a salary, not an event: the popup belongs to whatever the
  // walk landed on, and the splash carries the money on its own.
  it('leaves the landing square to deal its own event', () => {
    const [first] = paydays(JOB_STAGE);
    const landed = STAGES[JOB_STAGE].board[first + 1];
    const state = spin(calm(working('doctor', first - 1)), 2);

    expect(landed.tier).not.toBeNull();
    expect(state.last?.event).not.toBeNull();
  });

  it('pays nothing to a player at 社会人 with no job', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working(null, first - 1)), 2);

    expect(state.last?.paid).toBeUndefined();
  });

  it('mints no paid field on a walk that crosses no payday', () => {
    const state = spin(calm(working('doctor', 0)), 1);

    expect(state.last !== null && 'paid' in state.last).toBe(false);
  });

  // The mechanic is 社会人's alone: the school boards carry no payday at all,
  // so a student can never be paid however far they walk.
  it('puts payday squares on 社会人 and nowhere else', () => {
    expect(paydays(JOB_STAGE).length).toBeGreaterThan(0);
    for (let stage = 0; stage < STAGES.length; stage++) {
      if (stage !== JOB_STAGE) expect(paydays(stage)).toEqual([]);
    }
  });
});

describe('カードマス', () => {
  const cardSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.card === true);

  it('deals the drawn card and no event', () => {
    const square = cardSquare();
    const state = spin(createLife(['あなた']), square, 0.99);

    // Solo table: dealt from the solo (self-only) deck — see the deadlock
    // fix in Part 1 — so this draw lands on 'aim', not the full deck's
    // stressball at the same draw value.
    expect(state.players[0].cards).toEqual([drawCard(0.99, 1).id]);
    expect(state.players[0].stats).toEqual(START_STATS); // free, unlike buying
    expect(state.last?.event).toBeNull();
    expect(state.last?.bought).toBe(drawCard(0.99, 1).id);
    expect(state.last?.step).toBe(2);
  });

  it('deals nothing over a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, cardSquare(), 0.5);

    expect(state.players[0].cards).toEqual(['boots', 'charm', 'aim']);
    expect(state.last !== null && 'bought' in state.last).toBe(false);
  });

  // The rule is that a full hand walks away with nothing; the bug was that
  // the log said nothing either, so the landing was indistinguishable from a
  // dead square on every client. `handFull` is what the splash reads.
  it('marks the log handFull so the landing announces itself', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, cardSquare(), 0.5);

    expect(state.last?.handFull).toBe(true);
    // Still no event to pop: the marker replaces the silence, not the rule.
    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
  });

  it('carries no handFull key when the card was actually dealt', () => {
    const state = spin(createLife(['あなた']), cardSquare(), 0.99);

    expect(state.last !== null && 'handFull' in state.last).toBe(false);
  });

  // Every other square: the key is absent, not false — Firestore rejects
  // undefined and the log is written verbatim.
  it('carries no handFull key on an ordinary landing', () => {
    const ordinary = STAGES[0].board.findIndex(
      (square) => square.card !== true && square.tier !== null,
    );
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, ordinary, 0.5);

    expect(state.last !== null && 'handFull' in state.last).toBe(false);
  });
});

// ハートマス deal romance off no tier of their own: every event the player's
// standing qualifies for, drawn from one pool. What makes it a gamble is that
// the good and the bad share that pool — but only once the player has
// something to lose.
describe('ハートマス', () => {
  const heartSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.heart === true);

  /** A player parked one square short of `to`, so a roll of 1 lands them on it. */
  const waitingAt = (state: LifeState, to: number, patch: Partial<Player> = {}): LifeState => ({
    ...state,
    players: state.players.map((p, i) => (i === 0 ? { ...p, position: to - 1, ...patch } : p)),
  });

  it('brings a single player a 恋人 and leaves them dating', () => {
    const square = heartSquare();
    const state = spin(createLife(['あなた']), square, 0);

    const [dealt] = heartPool(0, 'none');
    expect(state.last?.event?.label).toBe(dealt.event.label);
    expect(state.last?.tier).toBe(dealt.tier);
    expect(state.players[0].partner).toBe('dating');
    expect(state.last?.step).toBe(0); // an event popup, unlike カードマス
  });

  // The gamble proper: the same square, the same standing, two draws — one
  // marries them, the other leaves them single again.
  it('lets the last stage both marry and dump a dating player', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'dating' as const,
        job: 'office',
      })),
    };
    const pool = heartPool(last, 'dating');
    const wedding = pool.findIndex(({ event }) => event.sets === 'married');
    const breakup = pool.findIndex(({ event }) => event.sets === 'none');

    const married = spin(waitingAt(base, square), 1, wedding / pool.length);
    const dumped = spin(waitingAt(base, square), 1, breakup / pool.length);

    expect(married.players[0].partner).toBe('married');
    expect(dumped.players[0].partner).toBe('none');
    // The popup colours by where the event came from, not by the square.
    expect(dumped.last?.tier).toBe(pool[breakup].tier);
  });

  it('delivers a married player a baby', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'married' as const,
        job: 'office',
      })),
    };

    const state = spin(waitingAt(base, square), 1, 0);

    expect(state.players[0].children).toBe(1);
    expect(state.players[0].partner).toBe('married');
  });

  // Married before 社会人 is unreachable by play — no earlier stage deals a
  // wedding — but a forged document can hold it, and an empty pool must land
  // like an endpoint rather than index off the end of one.
  it('deals nothing when the standing qualifies for no romance', () => {
    const base = createLife(['あなた']);
    const married: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, partner: 'married' as const })),
    };
    expect(heartPool(0, 'married')).toEqual([]);

    const state = spin(married, heartSquare(), 0.99);

    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2); // no popup to pace
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.players[0].partner).toBe('married');
  });

  // おまもり buys protection from an unlucky *square*; a ハートマス is not one
  // — it promises a gamble and has no tier to block. So the charm neither
  // fires nor is spent, and survives to eat the bad landing it was bought for.
  it('leaves おまもり armed and unfired, even on a heartbreak', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const pool = heartPool(last, 'dating');
    const breakup = pool.findIndex(({ event }) => event.sets === 'none');
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'dating' as const,
        job: 'office',
        shield: true,
      })),
    };

    const state = spin(waitingAt(base, square), 1, breakup / pool.length);

    expect(state.players[0].partner).toBe('none');
    expect(state.players[0].shield).toBe(true);
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });

  // Stress sours a tier; a ハートマス has none to sour. The gamble it promises
  // is the gamble it deals, however badly the run is going.
  it('deals the same pool to a stressed player', () => {
    const square = heartSquare();
    const base = createLife(['あなた']);
    const calm = spin(base, square, 0);
    const stressed = spin(
      waitingAt(base, square, { stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      1,
      0,
    );

    expect(stressed.last?.event?.label).toBe(calm.last?.event?.label);
    expect(stressed.last?.tier).toBe(calm.last?.tier);
  });

  it('never deals a card', () => {
    const state = spin(createLife(['あなた']), heartSquare(), 0.99);

    expect(state.players[0].cards).toEqual([]);
    expect(state.last !== null && 'bought' in state.last).toBe(false);
  });
});

// The P2 fix: a solo match (legal — the lobby starts with one claimed seat)
// must never deal an attack card, since playCard's attack branch can never
// find a legal target and targetOptions offers nobody. Without this, a
// uniform draw over all six cards eventually fills the 3-card hand with
// attacks, and the card system deadlocks for the rest of the run.
describe('solo tables never draw attack cards (P2 deadlock fix)', () => {
  const draws = Array.from({ length: 25 }, (_, i) => i / 25); // sweeps [0, 1)
  const attackIds = new Set(CARDS.filter((c) => c.kind === 'attack').map((c) => c.id));
  const cardSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.card === true);

  it('a solo buyer never receives an attack card, across the draw range', () => {
    for (const draw of draws) {
      const state = reduce(createLife(['あなた']), { type: 'buy', draw });
      const dealt = state.players[0].cards[0];
      expect(dealt).toBeDefined();
      expect(attackIds.has(dealt)).toBe(false);
    }
  });

  it('a solo player landing on カードマス never receives an attack card, across the draw range', () => {
    const square = cardSquare();
    for (const draw of draws) {
      const state = spin(createLife(['あなた']), square, draw);
      const dealt = state.players[0].cards[0];
      expect(dealt).toBeDefined();
      expect(attackIds.has(dealt)).toBe(false);
    }
  });

  it('a 2-player match can still receive attack cards, across the draw range', () => {
    const bought = draws.map(
      (draw) => reduce(createLife(['あなた', 'あいて']), { type: 'buy', draw }).players[0].cards[0],
    );
    const square = cardSquare();
    const dealt = draws.map(
      (draw) => spin(createLife(['あなた', 'あいて']), square, draw).players[0].cards[0],
    );
    expect([...bought, ...dealt].some((id) => attackIds.has(id))).toBe(true);
  });
});

describe('canPlay requires an actually-playable card (P2 deadlock fix)', () => {
  const withCards = (names: string[], hand: string[]): LifeState => {
    const base = createLife(names);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };

  it('is false for a solo player holding only attack cards', () => {
    expect(canPlay(withCards(['あなた'], ['mischief']))).toBe(false);
    expect(canPlay(withCards(['あなた'], ['bill', 'stressball']))).toBe(false);
  });

  it('is true for a solo player once a self card joins the hand', () => {
    expect(canPlay(withCards(['あなた'], ['mischief', 'boots']))).toBe(true);
  });

  it('is still true for a 2-player holder of an attack card', () => {
    expect(canPlay(withCards(['あなた', 'あいて'], ['mischief']))).toBe(true);
  });

  it('skips unknown hand entries rather than counting them as playable', () => {
    expect(canPlay(withCards(['あなた'], ['ninja', 'mischief']))).toBe(false);
  });

  // The end-to-end deadlock: a legacy solo document — written before this
  // fix, or by an old bundle still cached in a client — can already hold a
  // hand of nothing but attack cards. canPlay must not light up カード over
  // it, since every つかう in it is inert.
  it('closes the deadlock: a legacy all-attack solo hand cannot be played', () => {
    const state = withCards(['あなた'], ['mischief', 'bill', 'stressball']);
    expect(canPlay(state)).toBe(false);
  });

  // And per Part 1, a solo player can no longer *reach* that hand by
  // drawing — the sweep above already proves it; this pins the specific
  // legacy hand as unreachable going forward.
  it('and per Part 1, a solo player cannot reach that hand by drawing', () => {
    for (let i = 0; i < 20; i++) {
      const draw = i / 20;
      expect(cardById(drawCard(draw, 1).id)?.kind).toBe('self');
    }
  });
});

describe('a forced face composes with a pending スピードくつ bonus', () => {
  /** Player 0 with the given pending fields, fresh board. */
  const pending = (fields: Partial<Player>): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, ...fields } : p)),
    };
  };

  // The rule the two modifiers now share: the forced face replaces the
  // *thrown* face, and rollDelta is added on top of whichever face won. Before
  // this, `forced ?? ...` short-circuited rollDelta entirely, so a スピードくつ
  // played under a pending いじわる was consumed and moved the player 1 anyway.
  it('adds rollDelta on top of the forced face, and clears both', () => {
    const state = spin(pending({ forcedRoll: 1, rollDelta: 3 }), 6);

    expect(state.last?.roll).toBe(4);
    expect(state.players[0].position).toBe(4);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].rollDelta).toBe(0);
  });

  // The end-to-end case from the report: いじわる pins the victim to a 1, and
  // the スピードくつ they answer with is worth its +3 rather than vanishing.
  it('lets スピードくつ answer an いじわる instead of being consumed for nothing', () => {
    const table = pending({ cards: ['boots'] });
    const hit = reduce(
      {
        ...table,
        turn: 1,
        players: table.players.map((p, i) => (i === 1 ? { ...p, cards: ['mischief'] } : p)),
      },
      { type: 'play', card: 'mischief', target: 0 },
    );
    expect(hit.players[0].forcedRoll).toBe(1);

    const boots = reduce({ ...hit, turn: 0 }, { type: 'play', card: 'boots' });
    const state = spin(boots, 4);

    expect(state.last?.roll).toBe(4);
    expect(state.players[0].position).toBe(4);
  });

  // The other order from the report: ねらいうち after スピードくつ keeps the
  // bonus rather than silently discarding it.
  it('keeps the スピードくつ bonus when ねらいうち picks the face afterwards', () => {
    const boots = reduce(pending({ cards: ['boots', 'aim'] }), { type: 'play', card: 'boots' });
    const aim = reduce(boots, { type: 'play', card: 'aim', face: 6 });
    const state = spin(aim, 3);

    expect(state.last?.roll).toBe(9);
  });

  // A forged negative delta off the network must not compose a face below 1 —
  // the same floor the thrown-face path has always had, for the same reason:
  // `board[to]` has to stay a real square.
  it('never composes a face below 1', () => {
    const state = spin(pending({ forcedRoll: 1, rollDelta: -5 }), 6);

    expect(state.last?.roll).toBe(1);
    expect(state.players[0].position).toBe(1);
  });
});

describe('refusing a card play that would change nothing', () => {
  /** Player 0 holding `hand`, with any pending modifiers already set. */
  const armed = (hand: string[], fields: Partial<Player> = {}): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand, ...fields } : p)),
    };
  };
  const play = (state: LifeState, card: string, extra?: { face?: number }) =>
    reduce(state, { type: 'play', card, ...extra });

  // `shield` is a boolean, so a second おまもり had nothing left to arm: the
  // card left the hand, minted a log and a splash, and bought no second charge.
  it('refuses a second おまもり and leaves the card in hand', () => {
    const state = armed(['charm', 'charm'], { shield: true });

    expect(play(state, 'charm')).toBe(state);
    expect(state.players[0].cards).toEqual(['charm', 'charm']);
  });

  it('accepts おまもり while no shield is armed', () => {
    const state = play(armed(['charm']), 'charm');

    expect(state.players[0].shield).toBe(true);
    expect(state.players[0].cards).toEqual([]);
  });

  // The same class of inert play, reachable straight off an いじわる: naming
  // the face that is already forced moves nothing.
  it('refuses ねらいうち at the face already forced', () => {
    const state = armed(['aim'], { forcedRoll: 1 });

    expect(play(state, 'aim', { face: 1 })).toBe(state);
  });

  it('accepts ねらいうち at a different face than the one forced', () => {
    const state = play(armed(['aim'], { forcedRoll: 1 }), 'aim', { face: 6 });

    expect(state.players[0].forcedRoll).toBe(6);
    expect(state.players[0].cards).toEqual([]);
  });

  // スピードくつ is never inert now that the two modifiers compose — the
  // refusal must not reach it.
  it('still accepts スピードくつ under a pending forced roll', () => {
    const state = play(armed(['boots'], { forcedRoll: 1 }), 'boots');

    expect(state.players[0].rollDelta).toBe(3);
    expect(state.players[0].cards).toEqual([]);
  });

  // canPlay's existing promise — カード never lights up over a hand where
  // every つかう is inert — extended to the modifier that makes it inert.
  it('canPlay is false when the only card in hand is an inert one', () => {
    expect(canPlay(armed(['charm'], { shield: true }))).toBe(false);
  });

  it('canPlay is still true when a live card sits beside the inert one', () => {
    expect(canPlay(armed(['charm', 'boots'], { shield: true }))).toBe(true);
  });
});
