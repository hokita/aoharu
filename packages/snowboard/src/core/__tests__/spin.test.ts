import { describe, expect, it } from 'vitest';

import {
  judgeLanding,
  SPIN,
  type Spin,
  settleOnSnow,
  spinInAir,
  startSpin,
  takeOff,
  trickPoints,
} from '../spin.ts';

const STEP = 1 / 60;
const DEGREES = Math.PI / 180;

function hold(spin: Spin, edge: number, seconds: number): Spin {
  let state = spin;
  for (let t = 0; t < seconds - 1e-9; t += STEP) state = spinInAir(state, edge, STEP);
  return state;
}

describe('spinInAir', () => {
  it('spins toward the side held, the same way the board turns, up to the top rate', () => {
    const right = hold(takeOff(startSpin(), 0), 1, 1);
    expect(right.angle).toBeLessThan(0);
    expect(-right.rate).toBeCloseTo(SPIN.maxRate, 1);
    expect(hold(takeOff(startSpin(), 0), -1, 1).angle).toBeGreaterThan(0);
    expect(SPIN.maxRate / DEGREES).toBeGreaterThanOrEqual(540);
    expect(SPIN.maxRate / DEGREES).toBeLessThanOrEqual(720);
  });

  it('eases into the spin instead of jumping to full rate', () => {
    const first = spinInAir(takeOff(startSpin(), 0), 1, STEP);
    expect(-first.rate).toBeGreaterThan(0);
    expect(-first.rate).toBeLessThan(SPIN.maxRate / 4);
  });

  it('spins slower with a half tilt', () => {
    const half = hold(takeOff(startSpin(), 0), 0.5, 1);
    const full = hold(takeOff(startSpin(), 0), 1, 1);
    expect(Math.abs(half.angle)).toBeLessThan(Math.abs(full.angle));
    expect(Math.abs(half.angle)).toBeGreaterThan(0);
  });

  it('ignores an edge still held from the carve until the input passes through neutral', () => {
    const carried = hold(takeOff(startSpin(), 0.8), 0.8, 0.5);
    expect(carried.angle).toBe(0);
    const released = hold(carried, 0, 0.1);
    expect(hold(released, 0.8, 0.5).angle).toBeLessThan(0);
  });
});

describe('judgeLanding', () => {
  const landedAt = (degrees: number, from = 0): Spin => ({
    ...takeOff({ ...startSpin(), angle: from * DEGREES }, 0),
    angle: degrees * DEGREES,
  });

  it('lands clean facing forward or switch within the tolerance, and counts the 180s done', () => {
    expect(judgeLanding(landedAt(10))).toEqual({ clean: true, halfTurns: 0, switchStance: false });
    expect(judgeLanding(landedAt(-355))).toEqual({
      clean: true,
      halfTurns: 2,
      switchStance: false,
    });
    expect(judgeLanding(landedAt(150))).toEqual({ clean: true, halfTurns: 1, switchStance: true });
    expect(judgeLanding(landedAt(-560))).toEqual({ clean: true, halfTurns: 3, switchStance: true });
  });

  it('falls when the board comes down sideways', () => {
    expect(judgeLanding(landedAt(90)).clean).toBe(false);
    expect(judgeLanding(landedAt(-270)).clean).toBe(false);
    const edge = SPIN.landTolerance / DEGREES;
    expect(judgeLanding(landedAt(edge - 1)).clean).toBe(true);
    expect(judgeLanding(landedAt(edge + 1)).clean).toBe(false);
  });

  it('counts only the rotation made in this jump, starting from a switch stance', () => {
    expect(judgeLanding(landedAt(540, 180))).toEqual({
      clean: true,
      halfTurns: 2,
      switchStance: true,
    });
    expect(judgeLanding(landedAt(0, 180))).toEqual({
      clean: true,
      halfTurns: 1,
      switchStance: false,
    });
  });
});

describe('settleOnSnow', () => {
  it('turns the rider square to the nearest stance and stops the spin', () => {
    let spin: Spin = { ...startSpin(), angle: -560 * DEGREES, rate: -10 };
    for (let t = 0; t < 1; t += STEP) spin = settleOnSnow(spin, STEP);
    expect(spin.rate).toBe(0);
    expect(Math.abs(Math.cos(spin.angle))).toBeCloseTo(1, 3);
    expect(Math.cos(spin.angle)).toBeLessThan(0);
    expect(Math.abs(spin.angle)).toBeLessThanOrEqual(Math.PI + 1e-3);
  });
});

describe('trickPoints', () => {
  it('pays per completed 180 with a bonus that grows with the rotation', () => {
    expect([0, 1, 2, 3, 4].map(trickPoints)).toEqual([0, 300, 800, 1500, 2400]);
  });
});
