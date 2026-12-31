import { describe, expect, it } from 'vitest';
import {
  corkTilt,
  easeCork,
  FLIP,
  type Flip,
  type FlipInput,
  flipInAir,
  flipPoints,
  judgeFlip,
  restingFlip,
  takeOffFlip,
} from '../flip.ts';
import { LANDING } from '../landing.ts';

const STEP = 1 / 60;
const DEGREES = Math.PI / 180;
const NONE: FlipInput = { front: false, back: false, grabbing: false };
const FRONT: FlipInput = { front: true, back: false, grabbing: false };
const BACK: FlipInput = { front: false, back: true, grabbing: false };
const KICKER_POP = 6;
const OLLIE_POP = 3.7;
const SLOW_KICKER_POP = 3.3;
const LIP_HEIGHT = 1.2;

function fly(flip: Flip, input: FlipInput, seconds: number): Flip {
  let next = flip;
  for (let t = 0; t < seconds - 1e-9; t += STEP) next = flipInAir(next, input, STEP);
  return next;
}

describe('takeOffFlip', () => {
  it('opens the flip window only on a take-off that gives enough air', () => {
    expect(takeOffFlip(KICKER_POP).window).toBe(FLIP.windowSeconds);
    expect(takeOffFlip(OLLIE_POP).window).toBe(0);
  });

  it('opens on a take-off with just enough air to come round once, and not on a full ollie', () => {
    expect(takeOffFlip(2.7, LIP_HEIGHT).window).toBe(FLIP.windowSeconds);
    expect(takeOffFlip(3.67).window).toBe(0);
  });

  it('counts the drop below a kicker lip, so a slow kicker still opens it', () => {
    expect(takeOffFlip(SLOW_KICKER_POP, LIP_HEIGHT).window).toBe(FLIP.windowSeconds);
    expect(takeOffFlip(SLOW_KICKER_POP).window).toBe(0);
  });
});

describe('flipInAir', () => {
  it('still picks a direction pressed a quarter second after take-off', () => {
    expect(fly(fly(takeOffFlip(KICKER_POP), NONE, 0.25), BACK, 0.3).direction).toBe('back');
  });

  it('picks the direction pressed inside the window and tucks while it is held', () => {
    const flip = fly(takeOffFlip(KICKER_POP), BACK, 0.5);
    expect(flip.direction).toBe('back');
    expect(flip.angle).toBeLessThan(0);
    expect(Math.abs(flip.rate)).toBeCloseTo(FLIP.rate, 1);
  });

  it('counts a direction already held when leaving the lip', () => {
    expect(flipInAir(takeOffFlip(KICKER_POP), FRONT, STEP).direction).toBe('front');
  });

  it('picks no flip while the grab button is down, so up and down choose the grab', () => {
    const grabbing = fly(takeOffFlip(KICKER_POP), { ...BACK, grabbing: true }, 0.1);
    expect(grabbing.direction).toBeNull();
  });

  it('keeps turning a flip already picked when the grab button joins', () => {
    const flipping = fly(takeOffFlip(KICKER_POP), FRONT, 0.2);
    const joined = fly(flipping, { ...FRONT, grabbing: true }, 0.1);
    expect(joined.direction).toBe('front');
    expect(Math.abs(joined.rate)).toBeCloseTo(FLIP.rate, 1);
  });

  it('ignores a press after the window has closed', () => {
    const late = fly(fly(takeOffFlip(KICKER_POP), NONE, FLIP.windowSeconds + STEP), FRONT, 0.3);
    expect(late.direction).toBeNull();
    expect(late.angle).toBe(0);
  });

  it('never flips off a take-off without enough air', () => {
    expect(fly(takeOffFlip(OLLIE_POP), FRONT, 0.5).direction).toBeNull();
  });

  it('keeps the first direction even if the other key is pressed later', () => {
    const flip = fly(fly(takeOffFlip(KICKER_POP), FRONT, 0.1), BACK, 0.3);
    expect(flip.direction).toBe('front');
  });

  function tuckUntil(direction: FlipInput, degrees: number): Flip {
    let flip = flipInAir(takeOffFlip(KICKER_POP), direction, STEP);
    while (Math.abs(flip.angle) < degrees * DEGREES) flip = flipInAir(flip, direction, STEP);
    return flip;
  }

  it('finishes the turn to upright and stops there once the key is let go', () => {
    const settled = fly(tuckUntil(FRONT, 290), NONE, 0.6);
    expect(Math.abs(settled.angle - 2 * Math.PI)).toBeLessThan(5 * DEGREES);
    expect(Math.abs(settled.rate)).toBeLessThan(0.05 * FLIP.rate);
  });

  it('comes round to upright within the landing tolerance soon after an early release', () => {
    const early = fly(tuckUntil(BACK, 150), NONE, 0.55);
    expect(Math.abs(early.angle + 2 * Math.PI)).toBeLessThan(LANDING.flipClean);
  });

  it('turns at full rate again on a new press', () => {
    const tucked = fly(fly(tuckUntil(FRONT, 290), NONE, 0.6), FRONT, 0.6);
    expect(tucked.rate).toBeGreaterThan(0.95 * FLIP.rate);
  });

  it('keeps turning past upright while held', () => {
    expect(fly(tuckUntil(FRONT, 360), FRONT, 0.2).angle).toBeGreaterThan(
      2 * Math.PI + LANDING.flipClean,
    );
  });

  it('turns one whole flip in under a second when held', () => {
    expect(fly(takeOffFlip(KICKER_POP), FRONT, 0.95).angle).toBeGreaterThan(2 * Math.PI);
  });
});

