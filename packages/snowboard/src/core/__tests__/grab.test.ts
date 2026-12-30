import { describe, expect, it } from 'vitest';

import {
  GRAB,
  grabClip,
  grabInAir,
  grabPoints,
  restingGrab,
  riderClip,
  takeOffGrab,
} from '../grab.ts';
import type { Phase, Run } from '../run.ts';

const STEP = 1 / 60;

function holdFor(seconds: number, request: Parameters<typeof grabInAir>[1]) {
  let grab = takeOffGrab(null);
  for (let t = 0; t < seconds - 1e-9; t += STEP) grab = grabInAir(grab, request, STEP);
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
    let grab = takeOffGrab('melon');
    grab = grabInAir(grab, 'melon', STEP);
    expect(grab.kind).toBeNull();
    grab = grabInAir(grab, null, STEP);
    grab = grabInAir(grab, 'melon', STEP);
    expect(grab.kind).toBe('melon');
  });

  it('keeps the kind chosen at the press while the same button stays down', () => {
    let grab = grabInAir(takeOffGrab(null), 'nose', STEP);
    grab = grabInAir(grab, 'indy', STEP);
    expect(grab).toMatchObject({ kind: 'nose', holding: true });
  });

  it('ends the grab when its button is let go and allows no second grab', () => {
    let grab = holdFor(0.4, 'tail');
    grab = grabInAir(grab, null, STEP);
    const seconds = grab.seconds;
    grab = grabInAir(grab, 'indy', STEP);
    expect(grab).toMatchObject({ kind: 'tail', holding: false, seconds });
  });

  it('ends an indy when only the brake is down, since that is another button', () => {
    let grab = grabInAir(takeOffGrab(null), 'indy', STEP);
    grab = grabInAir(grab, 'melon', STEP);
    expect(grab).toMatchObject({ kind: 'indy', holding: false });
  });
});

describe('grabPoints', () => {
  it('pays the base and a rate per second once the grab is long enough', () => {
    let grab = holdFor(0.5 + STEP, 'nose');
    grab = grabInAir(grab, null, STEP);
    expect(grabPoints(grab)).toBe(Math.round(GRAB.points.nose + GRAB.perSecond * grab.seconds));
  });

  it('pays nothing for a grab shorter than the minimum', () => {
    let grab = holdFor(GRAB.minSeconds / 2, 'indy');
    grab = grabInAir(grab, null, STEP);
    expect(grabPoints(grab)).toBe(0);
  });

  it('pays nothing for a grab still held at touchdown', () => {
    expect(grabPoints(holdFor(1, 'indy'))).toBe(0);
  });

  it('pays nothing without a grab', () => {
    expect(grabPoints(restingGrab())).toBe(0);
  });
});

describe('grabClip', () => {
  it('shows the grab clip only while the grab is held', () => {
    expect(grabClip(holdFor(0.2, 'melon'))).toBe('grab_melon');
    expect(grabClip(grabInAir(holdFor(0.2, 'melon'), null, STEP))).toBeNull();
    expect(grabClip(restingGrab())).toBeNull();
  });
});

describe('riderClip', () => {
  const run = (phase: Phase): Run => ({ phase, phaseSeconds: 0, time: 0 });

  it('shows a held grab in the air', () => {
    expect(riderClip(run('air'), holdFor(0.2, 'tail'))).toBe('grab_tail');
  });

  it('shows the phase clip otherwise', () => {
    expect(riderClip(run('air'), restingGrab())).toBe('jump');
    expect(riderClip(run('landed'), holdFor(0.2, 'tail'))).toBe('landing');
  });
});
