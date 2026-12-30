import { describe, expect, it } from 'vitest';

import { BUDGETS, budgetOf, capProblem, PLAN, plannedCredits, stepCost } from '../meshy/plan.ts';

describe('the credit plan', () => {
  it('stays inside the 200 credit cap with the documented prices', () => {
    expect(BUDGETS.build).toBe(200);
    expect(plannedCredits(PLAN)).toBe(144);
  });

  it('prices each kind of step from the Meshy pricing page', () => {
    expect(stepCost({ kind: 'character' })).toBe(30);
    expect(stepCost({ kind: 'board' })).toBe(30);
    expect(stepCost({ kind: 'rig-check' })).toBe(1);
    expect(stepCost({ kind: 'rig' })).toBe(5);
    expect(stepCost({ kind: 'motion', clip: 'jump' })).toBe(10);
    expect(stepCost({ kind: 'animate', clip: 'jump' })).toBe(3);
    expect(stepCost({ kind: 'head' })).toBe(30);
    expect(stepCost({ kind: 'head-2' })).toBe(30);
  });

  it('plans one motion and one animation for each of the six clips', () => {
    const clips = (kind: string) =>
      PLAN.flatMap((step) => (step.kind === kind && 'clip' in step ? [step.clip] : []));
    const six = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'];
    expect(clips('motion')).toEqual(six);
    expect(clips('animate')).toEqual(six);
  });
});

describe('capProblem', () => {
  it('allows a call that keeps the total at or under the cap', () => {
    expect(capProblem(170, 30, 'build')).toBeNull();
  });

  it('refuses a call that would pass the cap and says by how much', () => {
    expect(capProblem(180, 30, 'build')).toBe(
      'this call costs 30 credits: 180 spent + 30 = 210, over the 200 build cap',
    );
  });
});

describe('the head budget', () => {
  it('is the 60 credits approved for two head attempts, apart from the build budget', () => {
    expect(BUDGETS.head).toBe(60);
    expect(budgetOf('head')).toBe('head');
    expect(budgetOf('head-2')).toBe('head');
    expect(budgetOf('character')).toBe('build');
    expect(budgetOf('motion:jump')).toBe('build');
  });

  it('allows the second attempt and refuses a third', () => {
    expect(capProblem(30, 30, 'head')).toBeNull();
    expect(capProblem(60, 30, 'head')).toBe(
      'this call costs 30 credits: 60 spent + 30 = 90, over the 60 head cap',
    );
  });
});

describe('the remake budget', () => {
  it('is the 150 credits approved for remaking the rider from the new sheets', () => {
    expect(BUDGETS.remake).toBe(150);
    for (const step of [
      'v2-character',
      'v2-remesh',
      'v2-head',
      'v2-rig-check',
      'v2-rig',
      'v2-animate:fall',
    ]) {
      expect(budgetOf(step)).toBe('remake');
    }
  });

  it('prices the remake steps like the first build', () => {
    expect(stepCost({ kind: 'v2-character' })).toBe(30);
    expect(stepCost({ kind: 'v2-head' })).toBe(30);
    expect(stepCost({ kind: 'v2-rig-check' })).toBe(1);
    expect(stepCost({ kind: 'v2-rig' })).toBe(5);
    expect(stepCost({ kind: 'v2-remesh' })).toBe(5);
    expect(stepCost({ kind: 'v2-animate', clip: 'jump' })).toBe(3);
  });
});
