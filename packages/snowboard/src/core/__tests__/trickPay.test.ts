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

  it('tells a pressed boardslide from a pressed 50-50 on the same box', () => {
    const pressed = (slide: boolean): Trick => ({
      ...backFlip(1),
      flip: null,
      flips: 0,
      points: 390,
      grind: { kind: 'box', slide, press: 'nose' },
    });
    const fifty = payInto(startScore(), pressed(false));
    const slid = payInto(fifty.score, pressed(true));
    expect(slid.trick?.points).toBe(390);
    expect(comboMultiplier(slid.score)).toBe(1.25);
  });

  it('counts a sketchy landing or a longer hold of the same trick as a repeat', () => {
    const once = payInto(startScore(), backFlip(1));
    const again = payInto(once.score, { ...backFlip(1), sketchy: true, seconds: 2 });
    expect(again.trick?.points).toBe(500);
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
