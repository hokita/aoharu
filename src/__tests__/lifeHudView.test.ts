import {
  CHOOSING_SUFFIX,
  EXAM_SUFFIX,
  JOB_STAGE,
  jobById,
  type RevealStep,
  STAGE_NAMES,
  STALLED_SUFFIX,
  STRESS_LIMIT,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  STATUS_HINT,
  STRESS_HINT,
  stageTitle,
  statCardView,
  turnBanner,
} from '../ui/life/hud/hudView';
import { TYPE } from '../ui/typeScale';
import { player, stateOf } from './support/lifeBuilders';

const table = () => stateOf(player('ひろ'), player('さくら'));
const banner = (over: Partial<Parameters<typeof turnBanner>[0]> = {}) =>
  turnBanner({ state: table(), me: 0, stalled: false, waitingOn: 0, ...over });

const revealing = (step: RevealStep) => ({
  ...table(),
  turn: 1,
  last: { player: 0, roll: 3, from: 0, to: 3, event: null, advancedFrom: null, step },
});

describe('turnBanner', () => {
  it('keeps naming the roller while their move is still being revealed', () => {
    expect(banner({ state: revealing(0), me: 0 })).toEqual({
      text: 'あなたのばん',
      size: TYPE.label,
      player: 0,
    });
    expect(banner({ state: revealing(0), me: 1 })).toEqual({
      text: 'ひろ のばん',
      size: TYPE.label,
      player: 0,
    });
  });

  it('hands the banner to the next player once the reveal settles', () => {
    expect(banner({ state: revealing(2), me: 1 })).toEqual({
      text: 'あなたのばん',
      size: TYPE.label,
      player: 1,
    });
  });

  it('tells you it is your turn, in the large size', () => {
    expect(banner()).toEqual({ text: 'あなたのばん', size: TYPE.label, player: 0 });
  });

  it('names whoever else is up', () => {
    expect(banner({ me: 1 })).toEqual({ text: 'ひろ のばん', size: TYPE.label, player: 0 });
  });

  it('labels a spectator’s view かんせん中', () => {
    expect(banner({ me: null })).toEqual({ text: 'かんせん中', size: TYPE.label, player: 0 });
  });

  it('names the player the table is stalled on, in their colour, for players and spectators', () => {
    const stalled = { text: `さくら${STALLED_SUFFIX}`, size: TYPE.caption, player: 1 };

    expect(banner({ stalled: true, waitingOn: 1 })).toEqual(stalled);
    expect(banner({ me: null, stalled: true, waitingOn: 1 })).toEqual(stalled);
  });

  it('says someone else is sitting the exam at university', () => {
    const state = { ...table(), stage: UNIVERSITY_STAGE };

    expect(banner({ state, me: 1 })).toEqual({
      text: `ひろ${EXAM_SUFFIX}`,
      size: TYPE.caption,
      player: 0,
    });
    expect(banner({ state, me: 0 }).text).toBe('あなたのばん');
  });

  it('says someone else is choosing a job', () => {
    const state = { ...table(), stage: JOB_STAGE };

    expect(banner({ state, me: 1 })).toEqual({
      text: `ひろ${CHOOSING_SUFFIX}`,
      size: TYPE.caption,
      player: 0,
    });
  });

  it('drops the exam line once the game is over', () => {
    const state = { ...table(), stage: UNIVERSITY_STAGE, finished: true };

    expect(banner({ state, me: 1 }).text).toBe('ひろ のばん');
  });
});

describe('stageTitle', () => {
  it('is the stage name, followed by your job once you have one', () => {
    const state = table();
    expect(stageTitle(state, 0)).toBe(STAGE_NAMES[0]);

    state.players[0].job = 'doctor';
    state.stage = JOB_STAGE;
    expect(stageTitle(state, 0)).toBe(`${STAGE_NAMES[JOB_STAGE]}・${jobById('doctor')?.label}`);
    expect(stageTitle(state, null)).toBe(STAGE_NAMES[JOB_STAGE]);
  });
});

describe('statCardView', () => {
  const stressed = (stress: number) => {
    const state = table();
    state.players[1] = { ...state.players[1], stats: { ...state.players[1].stats, stress } };
    return state;
  };

  it('shows your own stats', () => {
    expect(statCardView(stressed(30), 1).stats.stress).toBe(30);
  });

  it('shows the last mover’s stats to a spectator, else whoever is up', () => {
    const state = stressed(30);
    expect(statCardView(state, null).stats).toBe(state.players[0].stats);
  });

  it('fills the stress bar in proportion and warns at the limit', () => {
    expect(statCardView(stressed(STRESS_LIMIT / 2), 1)).toMatchObject({
      stressRatio: 0.5,
      overLimit: false,
    });
    expect(statCardView(stressed(STRESS_LIMIT * 2), 1)).toMatchObject({
      stressRatio: 1,
      overLimit: true,
    });
    expect(statCardView(stressed(-5), 1).stressRatio).toBe(0);
  });

  it('offers everyone’s status in words that name the action', () => {
    expect(statCardView(stressed(0), 1).hint).toBe('みんなのステータスをみる');
  });

  it('tells you why to rest on your turn once your stress reaches the limit', () => {
    const mine = { ...stressed(STRESS_LIMIT), turn: 1 };

    expect(statCardView(mine, 1).hint).toBe(STRESS_HINT);
    expect(statCardView({ ...mine, turn: 0 }, 1).hint).toBe(STATUS_HINT);
    expect(statCardView({ ...mine, finished: true }, 1).hint).toBe(STATUS_HINT);
    expect(statCardView(mine, null).hint).toBe(STATUS_HINT);
    expect(statCardView({ ...stressed(STRESS_LIMIT - 1), turn: 1 }, 1).hint).toBe(STATUS_HINT);
  });
});
