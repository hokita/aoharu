import { describe, expect, it } from 'vitest';
import {
  butterSpin,
  PRESS,
  type Press,
  pressPoints,
  pressStep,
  pressTrick,
  restingPress,
} from '../press.ts';

const STEP = 1 / 60;
const DEGREES = Math.PI / 180;
const FAST = 8;
const nose = { nose: true, tail: false, deliberate: true };
const none = { nose: false, tail: false, deliberate: false };
const drifting = { nose: true, tail: false, deliberate: false };

function hold(press: Press, input: typeof nose, seconds: number, speed = FAST) {
  let current = press;
  for (let t = 0; t < seconds; t += STEP)
    current = pressStep(current, input, speed, true, STEP).press;
  return current;
}

describe('pressStep', () => {
  it('needs a deliberate push to start, but keeps a started press while the push drifts', () => {
    expect(hold(restingPress(), drifting, 0.2).end).toBeNull();
    const pressed = hold(restingPress(), nose, 0.1);
    expect(hold(pressed, drifting, 0.3).end).toBe('nose');
  });

  it('starts a nose or tail press on the snow at its minimum speed or faster', () => {
    expect(hold(restingPress(), nose, 0.1).end).toBe('nose');
    expect(hold(restingPress(), { nose: false, tail: true, deliberate: true }, 0.1).end).toBe(
      'tail',
    );
    expect(hold(restingPress(), nose, 0.1, PRESS.minSpeed - 0.5).end).toBeNull();
  });

  it('starts below push-off speed, from 3 m/s', () => {
    expect(hold(restingPress(), nose, 0.1, 3.2).end).toBe('nose');
    expect(hold(restingPress(), nose, 0.1, 2.8).end).toBeNull();
  });

  it('pays a press held for 0.45 s', () => {
    const press = hold(restingPress(), nose, 0.45);
    expect(
      pressPoints({ end: 'nose', seconds: press.seconds, halfTurns: 0, nollie: false }),
    ).toBeGreaterThan(0);
  });

  it('does not start in the air', () => {
    expect(pressStep(restingPress(), nose, FAST, false, STEP).press.end).toBeNull();
  });

  it('counts the seconds held and hands back the finished press on release', () => {
    const pressed = hold(restingPress(), nose, 0.8);
    expect(pressed.seconds).toBeCloseTo(0.8, 1);
    const released = pressStep(pressed, none, FAST, true, STEP);
    expect(released.press.end).toBeNull();
    expect(released.done).toMatchObject({ end: 'nose' });
  });

  it('keeps a press going when she slows below push-off speed', () => {
    const pressed = hold(restingPress(), nose, 0.3);
    expect(hold(pressed, nose, 0.3, 1).end).toBe('nose');
  });
});

describe('butterSpin', () => {
  it('pivots the board flat toward the pushed side at up to the butter rate', () => {
    let spin = { angle: 0, rate: 0 };
    for (let t = 0; t < 1; t += STEP) spin = butterSpin(spin, 1, STEP);
    expect(spin.rate).toBeCloseTo(-PRESS.butterRate, 1);
    expect(spin.angle).toBeLessThan(-200 * DEGREES);
  });
});

describe('pressPoints', () => {
  it('pays a press held long enough, plus half the air spin points for a butter', () => {
    const trick = pressTrick({ end: 'nose', seconds: 1, startAngle: 0 }, Math.PI);
    expect(trick.halfTurns).toBe(1);
    expect(pressPoints(trick)).toBe(PRESS.base + PRESS.perSecond + 150);
  });

  it('pays nothing for a press held less than the minimum', () => {
    const trick = pressTrick({ end: 'tail', seconds: PRESS.minSeconds - 0.1, startAngle: 0 }, 0);
    expect(pressPoints(trick)).toBe(0);
  });

  it('pays the nollie bonus for a jump popped from a nose press', () => {
    const trick = { ...pressTrick({ end: 'nose', seconds: 0.2, startAngle: 0 }, 0), nollie: true };
    expect(pressPoints(trick)).toBe(PRESS.nollieBonus);
  });
});
