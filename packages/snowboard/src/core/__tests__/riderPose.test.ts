import { describe, expect, it } from 'vitest';

import {
  clipRoll,
  easeLean,
  extraLean,
  headTurn,
  levelFeet,
  MAX_HEAD_TURN,
  MAX_LEAN,
  placeLevelled,
  SWITCH_HEAD_TURN,
  turnLean,
} from '../riderPose.ts';

const G = 9.81;

describe('turnLean', () => {
  it('stands upright when riding straight', () => {
    expect(turnLean(10, 0, true)).toBeCloseTo(0, 9);
  });

  it('leans into the turn as hard as speed and turn rate demand', () => {
    expect(turnLean(5, -0.8, true)).toBeCloseTo(Math.atan((5 * 0.8) / G), 6);
    expect(turnLean(5, 0.8, true)).toBeCloseTo(-turnLean(5, -0.8, true), 6);
  });

  it('never leans past the limit, however fast the carve', () => {
    expect(turnLean(16, -1.6, true)).toBe(MAX_LEAN);
    expect(turnLean(16, 1.6, true)).toBe(-MAX_LEAN);
  });

  it('straightens up in the air', () => {
    expect(turnLean(10, -1, false)).toBeCloseTo(0, 9);
  });
});

describe('easeLean', () => {
  it('closes about two thirds of the gap in 0.15 s', () => {
    let lean = 0;
    for (let i = 0; i < 9; i += 1) lean = easeLean(lean, 0.6, 1 / 60);
    expect(lean / 0.6).toBeCloseTo(1 - Math.exp(-1), 2);
  });
});

describe('levelFeet', () => {
  const back = { x: -0.1, y: 0.12, z: 0.15 };
  const front = { x: 0.2, y: 0.18, z: -0.2 };

  it('turns the feet line onto the direction of travel, level with the snow', () => {
    const level = levelFeet(back, front);
    const a = placeLevelled(level, back);
    const b = placeLevelled(level, front);
    expect(b.x - a.x).toBeGreaterThan(0);
    expect(b.y - a.y).toBeCloseTo(0, 6);
    expect(b.z - a.z).toBeCloseTo(0, 6);
  });

  it('centres the board over the point she rides on, at the same height', () => {
    const mid = placeLevelled(levelFeet(back, front), {
      x: (back.x + front.x) / 2,
      y: (back.y + front.y) / 2,
      z: (back.z + front.z) / 2,
    });
    expect(mid.x).toBeCloseTo(0, 6);
    expect(mid.y).toBeCloseTo((back.y + front.y) / 2, 6);
    expect(mid.z).toBeCloseTo(0, 6);
  });
});

describe('clipRoll', () => {
  it('reads how far the clip already tips the head over the board edge', () => {
    const level = levelFeet({ x: -0.2, y: 0.1, z: 0 }, { x: 0.2, y: 0.1, z: 0 });
    expect(clipRoll(level, { x: 0, y: 1.1, z: 0 })).toBeCloseTo(0, 6);
    expect(clipRoll(level, { x: 0, y: 1.1, z: 1 })).toBeCloseTo(Math.PI / 4, 6);
  });
});

describe('extraLean', () => {
  it('adds only the lean the clip does not already show', () => {
    expect(extraLean(0.5, 0.2)).toBeCloseTo(0.3, 6);
    expect(extraLean(-0.5, -0.2)).toBeCloseTo(-0.3, 6);
  });

  it('never rolls her against the turn when the clip leans further', () => {
    expect(extraLean(0.3, 0.6)).toBe(0);
    expect(extraLean(-0.3, -0.6)).toBe(0);
  });

  it('leaves the clip alone when riding straight', () => {
    expect(extraLean(0, 0.2)).toBe(0);
  });
});

describe('headTurn', () => {
  it('looks straight along the board when it runs flat', () => {
    expect(headTurn(0, 'regular')).toBeCloseTo(0, 10);
  });

  it('turns the head the way the heading turns in the carve, up to the limit', () => {
    expect(headTurn(0.5, 'regular')).toBeCloseTo(-MAX_HEAD_TURN / 2, 5);
    expect(headTurn(-3, 'regular')).toBeCloseTo(MAX_HEAD_TURN, 5);
    expect(MAX_HEAD_TURN).toBeCloseTo((40 * Math.PI) / 180, 5);
  });

  it('looks over the rear shoulder toward the tail when riding switch', () => {
    expect(SWITCH_HEAD_TURN).toBeCloseTo((-150 * Math.PI) / 180, 5);
    expect(headTurn(0, 'switch')).toBeCloseTo(SWITCH_HEAD_TURN, 5);
  });

  it('still follows the carve the same way in the world when riding switch', () => {
    expect(headTurn(0.5, 'switch') - headTurn(0, 'switch')).toBeCloseTo(-MAX_HEAD_TURN / 2, 5);
  });
});