describe('judgeFlip', () => {
  const at = (angle: number, direction: Flip['direction'] = 'back'): Flip => ({
    ...restingFlip(),
    direction,
    angle,
  });

  it('counts whole turns and measures how far from upright it lands', () => {
    const landing = judgeFlip(at(-2 * Math.PI + 20 * DEGREES));
    expect(landing).toMatchObject({ direction: 'back', turns: 1 });
    expect(landing.off / DEGREES).toBeCloseTo(20, 5);
    expect(judgeFlip(at(-2 * Math.PI - 60 * DEGREES)).off / DEGREES).toBeCloseTo(60, 5);
  });

  it('is upright with no turns when no flip was started', () => {
    expect(judgeFlip(restingFlip())).toEqual({ off: 0, direction: null, turns: 0 });
  });
});

describe('flipPoints', () => {
  it('pays for each whole flip', () => {
    expect(flipPoints({ off: 0, direction: 'front', turns: 1 })).toBe(FLIP.points);
    expect(flipPoints({ off: 0, direction: 'back', turns: 0 })).toBe(0);
  });
});

describe('corkTilt', () => {
  const flipping = fly(takeOffFlip(KICKER_POP), FRONT, 0.2);

  it('tilts the flip axis toward a spin turning during the flip', () => {
    expect(corkTilt(flipping, 6)).toBeCloseTo(FLIP.corkTilt, 5);
    expect(corkTilt(flipping, -6)).toBeCloseTo(-FLIP.corkTilt, 5);
    expect(FLIP.corkTilt).toBeCloseTo((30 * Math.PI) / 180, 5);
  });

  it('keeps the axis level with no flip or no real spin', () => {
    expect(corkTilt(takeOffFlip(KICKER_POP), 6)).toBe(0);
    expect(corkTilt(flipping, 0.5)).toBe(0);
  });
});

describe('easeCork', () => {
  it('eases toward the tilt instead of jumping, and settles there', () => {
    const first = easeCork(0, FLIP.corkTilt, STEP);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(FLIP.corkTilt / 2);
    let tilt = 0;
    for (let t = 0; t < 1; t += STEP) tilt = easeCork(tilt, FLIP.corkTilt, STEP);
    expect(tilt).toBeCloseTo(FLIP.corkTilt, 3);
  });
});
