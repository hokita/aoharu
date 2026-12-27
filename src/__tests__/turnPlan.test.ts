import type { RevealStep, TurnLog } from '@aoharu/life-core';
import { GOAL_INDEX } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { turnPlan } from '../ui/life/turnPlan';

function spin(step: RevealStep, overrides: Partial<TurnLog> = {}): TurnLog {
  return {
    player: 0,
    roll: 3,
    from: 0,
    to: 3,
    event: null,
    advancedFrom: null,
    step,
    ...overrides,
  };
}

describe('turnPlan, on a turn not yet drawn', () => {
  it('walks a plain spin', () => {
    expect(turnPlan(spin(0), 0, null)).toBe('walk');
  });

  it('walks when the last drawn turn was a different spin', () => {
    expect(turnPlan(spin(0, { to: 4, roll: 4 }), 0, { last: spin(2), stage: 0 })).toBe('walk');
  });

  it('plays a card use', () => {
    expect(turnPlan(spin(0, { roll: 0, card: { id: 'c', left: 1 } }), 0, null)).toBe('card');
  });

  it('plays a purchase made without a throw', () => {
    expect(turnPlan(spin(0, { roll: 0, bought: 'c' }), 0, null)).toBe('bought');
  });

  it('walks a spin that also bought a card', () => {
    expect(turnPlan(spin(0, { bought: 'c' }), 0, null)).toBe('walk');
  });

  it('plays a rest', () => {
    expect(turnPlan(spin(0, { roll: 0, rest: { stress: 10 } }), 0, null)).toBe('rest');
  });

  it('plays a job choice', () => {
    expect(turnPlan(spin(0, { roll: 0, job: 'teacher' }), 0, null)).toBe('job');
  });

  it('plays an exam result', () => {
    const exam = { roll: 5, required: 4, passed: true };
    expect(turnPlan(spin(0, { roll: 0, exam }), 0, null)).toBe('exam');
  });

  it('prefers a card over a rest on the same log', () => {
    const log = spin(0, { roll: 0, card: { id: 'c', left: 1 }, rest: { stress: 1 } });
    expect(turnPlan(log, 0, null)).toBe('card');
  });
});

describe('turnPlan, on a further step of the turn already drawn', () => {
  it('finishes when the event closes', () => {
    expect(turnPlan(spin(2), 0, { last: spin(0), stage: 0 })).toBe('final');
  });

  it('reopens the open event when the same turn arrives again', () => {
    expect(turnPlan(spin(0), 0, { last: spin(0), stage: 0 })).toBe('reopen');
  });

  it('closes a card turn instead of replaying the card', () => {
    const card = { roll: 0, card: { id: 'c', left: 1 } };
    expect(turnPlan(spin(2, card), 0, { last: spin(0, card), stage: 0 })).toBe('final');
  });

  it('walks a same-tuple log at a different stage', () => {
    expect(turnPlan(spin(0), 1, { last: spin(0), stage: 0 })).toBe('walk');
  });

  it('walks a same-tuple log when one side is a stage-closing spin', () => {
    const closing = { roll: 6, from: GOAL_INDEX - 5, to: GOAL_INDEX };
    const drawn = { last: spin(2, { ...closing, advancedFrom: 0 }), stage: 1 };

    expect(turnPlan(spin(0, closing), 1, drawn)).toBe('walk');
  });

  it('walks a same-tuple log with a different seq', () => {
    expect(turnPlan(spin(0, { seq: 2 }), 0, { last: spin(2, { seq: 1 }), stage: 0 })).toBe('walk');
  });

  it('walks a same-tuple log by another player', () => {
    expect(turnPlan(spin(0, { player: 1 }), 0, { last: spin(2), stage: 0 })).toBe('walk');
  });
});
