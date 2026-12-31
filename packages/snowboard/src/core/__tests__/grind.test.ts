import { describe, expect, it } from 'vitest';

import { featurePoint, type Rail } from '../course.ts';
import {
  GRIND,
  type Grind,
  grindPlace,
  grindPoints,
  grindPressStep,
  grindStep,
  grindVelocity,
  snapOn,
} from '../grind.ts';
import { RAILS } from '../railShape.ts';

const STEP = 1 / 60;
const DEGREES = Math.PI / 180;
const box: Rail = { kind: 'box', x: 0, z: 100, yaw: 0 };
const rail: Rail = { kind: 'rail', x: 3, z: 200, yaw: 0.1 };
const SPEED = 10;

function over(feature: Rail, across: number, along: number, height: number) {
  const spot = featurePoint(feature, across, along);
  return { x: spot.x, y: RAILS[feature.kind].top + height, z: spot.z };
}

const falling = (yaw: number, speed = SPEED) => ({
  x: Math.sin(yaw) * speed,
  y: -1,
  z: Math.cos(yaw) * speed,
});

function grindFor(grind: Grind, edge: (g: Grind) => number, seconds: number) {
  let current = grind;
  let slipped = false;
  let ended = false;
  for (let t = 0; t < seconds && !slipped && !ended; t += STEP) {
    const next = grindStep(current, edge(current), STEP);
    current = next.grind;
    slipped = next.slipped;
    ended = next.ended;
  }
  return { grind: current, slipped, ended, seconds: current.seconds };
}

const steerBack = (g: Grind) => Math.max(-1, Math.min(1, -3 * g.balance));

const onBox = (across = 0, spin = 0) => snapOn([box], over(box, across, 1, 0.05), falling(0), spin);

describe('snapOn', () => {
  it('snaps onto a box from above, coming down along it', () => {
    const grind = onBox();
    expect(grind).toMatchObject({ rail: box, slide: false });
    expect(grind?.along).toBeCloseTo(1, 1);
    expect(grind?.speed).toBeCloseTo(SPEED, 0);
  });

  it('takes a boardslide when the board is across the box', () => {
    expect(onBox(0, 90 * DEGREES)?.slide).toBe(true);
    expect(onBox(0, -80 * DEGREES)?.slide).toBe(true);
    expect(onBox(0, 180 * DEGREES)?.slide).toBe(false);
  });

  it('misses at a board angle between along and across', () => {
    expect(onBox(0, 45 * DEGREES)).toBeNull();
  });

  it('misses outside the snap width, below the top, too high, or going up', () => {
    const { snap, top } = RAILS.box;
    expect(onBox(snap + 0.05)).toBeNull();
    expect(snapOn([box], over(box, 0, 1, -0.3), falling(0), 0)).toBeNull();
    expect(snapOn([box], over(box, 0, 1, 0.5), falling(0), 0)).toBeNull();
    expect(snapOn([box], over(box, 0, 1, 0.05), { x: 0, y: 1, z: SPEED }, 0)).toBeNull();
    expect(top).toBeGreaterThan(0);
  });

  it('snaps on coming in up to 35° off the line, with the board up to 40° off', () => {
    expect(snapOn([box], over(box, 0, 1, 0.05), falling(32 * DEGREES), 0)).not.toBeNull();
    expect(onBox(0, 38 * DEGREES)?.slide).toBe(false);
    expect(onBox(0, 52 * DEGREES)?.slide).toBe(true);
  });

  it('misses when travelling across the line', () => {
    expect(snapOn([box], over(box, 0, 1, 0.05), falling(40 * DEGREES), 0)).toBeNull();
  });

  it('snaps onto a rail at its own yaw and narrower width', () => {
    expect(snapOn([rail], over(rail, 0.15, 2, 0), falling(0.1), 0)?.rail).toBe(rail);
    expect(snapOn([rail], over(rail, 0.33, 2, 0), falling(0.1), 0)).toBeNull();
  });

  it('starts the balance off to the side she landed on', () => {
    const left = onBox(-0.3);
    const right = onBox(0.3);
    expect(left?.balance).toBeLessThan(0);
    expect(right?.balance).toBeGreaterThan(0);
    expect(onBox(0)?.balance).toBe(0);
  });
});

