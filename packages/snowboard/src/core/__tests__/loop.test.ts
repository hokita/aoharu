import { describe, expect, it } from 'vitest';

import { advance, MAX_STEPS, STEP_SECONDS } from '../loop.ts';

describe('advance', () => {
  it('runs one fixed step per 60 Hz frame and carries the remainder', () => {
    const tick = advance(0, STEP_SECONDS * 1.5);
    expect(tick.steps).toBe(1);
    expect(tick.carry).toBeCloseTo(STEP_SECONDS * 0.5);
    expect(tick.alpha).toBeCloseTo(0.5);
  });

  it('runs no step on a 120 Hz frame until the carry fills one', () => {
    const first = advance(0, STEP_SECONDS / 2);
    expect(first.steps).toBe(0);
    expect(advance(first.carry, STEP_SECONDS / 2).steps).toBe(1);
  });

  it('caps the steps after a stall and drops the backlog', () => {
    const tick = advance(0, 3);
    expect(tick.steps).toBe(MAX_STEPS);
    expect(tick.carry).toBeLessThan(STEP_SECONDS);
  });
});

describe('advance with frame deltas that carry rounding error', () => {
  it('takes one step for every 1/60 s frame, over a minute of frames', () => {
    let carry = 0;
    let steps = 0;
    for (let frame = 1; frame <= 3600; frame++) {
      const tick = advance(carry, frame * STEP_SECONDS - (frame - 1) * STEP_SECONDS);
      carry = tick.carry;
      steps += tick.steps;
      expect(steps).toBe(frame);
    }
  });
});
