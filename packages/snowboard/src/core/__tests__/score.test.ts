import { describe, expect, it } from 'vitest';

import type { Phase } from '../run.ts';
import { type Moment, SCORE, type Score, scoreStep, scoreTotal, startScore } from '../score.ts';

const STEP = 1 / 60;
const moment = (over: Partial<Moment> = {}): Moment => ({
  from: 'riding',
  to: 'riding',
  edge: 0,
  skid: false,
  speed: 10,
  ...over,
});

function run(score: Score, seconds: number, over: Partial<Moment>): Score {
  let next = score;
  for (let t = 0; t < seconds - 1e-9; t += STEP) next = scoreStep(next, moment(over), STEP);
  return next;
}

describe('scoreStep', () => {
  it('starts at zero', () => {
    expect(scoreTotal(startScore())).toBe(0);
  });

  it('pays a point per metre carved', () => {
    const carved = run(startScore(), 1, { edge: 0.6, speed: 12 });
    expect(scoreTotal(carved)).toBeCloseTo(12 * SCORE.perCarvedMetre, 0);
  });

  it('pays nothing for riding straight, a light edge or a skid', () => {
    expect(scoreTotal(run(startScore(), 1, { edge: 0 }))).toBe(0);
    expect(scoreTotal(run(startScore(), 1, { edge: SCORE.minCarveEdge / 2 }))).toBe(0);
    expect(scoreTotal(run(startScore(), 1, { edge: 0.8, skid: true }))).toBe(0);
  });

  it('pays for every second in the air', () => {
    const flown = run(startScore(), 1, { from: 'air', to: 'air' });
    expect(scoreTotal(flown)).toBeCloseTo(SCORE.perAirSecond, 0);
  });

  it('pays a bonus for a clean landing', () => {
    const landed = scoreStep(startScore(), moment({ from: 'air', to: 'landed' }), STEP);
    expect(scoreTotal(landed)).toBe(SCORE.cleanLanding);
  });

  it('pays half the landing bonus for a sketchy landing, and keeps the chain', () => {
    const before = { banked: 0, chain: 500 };
    const wobbled = scoreStep(before, moment({ from: 'air', to: 'wobble' }), STEP);
    expect(wobbled.chain).toBe(500 + SCORE.cleanLanding / 2);
  });

  it('loses the unbroken chain on a fall', () => {
    const flown = run(startScore(), 1, { from: 'air', to: 'air' });
    const fell = scoreStep(flown, moment({ from: 'air', to: 'fallen' }), STEP);
    expect(scoreTotal(fell)).toBe(0);
  });

  it('banks the chain once she rides straight, so a later fall keeps it', () => {
    const carved = run(startScore(), 1, { edge: 0.6, speed: 12 });
    const banked = scoreStep(carved, moment(), STEP);
    const fell = scoreStep(banked, moment({ to: 'fallen' as Phase }), STEP);
    expect(scoreTotal(fell)).toBe(scoreTotal(carved));
  });
});
