import {
  createLife,
  drawEvent,
  drawJobEvent,
  JOB_STAGE,
  jobById,
  type LifeState,
  mustChoose,
  STAGES,
  START_STATS,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { knownJob } from './support/lifeBuilders';
import { calm, choose, enrolled, spin, throughStages } from './support/lifeStateFixtures';
import { parsedPlayer } from './support/roomFixtures';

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
    expect(spin(state, 3)).toBe(state);
    state = choose(state, 'freeter');
    expect(state.turn).toBe(1);
    expect(spin(state, 3)).toBe(state);
    state = choose(state, 'freeter');
    expect(state.turn).toBe(0);
    expect(spin(state, 3)).not.toBe(state);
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

  it('a spin log carries no job key at all', () => {
    const landed = spin(createLife(['あなた']), 3, 0.5);

    expect(landed.last !== null && 'job' in landed.last).toBe(false);
  });
});

describe('mustChoose', () => {
  it('is false through school, true at 社会人 until the turn player chose', () => {
    expect(mustChoose(createLife(['あなた']))).toBe(false);

    const atJobStage = throughStages(JOB_STAGE);
    expect(mustChoose(atJobStage)).toBe(true);
    expect(mustChoose(choose(atJobStage, 'freeter'))).toBe(false);
  });

  it('reads an absent job as unchosen', () => {
    const atJobStage = throughStages(JOB_STAGE);
    const legacy: LifeState = {
      ...atJobStage,
      players: atJobStage.players.map(({ job: _job, ...rest }) => parsedPlayer(rest)),
    };

    expect(mustChoose(legacy)).toBe(true);
    expect(spin(legacy, 2, 0.9)).toBe(legacy);
  });

  it('is false once the match is finished', () => {
    expect(mustChoose({ ...throughStages(JOB_STAGE), finished: true })).toBe(false);
  });
});

describe('a job carried into 大学 by an out-of-date client', () => {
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
    expect(next.last?.event).not.toBe(drawJobEvent(knownJob('doctor'), tier, 0.5));
  });

  it('is cleared on the way into 社会人, so 就職 still asks', () => {
    let state = enrolled(atUniversityHoldingAJob());
    while (state.stage === UNIVERSITY_STAGE) state = spin(state, 6);

    expect(state.stage).toBe(JOB_STAGE);
    expect(state.players[0].job).toBeNull();
    expect(mustChoose(state)).toBe(true);
  });
});
