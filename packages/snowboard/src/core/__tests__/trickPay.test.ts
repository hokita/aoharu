import { describe, expect, it } from 'vitest';
import { comboMultiplier, startScore } from '../score.ts';
import type { Trick } from '../spin.ts';
import { payInto } from '../trickPay.ts';

const backFlip = (flips: number): Trick => ({
  halfTurns: 0,
  points: 1000 * flips,
  switchStance: false,
  grab: null,
  flip: 'back',
  flips,
  grind: null,
  press: null,
  seconds: 1,
  sketchy: false,
});

describe('payInto', () => {
  it('pays a double back flip in full after a single one, as a different trick', () => {
    const single = payInto(startScore(), backFlip(1));
    const double = payInto(single.score, backFlip(2));
    expect(double.trick?.points).toBe(2000);
    expect(comboMultiplier(double.score)).toBe(1.25);
  });

  it('halves the shown points of a repeat', () => {
    const once = payInto(startScore(), backFlip(1));
    expect(payInto(once.score, backFlip(1)).trick?.points).toBe(500);
  });

  it('leaves the score alone when no trick was landed', () => {
    const score = startScore();
    expect(payInto(score, null)).toEqual({ score, trick: null });
  });
});
