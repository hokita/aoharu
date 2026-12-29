import { describe, expect, it } from 'vitest';

import { CREDIT_CAP, capProblem, PLAN, plannedCredits, stepCost } from '../meshy/plan.ts';

describe('the credit plan', () => {
  it('stays inside the 200 credit cap with the documented prices', () => {
    expect(CREDIT_CAP).toBe(200);
    expect(plannedCredits(PLAN)).toBe(144);
  });

  it('prices each kind of step from the Meshy pricing page', () => {
    expect(stepCost({ kind: 'character' })).toBe(30);
    expect(stepCost({ kind: 'board' })).toBe(30);
    expect(stepCost({ kind: 'rig-check' })).toBe(1);
    expect(stepCost({ kind: 'rig' })).toBe(5);
    expect(stepCost({ kind: 'motion', clip: 'jump' })).toBe(10);
    expect(stepCost({ kind: 'animate', clip: 'jump' })).toBe(3);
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
    expect(capProblem(170, 30)).toBeNull();
  });

  it('refuses a call that would pass the cap and says by how much', () => {
    expect(capProblem(180, 30)).toBe(
      'this call costs 30 credits: 180 spent + 30 = 210, over the 200 cap',
    );
  });
});
