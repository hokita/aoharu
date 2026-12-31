import { describe, expect, it } from 'vitest';

import {
  bankRun,
  KICKER,
  KICKER_HALF_FOOTPRINT,
  kickerRows,
  kickerSurface,
  rampHeight,
} from '../kickerShape.ts';

const halfTop = KICKER.width / 2;
const middle = KICKER.length / 2;

describe('rampHeight', () => {
  it('rises with the square of the run up to the lip', () => {
    expect(rampHeight(0)).toBe(0);
    expect(rampHeight(middle)).toBeCloseTo(KICKER.height / 4);
    expect(rampHeight(KICKER.length)).toBeCloseTo(KICKER.height);
  });
});

describe('kickerSurface', () => {
  it('passes through every point of the kicker mesh rows it rides on', () => {
    const rows = kickerRows().slice(0, -1);
    for (const row of rows) {
      for (const [across, height, along] of row.slice(1, -1)) {
        expect(kickerSurface(across, along)).toBeCloseTo(height, 9);
      }
    }
  });

  it('is the ramp across the whole top', () => {
    for (const across of [0, halfTop * 0.5, -halfTop]) {
      expect(kickerSurface(across, middle)).toBeCloseTo(rampHeight(middle));
    }
  });

  it('falls off the top edge into the snow over the bank run, half way at its middle', () => {
    const run = bankRun(middle);
    const top = rampHeight(middle);
    expect(kickerSurface(halfTop + run / 2, middle)).toBeCloseTo(top / 2);
    expect(kickerSurface(-(halfTop + run / 2), middle)).toBeCloseTo(top / 2);
    expect(kickerSurface(halfTop + run, middle)).toBeCloseTo(0);
    expect(kickerSurface(halfTop + run + 0.1, middle)).toBe(0);
  });

  it('meets the piste and the top almost flat', () => {
    const run = bankRun(middle);
    const step = 0.01;
    const slopeAt = (across: number) =>
      (kickerSurface(across + step, middle) - kickerSurface(across - step, middle)) / (2 * step);
    expect(Math.abs(slopeAt(halfTop + run - 0.02))).toBeLessThan(0.1);
    expect(Math.abs(slopeAt(halfTop + 0.02))).toBeLessThan(0.1);
  });

  it('keeps every bank rideable: never steeper than 50 degrees', () => {
    const steepest = Math.tan((50 * Math.PI) / 180);
    for (let along = 0.05; along < KICKER.length; along += 0.25) {
      for (let across = halfTop; across < KICKER_HALF_FOOTPRINT; across += 0.02) {
        const slope =
          (kickerSurface(across + 0.01, along) - kickerSurface(across - 0.01, along)) / 0.02;
        expect(Math.abs(slope)).toBeLessThan(steepest);
      }
    }
  });

  it('is flat snow behind the lip and before the tail', () => {
    expect(kickerSurface(0, KICKER.length)).toBe(0);
    expect(kickerSurface(0, -0.1)).toBe(0);
  });

  it('stays inside its footprint', () => {
    expect(KICKER_HALF_FOOTPRINT).toBeCloseTo(halfTop + bankRun(KICKER.length));
    expect(kickerSurface(KICKER_HALF_FOOTPRINT + 0.01, KICKER.length - 0.01)).toBe(0);
  });
});
