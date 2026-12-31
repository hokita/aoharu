import { describe, expect, it } from 'vitest';
import { PISTE_HALF_WIDTH } from '../course.ts';
import { restingGrabInput } from '../grab.ts';
import { type Intent, stickEdge } from '../input.ts';
import {
  contactEvent,
  groundSpeed,
  OLLIE_HEIGHT,
  PUSH_OFF_SPEED,
  SLOPE_GRAVITY,
  steer,
  TOP_SPEED,
  TURN_RATE,
  type Vec3,
} from '../ride.ts';

const STEP = 1 / 60;
const intent = (over: Partial<Intent> = {}): Intent => ({
  edge: 0,
  crouch: false,
  jump: null,
  skid: false,
  grab: restingGrabInput(),
  flip: { front: false, back: false, grabbing: false },
  press: { nose: false, tail: false, deliberate: false },
  ...over,
});

type Board = { heading: number; velocity: Vec3 };

function onSlope(seconds: number, over: Partial<Intent>, from: Board): Board {
  let board = from;
  for (let t = 0; t < seconds; t += STEP) {
    const pulled = {
      x: board.velocity.x,
      y: 0,
      z: board.velocity.z + SLOPE_GRAVITY.z * STEP,
    };
    board = steer(board.heading, intent(over), { velocity: pulled, grounded: true }, STEP);
  }
  return board;
}

const downhill = (speed: number): Board => ({ heading: 0, velocity: { x: 0, y: 0, z: speed } });

describe('steer', () => {
  it('gathers speed down the fall line from the push-off up to a top speed', () => {
    expect(groundSpeed(onSlope(2, {}, downhill(PUSH_OFF_SPEED)).velocity)).toBeGreaterThan(
      PUSH_OFF_SPEED + 1,
    );
    const settled = groundSpeed(onSlope(90, {}, downhill(PUSH_OFF_SPEED)).velocity);
    expect(settled).toBeLessThanOrEqual(TOP_SPEED);
    expect(settled).toBeGreaterThan(TOP_SPEED - 0.5);
  });

  it('keeps the board running along its heading, dropping any sideways slide', () => {
    const board = steer(0, intent(), { velocity: { x: 3, y: 0, z: 10 }, grounded: true }, STEP);
    expect(board.velocity.x).toBe(0);
    expect(board.velocity.z).toBeGreaterThan(9.9);
  });

  it('turns toward the edge side: right edge heads to −x when facing +z', () => {
    expect(onSlope(1, { edge: 1 }, downhill(8)).heading).toBeLessThan(-0.5);
    expect(onSlope(1, { edge: -1 }, downhill(8)).heading).toBeGreaterThan(0.5);
  });

  it('pays speed for carving', () => {
    const motion = { velocity: { x: 0, y: 0, z: 12 }, grounded: true };
    const straight = groundSpeed(steer(0, intent(), motion, STEP).velocity);
    const carving = groundSpeed(steer(0, intent({ edge: 1 }), motion, STEP).velocity);
    expect(carving).toBeLessThan(straight);
  });

  it('stops facing up the slope, never riding backwards', () => {
    const uphill = onSlope(5, {}, { heading: Math.PI, velocity: { x: 0, y: 0, z: -6 } });
    expect(groundSpeed(uphill.velocity)).toBe(0);
  });

  it('brakes to a stop, then the slope picks speed back up', () => {
    const braked = onSlope(3, { skid: true }, downhill(12));
    expect(groundSpeed(braked.velocity)).toBe(0);
    expect(groundSpeed(onSlope(1, {}, braked).velocity)).toBeGreaterThan(0.5);
  });

  it('turns no faster than the top turn rate, and slower the faster she rides', () => {
    const turnAt = (speed: number) => -onSlope(STEP, { edge: 1 }, downhill(speed)).heading / STEP;
    expect(turnAt(1)).toBeLessThanOrEqual(TURN_RATE);
    expect(turnAt(15)).toBeLessThan(turnAt(5));
    expect(turnAt(5)).toBeLessThan(turnAt(1));
  });

  it('stays on the piste and facing downhill after holding the stick at 0.67 for 1.5 s', () => {
    let board = downhill(12);
    let x = 0;
    for (let t = 0; t < 1.5; t += STEP) {
      board = onSlope(STEP, { edge: stickEdge(0.67) }, board);
      x += board.velocity.x * STEP;
    }
    expect(Math.abs(x)).toBeLessThan(PISTE_HALF_WIDTH / 2);
    expect(Math.abs(board.heading)).toBeLessThan(Math.PI / 4);
  });

  it('pops ollies from a tap at the lowest height up to a full charge at the highest', () => {
    const motion = { velocity: { x: 0, y: 0, z: 8 }, grounded: true };
    const height = (jump: number) => {
      const up = steer(0, intent({ jump }), motion, STEP).velocity.y;
      return (up * up) / (2 * -SLOPE_GRAVITY.y);
    };
    expect(height(0)).toBeCloseTo(OLLIE_HEIGHT.tap, 5);
    expect(height(1)).toBeCloseTo(OLLIE_HEIGHT.full, 5);
    expect(OLLIE_HEIGHT.full).toBe(0.7);
  });

  it('pops upward on a jump, harder the longer the crouch was held', () => {
    const motion = { velocity: { x: 0, y: 0, z: 8 }, grounded: true };
    const quick = steer(0, intent({ jump: 0 }), motion, STEP);
    const charged = steer(0, intent({ jump: 1 }), motion, STEP);
    expect(quick.velocity.y).toBeGreaterThan(2);
    expect(charged.velocity.y).toBeGreaterThan(quick.velocity.y);
  });

  it('leaves the air to physics: no steering, no jump, no drag', () => {
    const motion = { velocity: { x: 1, y: 3, z: 8 }, grounded: false };
    const board = steer(0.2, intent({ edge: 1, jump: 1, skid: true }), motion, STEP);
    expect(board).toEqual({ heading: 0.2, velocity: motion.velocity });
  });
});

describe('contactEvent', () => {
  const ground = { grounded: true, hit: false, sketchy: false };
  const air = { grounded: false, hit: false, sketchy: false };
  const rolling = { wasGrounded: true, impact: 0, jumped: false };
  const flying = { wasGrounded: false, impact: -6, jumped: false };

  it('takes off when the snow drops away or the rider jumps', () => {
    expect(contactEvent(rolling, air)).toBe('takeoff');
    expect(contactEvent({ ...rolling, jumped: true }, ground)).toBe('takeoff');
    expect(contactEvent(rolling, ground)).toBeNull();
  });

  it('lands clean from an ordinary drop, sketchy from a hard one, and crashes only past 15 m/s', () => {
    expect(contactEvent(flying, ground)).toBe('clean-landing');
    expect(contactEvent({ ...flying, impact: -14 }, ground)).toBe('sketchy-landing');
    expect(contactEvent({ ...flying, impact: -16 }, ground)).toBe('crash');
    expect(contactEvent(flying, air)).toBeNull();
  });

  it('lands sketchy when the trick came down sketchy', () => {
    expect(contactEvent(flying, { ...ground, sketchy: true })).toBe('sketchy-landing');
  });

  it('crashes on hitting a pine, pole or the netting, whatever else happened', () => {
    expect(contactEvent({ ...rolling, jumped: true }, { ...ground, hit: true })).toBe('crash');
  });
});
