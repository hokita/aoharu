import { describe, expect, it } from 'vitest';

import { FLIP, type FlipLanding, flipPoints } from '../flip.ts';
import { type AirGrab, type GrabKind, grabPoints, restingGrab } from '../grab.ts';
import { grindPoints } from '../grind.ts';
import {
  judgeLanding,
  type Landing,
  landedTrick,
  pressedTrick,
  SPIN,
  type Spin,
  settleOnSnow,
  spinInAir,
  startSpin,
  takeOff,
} from '../spin.ts';

const NOTHING = { grind: null, press: null };
const clean = (halfTurns: number): Landing => ({ off: 0, halfTurns, switchStance: false });

import { PRESS, pressPoints } from '../press.ts';
import { trickPoints } from '../spinPoints.ts';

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

  it('lands facing forward or switch and counts the 180s done', () => {
    expect(judgeLanding(landedAt(10))).toMatchObject({ halfTurns: 0, switchStance: false });
    expect(judgeLanding(landedAt(-355))).toMatchObject({ halfTurns: 2, switchStance: false });
    expect(judgeLanding(landedAt(150))).toMatchObject({ halfTurns: 1, switchStance: true });
    expect(judgeLanding(landedAt(-560))).toMatchObject({ halfTurns: 3, switchStance: true });
  });

  it('measures how far the board is from the nearest stance', () => {
    expect(judgeLanding(landedAt(10)).off / DEGREES).toBeCloseTo(10, 5);
    expect(judgeLanding(landedAt(150)).off / DEGREES).toBeCloseTo(30, 5);
    expect(judgeLanding(landedAt(-270)).off / DEGREES).toBeCloseTo(90, 5);
  });

  it('counts only the rotation made in this jump, starting from a switch stance', () => {
    expect(judgeLanding(landedAt(540, 180))).toMatchObject({ halfTurns: 2, switchStance: true });
    expect(judgeLanding(landedAt(0, 180))).toMatchObject({ halfTurns: 1, switchStance: false });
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

const NO_FLIP: FlipLanding = { off: 0, direction: null, turns: 0 };

describe('landedTrick', () => {
  const released = (kind: GrabKind, seconds: number): AirGrab => ({
    kind,
    button: 'jump',
    seconds,
    holding: false,
    blocked: false,
  });

  it('pays a released grab on a clean landing without a spin', () => {
    const grab = released('indy', 0.5);
    expect(landedTrick(clean(0), grab, NO_FLIP, NOTHING, 'clean')).toMatchObject({
      halfTurns: 0,
      grab: 'indy',
      points: grabPoints(grab),
    });
  });

  it('adds the grab to the spin', () => {
    const grab = released('melon', 1);
    expect(landedTrick(clean(2), grab, NO_FLIP, NOTHING, 'clean')).toMatchObject({
      halfTurns: 2,
      grab: 'melon',
      points: trickPoints(2) + grabPoints(grab),
    });
  });

  it('pays half for a grab still held at touchdown, alone or with a spin', () => {
    const held = { ...released('tail', 1), holding: true };
    expect(landedTrick(clean(1), held, NO_FLIP, NOTHING, 'clean')).toMatchObject({
      grab: 'tail',
      points: trickPoints(1) + grabPoints(held),
    });
    expect(landedTrick(clean(0), held, NO_FLIP, NOTHING, 'clean')?.grab).toBe('tail');
  });

  it('pays nothing for a fall', () => {
    expect(landedTrick(clean(2), released('nose', 1), NO_FLIP, NOTHING, 'fall')).toBeNull();
  });

  it('pays half for a sketchy landing and marks it', () => {
    const full = landedTrick(clean(2), released('nose', 1), NO_FLIP, NOTHING, 'clean');
    const sketchy = landedTrick(clean(2), released('nose', 1), NO_FLIP, NOTHING, 'sketchy');
    expect(full?.sketchy).toBe(false);
    expect(sketchy?.sketchy).toBe(true);
    expect(sketchy?.points).toBe(Math.round((full?.points ?? 0) / 2));
  });

  it('pays a flip with a spin the combo bonus on top of both', () => {
    const flip: FlipLanding = { off: 0, direction: 'front', turns: 1 };
    expect(landedTrick(clean(1), restingGrab(), flip, NOTHING, 'clean')?.points).toBe(
      flipPoints(flip) + trickPoints(1) + FLIP.comboBonus,
    );
    expect(FLIP.comboBonus).toBe(500);
  });

  it('adds a landed flip to the spin and the grab', () => {
    const grab = released('indy', 0.5);
    const flip: FlipLanding = { off: 0, direction: 'back', turns: 1 };
    expect(landedTrick(clean(0), grab, flip, NOTHING, 'clean')).toMatchObject({
      flip: 'back',
      flips: 1,
      grab: 'indy',
      points: flipPoints(flip) + grabPoints(grab),
    });
    expect(landedTrick(clean(0), restingGrab(), flip, NOTHING, 'clean')).toMatchObject({
      points: flipPoints(flip),
    });
  });

  it('names no flip that never came round a whole turn', () => {
    const opened: FlipLanding = { off: 0, direction: 'front', turns: 0 };
    expect(landedTrick(clean(2), restingGrab(), opened, NOTHING, 'clean')).toMatchObject({
      flip: null,
      flips: 0,
    });
  });

  it('pays a grind on the landing after it, added to what came after it in the air', () => {
    const grinded = {
      kind: 'box' as const,
      slide: true,
      seconds: 0.8,
      sketchy: false,
      press: null,
    };
    expect(
      landedTrick(clean(0), restingGrab(), NO_FLIP, { ...NOTHING, grind: grinded }, 'clean'),
    ).toMatchObject({
      grind: { kind: 'box', slide: true, press: null },
      points: grindPoints(grinded),
    });
    expect(
      landedTrick(clean(2), restingGrab(), NO_FLIP, { ...NOTHING, grind: grinded }, 'clean')
        ?.points,
    ).toBe(grindPoints(grinded) + trickPoints(2));
  });

  it('pays nothing without a spin or a grab', () => {
    expect(landedTrick(clean(0), restingGrab(), NO_FLIP, NOTHING, 'clean')).toBeNull();
  });
});

describe('pressed tricks', () => {
  const nosePress = { end: 'nose' as const, seconds: 1, halfTurns: 1, nollie: false };

  it('scores a press that ends on the snow with its butter turns', () => {
    expect(pressedTrick(nosePress, true)).toMatchObject({
      halfTurns: 0,
      switchStance: true,
      press: { end: 'nose', halfTurns: 1, nollie: false },
      points: pressPoints(nosePress),
    });
  });

  it('drops a press too short to score', () => {
    expect(pressedTrick({ ...nosePress, seconds: 0.2 }, false)).toBeNull();
  });

  it('adds a press carried into the air to the landed trick, and names a nollie', () => {
    const nollie = { ...nosePress, seconds: 0.2, nollie: true };
    expect(
      landedTrick(clean(2), restingGrab(), NO_FLIP, { grind: null, press: nollie }, 'clean'),
    ).toMatchObject({
      press: { end: null, halfTurns: 0, nollie: true },
      points: trickPoints(2) + PRESS.nollieBonus,
    });
    expect(
      landedTrick(clean(0), restingGrab(), NO_FLIP, { grind: null, press: nollie }, 'clean')
        ?.points,
    ).toBe(PRESS.nollieBonus);
  });
});
