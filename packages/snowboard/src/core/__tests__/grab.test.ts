import { describe, expect, it } from 'vitest';

import {
  GRAB,
  type GrabInput,
  type GrabKind,
  grabClip,
  grabInAir,
  grabPoints,
  restingGrab,
  riderClip,
  takeOffGrab,
} from '../grab.ts';
import type { Phase, Run } from '../run.ts';

const STEP = 1 / 60;

function press(kind: GrabKind | null): GrabInput {
  return { request: kind, jump: kind !== null && kind !== 'melon', brake: kind === 'melon' };
}

function holdFor(seconds: number, request: GrabKind | null) {
  let grab = takeOffGrab(press(null));
  for (let t = 0; t < seconds - 1e-9; t += STEP) grab = grabInAir(grab, press(request), STEP);
  return grab;
}

describe('grabInAir', () => {
  it('starts a grab on a press made in the air and times it while held', () => {
    const grab = holdFor(0.5, 'indy');
    expect(grab.kind).toBe('indy');
    expect(grab.holding).toBe(true);
    expect(grab.seconds).toBeCloseTo(0.5 - STEP, 5);
  });

  it('ignores a button still held from the take-off until it is let go', () => {
    let grab = takeOffGrab(press('melon'));
    grab = grabInAir(grab, press('melon'), STEP);
    expect(grab.kind).toBeNull();
    grab = grabInAir(grab, press(null), STEP);
    grab = grabInAir(grab, press('melon'), STEP);
    expect(grab.kind).toBe('melon');
  });

  it('keeps the kind chosen at the press while the same button stays down', () => {
    let grab = grabInAir(takeOffGrab(press(null)), press('nose'), STEP);
    grab = grabInAir(grab, press('indy'), STEP);
    expect(grab).toMatchObject({ kind: 'nose', holding: true });
  });

  it('ends the grab when its button is let go and allows no second grab', () => {
    let grab = holdFor(0.4, 'tail');
    grab = grabInAir(grab, press(null), STEP);
    const seconds = grab.seconds;
    grab = grabInAir(grab, press('indy'), STEP);
    expect(grab).toMatchObject({ kind: 'tail', holding: false, seconds });
  });

  it('keeps a melon held on the brake when the jump button joins it', () => {
    let grab = grabInAir(takeOffGrab(press(null)), press('melon'), STEP);
    grab = grabInAir(grab, { request: 'indy', jump: true, brake: true }, STEP);
    expect(grab).toMatchObject({ kind: 'melon', holding: true });
  });

  it('ends an indy when only the brake is down, since that is another button', () => {
    let grab = grabInAir(takeOffGrab(press(null)), press('indy'), STEP);
    grab = grabInAir(grab, press('melon'), STEP);
    expect(grab).toMatchObject({ kind: 'indy', holding: false });
  });
});

describe('grabPoints', () => {
  it('pays the base and a rate per second once the grab is long enough', () => {
    let grab = holdFor(0.5 + STEP, 'nose');
    grab = grabInAir(grab, press(null), STEP);
    expect(grabPoints(grab)).toBe(Math.round(GRAB.points.nose + GRAB.perSecond * grab.seconds));
  });

  it('pays nothing for a grab shorter than the minimum', () => {
    let grab = holdFor(GRAB.minSeconds / 2, 'indy');
    grab = grabInAir(grab, press(null), STEP);
    expect(grabPoints(grab)).toBe(0);
  });

  it('pays half for a grab still held at touchdown', () => {
    const released = grabInAir(holdFor(1, 'indy'), press(null), STEP);
    expect(grabPoints(holdFor(1, 'indy'))).toBe(Math.round(grabPoints(released) / 2));
  });

  it('pays a grab held for a fifth of a second', () => {
    const grab = grabInAir(holdFor(0.22, 'indy'), press(null), STEP);
    expect(grabPoints(grab)).toBeGreaterThan(0);
  });

  it('pays nothing without a grab', () => {
    expect(grabPoints(restingGrab())).toBe(0);
  });
});

describe('grabClip', () => {
  it('shows the grab clip only while the grab is held', () => {
    expect(grabClip(holdFor(0.2, 'melon'))).toBe('grab_melon');
    expect(grabClip(grabInAir(holdFor(0.2, 'melon'), press(null), STEP))).toBeNull();
    expect(grabClip(restingGrab())).toBeNull();
  });
});

describe('riderClip', () => {
  const run = (phase: Phase): Run => ({ phase, phaseSeconds: 0, time: 0 });

  it('shows a held grab in the air', () => {
    expect(riderClip(run('air'), holdFor(0.2, 'tail'), null, false)).toBe('grab_tail');
  });

  it('shows the press clip while she presses on the snow', () => {
    expect(riderClip(run('riding'), restingGrab(), 'nose', false)).toBe('press_nose');
    expect(riderClip(run('riding'), restingGrab(), 'tail', false)).toBe('press_tail');
    expect(riderClip(run('landed'), restingGrab(), 'tail', false)).toBe('landing');
  });

  it('shows the press clip while she presses on a rail or box', () => {
    expect(riderClip(run('grind'), restingGrab(), 'nose', false)).toBe('press_nose');
    expect(riderClip(run('grind'), restingGrab(), null, false)).toBe('grind');
  });

  it('shows the brake clip while she skids on the snow', () => {
    expect(riderClip(run('riding'), restingGrab(), null, true)).toBe('brake');
  });

  it('lets the landing absorb finish before the brake pose', () => {
    expect(riderClip(run('landed'), restingGrab(), null, true)).toBe('landing');
  });

  it('keeps the press clip when a press and a skid overlap', () => {
    expect(riderClip(run('riding'), restingGrab(), 'tail', true)).toBe('press_tail');
  });

  it('shows the phase clip otherwise', () => {
    expect(riderClip(run('air'), restingGrab(), null, false)).toBe('jump');
    expect(riderClip(run('landed'), holdFor(0.2, 'tail'), null, false)).toBe('landing');
  });
});
