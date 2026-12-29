import {
  createLife,
  drawEvent,
  drawJobEvent,
  examRequiredRoll,
  JOB_STAGE,
  jobById,
  type LifeState,
  mustChoose,
  mustExam,
  reduce,
  STAGES,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { calm, choose, spin } from './support/lifeStateFixtures';
import { parsedPlayer } from './support/roomFixtures';

describe('a failed 大学受験', () => {
  const FAILING_SMART = 80;

  const rejected = (): LifeState => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const pinned: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, stats: { ...p.stats, smart: FAILING_SMART } })),
    };
    return reduce(pinned, { type: 'exam', roll: examRequiredRoll(FAILING_SMART) - 1 });
  };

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

  it('keeps the job into 社会人, where 就職 no longer asks', () => {
    let state = working();
    while (state.stage === UNIVERSITY_STAGE) state = spin(state, 6);

    expect(state.stage).toBe(JOB_STAGE);
    expect(state.players[0].job).toBe('freeter');
    expect(mustChoose(state)).toBe(false);
  });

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

  it('passes the turn on, and holds the table on whoever owes something', () => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    state = {
      ...state,
      players: state.players.map((p) => ({ ...p, stats: { ...p.stats, smart: FAILING_SMART } })),
    };

    state = reduce(state, { type: 'exam', roll: examRequiredRoll(FAILING_SMART) - 1 });
    expect(state.turn).toBe(1);
    expect(mustExam(state)).toBe(true);
    expect(mustChoose(state)).toBe(false);

    state = reduce(state, { type: 'exam', roll: 6 });
    expect(state.players[1].graduated).toBe(true);
    expect(state.turn).toBe(0);
    expect(mustChoose(state)).toBe(true);
  });
});

describe('mustExam', () => {
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0, nameDraw: 0 });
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

  it('asks a player whose flag was never written', () => {
    const state = atUniversity();
    const legacy: LifeState = {
      ...state,
      players: state.players.map(({ graduated: _drop, ...rest }) => parsedPlayer(rest)),
    };

    expect(mustExam(legacy)).toBe(true);
  });
});

describe('the exam action', () => {
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0, nameDraw: 0 });
    }
    return state;
  };

  it('blocks a spin until it is answered', () => {
    const state = atUniversity();
    expect(reduce(state, { type: 'spin', roll: 3, draw: 0, nameDraw: 0 })).toBe(state);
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
