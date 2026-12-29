import { describe, expect, it } from 'vitest';

import { MAX_WIND, settleWind, stepSpring } from '../core/snow/spring';

const run = (target: number, frames: number) => {
  let state = { value: 0, velocity: 0 };
  const values: number[] = [];
  for (let i = 0; i < frames; i++) {
    state = stepSpring(state, target, 1000 / 60);
    values.push(state.value);
  }
  return values;
};

describe('stepSpring', () => {
  it('settles on the target', () => {
    expect(run(0.5, 240).at(-1)).toBeCloseTo(0.5, 3);
  });

  it('never passes the wind cap', () => {
    for (const value of run(5, 240)) expect(value).toBeLessThanOrEqual(MAX_WIND);
  });

  it('survives a huge frame without blowing up', () => {
    const next = stepSpring({ value: 0, velocity: 0 }, 0.5, 5000);
    expect(Math.abs(next.value)).toBeLessThanOrEqual(MAX_WIND);
    expect(Number.isFinite(next.velocity)).toBe(true);
  });
});

describe('settleWind', () => {
  it('holds the capped target with no motion', () => {
    expect(settleWind(5)).toEqual({ value: MAX_WIND, velocity: 0 });
    expect(settleWind(0.3)).toEqual({ value: 0.3, velocity: 0 });
  });
});