describe('grindStep', () => {
  const start = () => onBox(0.1) as Grind;

  it('slides along the top, slowing with friction', () => {
    const { grind } = grindFor(start(), () => 0, 0.3);
    expect(grind.along).toBeGreaterThan(start().along + 2);
    expect(grind.speed).toBeCloseTo(SPEED - 0.3 * GRIND.friction, 1);
  });

  it('slips off when nobody balances her, later than the 0.47 s it used to take', () => {
    const slow = { ...(onBox(0.2) as Grind), speed: 4 };
    const left = grindFor(slow, () => 0, 5);
    expect(left.slipped).toBe(true);
    expect(left.seconds).toBeGreaterThan(0.6);
  });

  it('stays on to the end when the balance is pushed back', () => {
    const slow = { ...(onBox(0.2) as Grind), speed: 7 };
    const result = grindFor(slow, steerBack, 5);
    expect(result.slipped).toBe(false);
    expect(result.ended).toBe(true);
  });

  it('stalls before the end of the box when she gets on too slowly to slide its length', () => {
    const crawling = { ...(onBox(0) as Grind), speed: 5 };
    const result = grindFor(crawling, steerBack, 20);
    expect(result.slipped).toBe(true);
    expect(result.grind.along).toBeLessThan(RAILS.box.length);
  });

  it('ends at the far end of the feature', () => {
    const { grind, ended } = grindFor(start(), steerBack, 5);
    expect(ended).toBe(true);
    expect(grind.along).toBeGreaterThanOrEqual(RAILS.box.length);
  });

  it('moves the balance the way the stick or key is pushed', () => {
    const level = { ...(onBox(0) as Grind), speed: 4 };
    expect(grindFor(level, () => 1, 0.1).grind.balance).toBeGreaterThan(0);
    expect(grindFor(level, () => -1, 0.1).grind.balance).toBeLessThan(0);
  });

  it('slips her off the feature when she stalls before its end', () => {
    const slow = { ...start(), speed: 0.6 };
    const stalled = grindFor(slow, steerBack, 2);
    expect(stalled.slipped).toBe(true);
    expect(stalled.ended).toBe(false);
  });
});

describe('grindPlace and grindVelocity', () => {
  it('holds her on the top line, moving along it', () => {
    const grind = { ...(onBox(0.2) as Grind), along: 3 };
    const place = grindPlace(grind);
    const line = featurePoint(box, 0, 3);
    expect(place.x).toBeCloseTo(line.x);
    expect(place.z).toBeCloseTo(line.z);
    expect(place.y).toBeCloseTo(RAILS.box.top);
    const velocity = grindVelocity(grind);
    expect(velocity.y).toBe(0);
    expect(Math.hypot(velocity.x, velocity.z)).toBeCloseTo(grind.speed);
  });
});

describe('grindPoints', () => {
  it('pays a base and a rate for the time on it, more on a rail and in a boardslide', () => {
    const box50 = { kind: 'box' as const, slide: false, seconds: 1, press: null };
    expect(grindPoints(box50)).toBe(GRIND.points.box.base + GRIND.points.box.perSecond);
    expect(grindPoints({ ...box50, kind: 'rail' })).toBeGreaterThan(grindPoints(box50));
    expect(grindPoints({ ...box50, slide: true })).toBe(
      Math.round(grindPoints(box50) * GRIND.slideBonus),
    );
  });
});

describe('rail snap width', () => {
  it('catches her up to 0.3 m off the rail line', () => {
    expect(RAILS.rail.snap).toBeCloseTo(0.3, 5);
    expect(snapOn([rail], over(rail, 0.28, 1, 0.05), falling(rail.yaw), 0)).not.toBeNull();
    expect(snapOn([rail], over(rail, 0.33, 1, 0.05), falling(rail.yaw), 0)).toBeNull();
  });
});

describe('grindPressStep', () => {
  const nose = { nose: true, tail: false, deliberate: true };
  const drifting = { nose: true, tail: false, deliberate: false };
  const none = { nose: false, tail: false, deliberate: false };
  const start = () => onBox() as Grind;
  const pressFor = (grind: Grind, input: typeof nose, seconds: number) => {
    let current = grind;
    for (let t = 0; t < seconds; t += STEP) current = grindPressStep(current, input, STEP);
    return current;
  };

  it('starts a press on a deliberate push, never on a drifting one', () => {
    expect(pressFor(start(), nose, 0.1).press).toBe('nose');
    expect(pressFor(start(), drifting, 0.1).press).toBeNull();
  });

  it('counts the press once it has been held for its minimum, and keeps it after letting go', () => {
    expect(pressFor(start(), nose, GRIND.pressSeconds - 0.05).pressed).toBeNull();
    const held = pressFor(start(), nose, GRIND.pressSeconds + 0.02);
    expect(held.pressed).toBe('nose');
    expect(pressFor(held, none, 0.2)).toMatchObject({ press: null, pressed: 'nose' });
  });

  it('pays a counted press 1.3 times', () => {
    const plain = grindPoints({ kind: 'box', slide: false, seconds: 1, press: null });
    expect(grindPoints({ kind: 'box', slide: false, seconds: 1, press: 'tail' })).toBe(
      Math.round(plain * GRIND.pressBonus),
    );
    expect(GRIND.pressBonus).toBeCloseTo(1.3, 5);
  });
});
