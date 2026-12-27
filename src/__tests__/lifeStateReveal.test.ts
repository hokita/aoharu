import {
  createLife,
  GOAL_INDEX,
  isRenderable,
  JOB_STAGE,
  type LifeState,
  reduce,
  revealStep,
  SEQ_CEILING,
  STAGES,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { advance, choose, roomFor, spin, throughStages } from './support/lifeStateFixtures';
import { parsedLog, parsedState } from './support/roomFixtures';

describe('reveal step', () => {
  it('opens a drawn event at step 0', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);
    if (state.last === null) throw new Error('a spin always writes a log');

    expect(state.last.event).not.toBeNull();
    expect(state.last.step).toBe(0);
  });

  it('starts an eventless square already closed', () => {
    const state = spin(createLife(['あなた']), GOAL_INDEX);

    expect(STAGES[0].board[GOAL_INDEX].tier).toBeNull();
    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
  });

  it('closes an open event in one advance', () => {
    const open = spin(createLife(['あなた']), 3, 0.5);

    expect(advance(open).last?.step).toBe(2);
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

  it('does nothing to a log with step absent, and does not produce NaN', () => {
    const zero = spin(createLife(['あなた']), 3, 0.5);
    if (zero.last === null) throw new Error('a spin always writes a log');
    const legacy: LifeState = {
      ...zero,
      last: parsedLog({ ...zero.last, step: undefined }),
    };

    const advanced = advance(legacy);

    expect(advanced).toEqual(legacy);
    expect(advanced.last?.step).not.toBeNaN();
  });

  it('advances the popup even when the match is already finished', () => {
    const finished: LifeState = {
      ...createLife(['あなた']),
      finished: true,
      last: { player: 0, roll: 1, from: 0, to: 1, event: null, advancedFrom: null, step: 0 },
    };

    expect(advance(finished).last?.step).toBe(2);
  });

  it('still refuses a spin once the match is finished', () => {
    const walked = throughStages(STAGES.length);

    expect(spin(walked, 3)).toBe(walked);
  });
});

describe('revealStep', () => {
  it.each([0, 2] as const)('reads a stored step %i as itself', (step) => {
    expect(
      revealStep(
        parsedLog({ player: 0, roll: 1, from: 0, to: 1, event: null, advancedFrom: null, step }),
      ),
    ).toBe(step);
  });

  it('reads a stored step 1 from the two-tap reveal as still open', () => {
    expect(
      revealStep(
        parsedLog({ player: 0, roll: 1, from: 0, to: 1, event: null, advancedFrom: null, step: 1 }),
      ),
    ).toBe(0);
  });
});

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

  it('a legacy state with no seq still folds without producing NaN', () => {
    const base = createLife(['あなた']);
    const { seq: _seq, ...rest } = base;
    const legacy = parsedState(rest);

    const state = spin(legacy, 3, 0.5);

    expect(state.seq).toBe(1);
    expect(Number.isNaN(state.seq)).toBe(false);
    expect(state.last?.seq).toBe(1);
  });

  it('a state whose seq sits at MAX_SAFE_INTEGER still folds a spin to a safe seq', () => {
    const base = createLife(['あなた']);
    const forged: LifeState = { ...base, seq: Number.MAX_SAFE_INTEGER };

    const state = spin(forged, 3, 0.5);

    expect(Number.isSafeInteger(state.seq)).toBe(true);
    expect(state.last?.seq).toBe(state.seq);
  });
});

describe('seq rollover', () => {
  it('a state at the top of the seq range folds a spin into one whose seq wraps to 0', () => {
    const base = createLife(['あなた']);
    const atCeiling: LifeState = { ...base, seq: SEQ_CEILING - 1 };

    const state = spin(atCeiling, 3, 0.5);

    expect(state.seq).toBe(0);
    expect(state.last?.seq).toBe(0);
  });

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
