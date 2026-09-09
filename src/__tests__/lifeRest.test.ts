import { describe, expect, it } from 'vitest';

import { REST_STRESS_MIN, restRelief, STAGES, STRESS_LIMIT } from '../core/life/board';
import { UNIVERSITY_STAGE } from '../core/life/exam';
import { JOB_STAGE } from '../core/life/jobs';
import { canRest, createLife, type LifeState, reduce } from '../core/life/state';

/** A two-player match, which is what a passed turn needs to be visible. */
function match(): LifeState {
  return createLife(['あなた', 'ともだち']);
}

/** `state` with the turn player's stress pinned, leaving everyone else's alone. */
function stressed(state: LifeState, stress: number): LifeState {
  return {
    ...state,
    players: state.players.map((p, i) =>
      i === state.turn ? { ...p, stats: { ...p.stats, stress } } : p,
    ),
  };
}

function rest(state: LifeState): LifeState {
  return reduce(state, { type: 'rest' });
}

/**
 * `state` with the previous turn's event popup still open — the window every
 * other pre-spin write (カード, ショップ) is held out of too.
 */
function popupOpen(state: LifeState): LifeState {
  return {
    ...state,
    last: {
      player: 0,
      roll: 1,
      from: 0,
      to: 1,
      event: { label: 'なにかあった', effects: { stress: 10 } },
      advancedFrom: null,
      step: 0,
      seq: 1,
    },
  };
}

describe('restRelief', () => {
  it('grows with the stage, so a rest stays worth a turn late on', () => {
    const reliefs = STAGES.map((_, stage) => restRelief(stage));

    expect(reliefs).toEqual([60, 120, 180, 240, 300]);
  });

  it('always clears more than the threshold that offers it', () => {
    for (let stage = 0; stage < STAGES.length; stage++) {
      expect(restRelief(stage)).toBeGreaterThan(REST_STRESS_MIN);
    }
  });
});

describe('REST_STRESS_MIN', () => {
  // Half the luck-downgrade bar: やすむ shows up while stress is on its way
  // there, not only once the damage is already being dealt.
  it('sits halfway to the luck-downgrade limit', () => {
    expect(REST_STRESS_MIN).toBe(STRESS_LIMIT / 2);
  });
});

describe('canRest', () => {
  it('offers the rest once stress reaches the threshold', () => {
    expect(canRest(stressed(match(), REST_STRESS_MIN))).toBe(true);
  });

  it('holds it back below the threshold', () => {
    expect(canRest(stressed(match(), REST_STRESS_MIN - 1))).toBe(false);
  });

  it('holds it back while the previous event popup is open', () => {
    expect(canRest(popupOpen(stressed(match(), 90)))).toBe(false);
  });

  it('holds it back while 就職 is waiting on a choice', () => {
    const state = { ...stressed(match(), 90), stage: JOB_STAGE };

    expect(canRest(state)).toBe(false);
  });

  it('holds it back while 入試 is waiting on a throw', () => {
    const state = { ...stressed(match(), 90), stage: UNIVERSITY_STAGE };

    expect(canRest(state)).toBe(false);
  });

  it('holds it back once the match is finished', () => {
    expect(canRest({ ...stressed(match(), 90), finished: true })).toBe(false);
  });
});

describe('reduce: rest', () => {
  it("drops the turn player's stress by the stage's relief", () => {
    const next = rest(stressed(match(), 90));

    expect(next.players[0].stats.stress).toBe(90 - restRelief(0));
  });

  // score() subtracts stress, so an unfloored rest would mint points rather
  // than undo damage.
  it('never rests stress below zero', () => {
    const next = rest(stressed(match(), REST_STRESS_MIN));

    expect(next.players[0].stats.stress).toBe(0);
  });

  it('leaves the rest of the resting player alone', () => {
    const before = stressed(match(), 90);
    const next = rest(before);

    expect(next.players[0].position).toBe(before.players[0].position);
    expect(next.players[0].goal).toBe(false);
    expect(next.players[0].stats.money).toBe(before.players[0].stats.money);
  });

  it('leaves the other players alone', () => {
    const before = stressed(match(), 90);
    const next = rest(before);

    expect(next.players[1]).toEqual(before.players[1]);
  });

  it('passes the turn', () => {
    expect(rest(stressed(match(), 90)).turn).toBe(1);
  });

  it('mints a closed log naming the relief, and stamps the sequence', () => {
    const next = rest(stressed(match(), 90));

    expect(next.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      rest: { stress: restRelief(0) },
      seq: 1,
    });
  });

  it('names the relief actually applied, not the stage rate', () => {
    const next = rest(stressed(match(), REST_STRESS_MIN));

    expect(next.last?.rest).toEqual({ stress: REST_STRESS_MIN });
  });

  it('changes nothing when the rest is not on offer', () => {
    const state = stressed(match(), REST_STRESS_MIN - 1);

    expect(rest(state)).toBe(state);
  });
});
