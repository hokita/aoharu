import { describe, expect, it } from 'vitest';

import {
  chargeOf,
  EDGE_RAMP_SECONDS,
  type InputFrame,
  joystickReading,
  readInput,
  restingInput,
  STICK_DEAD_ZONE,
  stickEdge,
  swallowCrouch,
} from '../input.ts';

const STEP = 1 / 60;
const frame = (over: Partial<InputFrame> = {}): InputFrame => ({
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
  ...over,
});

function hold(over: Partial<InputFrame>, seconds: number) {
  let state = restingInput();
  let intent = readInput(state, frame(over), STEP).intent;
  for (let t = 0; t < seconds; t += STEP) {
    const read = readInput(state, frame(over), STEP);
    state = read.state;
    intent = read.intent;
  }
  return { state, intent };
}

describe('readInput', () => {
  it('ramps the edge toward a held arrow key instead of snapping', () => {
    const early = hold({ keys: new Set(['ArrowRight']) }, EDGE_RAMP_SECONDS / 2);
    expect(early.intent.edge).toBeGreaterThan(0.3);
    expect(early.intent.edge).toBeLessThan(0.7);
    expect(hold({ keys: new Set(['KeyA']) }, EDGE_RAMP_SECONDS * 2).intent.edge).toBe(-1);
  });

  it('takes the edge from the joystick through the response curve, clamped to full', () => {
    expect(readInput(restingInput(), frame({ stick: 0.5 }), STEP).intent.edge).toBe(stickEdge(0.5));
    expect(readInput(restingInput(), frame({ stick: -1.4 }), STEP).intent.edge).toBe(-1);
  });

  it('jumps when a held crouch is released, stronger the longer it was held', () => {
    const crouched = hold({ keys: new Set(['Space']) }, 0.3);
    expect(crouched.intent.crouch).toBe(true);
    const released = readInput(crouched.state, frame(), STEP).intent;
    expect(released.jump).toBeCloseTo(0.5, 1);
  });

  it('pops the smallest ollie from a quick tap', () => {
    const tapped = hold({ keys: new Set(['Space']) }, 0.05);
    const jump = readInput(tapped.state, frame(), STEP).intent.jump;
    expect(jump).toBeGreaterThan(0);
    expect(jump).toBeLessThan(0.15);
  });

  it('does not jump without a crouch', () => {
    expect(readInput(restingInput(), frame(), STEP).intent.jump).toBeNull();
  });

  it('reports the charge of a held crouch from empty to full', () => {
    expect(chargeOf(restingInput())).toBe(0);
    expect(chargeOf(hold({ jumpHeld: true }, 0.3).state)).toBeCloseTo(0.5, 1);
    expect(chargeOf(hold({ jumpHeld: true }, 2).state)).toBe(1);
  });

  it('crouches while JUMP is held and jumps on release', () => {
    const held = hold({ jumpHeld: true }, 0.6);
    expect(held.intent.crouch).toBe(true);
    expect(readInput(held.state, frame(), STEP).intent.jump).toBe(1);
  });

  it('skids on the down key or while BRAKE is held', () => {
    expect(readInput(restingInput(), frame({ keys: new Set(['KeyS']) }), STEP).intent.skid).toBe(
      true,
    );
    expect(readInput(restingInput(), frame({ brakeHeld: true }), STEP).intent.skid).toBe(true);
  });
});

describe('stickEdge', () => {
  it('ignores the stick inside the dead zone', () => {
    expect(stickEdge(0)).toBe(0);
    expect(stickEdge(STICK_DEAD_ZONE)).toBe(0);
    expect(stickEdge(-STICK_DEAD_ZONE / 2)).toBe(0);
  });

  it('reaches full edge at full stick on both sides', () => {
    expect(stickEdge(1)).toBe(1);
    expect(stickEdge(-1)).toBe(-1);
  });

  it('is gentle near the centre and steeper toward the rim', () => {
    expect(stickEdge(0.67)).toBeLessThan(0.5);
    expect(stickEdge(0.67)).toBeGreaterThan(0.4);
    expect(stickEdge(0.9) - stickEdge(0.8)).toBeGreaterThan(stickEdge(0.3) - stickEdge(0.2));
  });

  it('rises without a step as the stick leaves the dead zone', () => {
    expect(stickEdge(STICK_DEAD_ZONE + 0.01)).toBeLessThan(0.01);
  });
});

describe('swallowCrouch', () => {
  it('holds back a crouch already held until it is let go, then reads presses again', () => {
    const space = frame({ keys: new Set(['Space']) });
    let state = swallowCrouch(restingInput());
    for (let t = 0; t < 0.4; t += STEP) {
      const read = readInput(state, space, STEP);
      expect(read.intent.crouch).toBe(false);
      state = read.state;
    }
    const letGo = readInput(state, frame(), STEP);
    expect(letGo.intent.jump).toBeNull();
    let next = letGo.state;
    for (let t = 0; t < 0.3; t += STEP) next = readInput(next, space, STEP).state;
    expect(readInput(next, frame(), STEP).intent.jump).not.toBeNull();
  });
});

describe('grab input', () => {
  const grabOf = (over: Partial<InputFrame>) =>
    readInput(restingInput(), frame(over), STEP).intent.grab;

  it('reads Space or JUMP as the jump button and Shift or BRAKE as the grab button', () => {
    expect(grabOf({ keys: new Set(['Space']) })).toMatchObject({ jump: true, grab: false });
    expect(grabOf({ jumpHeld: true })).toMatchObject({ jump: true, grab: false });
    expect(grabOf({ keys: new Set(['ShiftLeft']) })).toMatchObject({ jump: false, grab: true });
    expect(grabOf({ brakeHeld: true })).toMatchObject({ jump: false, grab: true });
  });

  it('never grabs on down alone, so down stays the back flip', () => {
    expect(grabOf({ keys: new Set(['ArrowDown']) })).toMatchObject({ jump: false, grab: false });
    expect(grabOf({ keys: new Set(['KeyS']) })).toMatchObject({ jump: false, grab: false });
  });

  it('reads the direction from the arrows or the stick', () => {
    expect(grabOf({ keys: new Set(['ShiftLeft', 'ArrowUp']) })).toMatchObject({ up: true });
    expect(grabOf({ keys: new Set(['Space', 'ArrowDown']) })).toMatchObject({ down: true });
    expect(grabOf({ keys: new Set(['ShiftLeft', 'ArrowLeft']) })).toMatchObject({ side: 'left' });
    expect(grabOf({ keys: new Set(['ShiftLeft', 'KeyD']) })).toMatchObject({ side: 'right' });
    expect(grabOf({ brakeHeld: true, lift: 0.8 })).toMatchObject({ up: true, down: false });
    expect(grabOf({ brakeHeld: true, lift: -0.8 })).toMatchObject({ down: true });
    expect(grabOf({ brakeHeld: true, stick: -0.7 })).toMatchObject({ side: 'left' });
    expect(grabOf({ brakeHeld: true, stick: 0.3, lift: 0.2 })).toMatchObject({
      up: false,
      down: false,
      side: null,
    });
  });
});

describe('flip input', () => {
  const flipOf = (over: Partial<InputFrame>) =>
    readInput(restingInput(), frame(over), STEP).intent.flip;

  it('reads up and down on the keyboard as front and back', () => {
    expect(flipOf({ keys: new Set(['ArrowUp']) })).toEqual({
      front: true,
      back: false,
      grabbing: false,
    });
    expect(flipOf({ keys: new Set(['KeyS']) })).toEqual({
      front: false,
      back: true,
      grabbing: false,
    });
    expect(flipOf({})).toEqual({ front: false, back: false, grabbing: false });
    expect(flipOf({ keys: new Set(['ShiftLeft', 'ArrowDown']) })).toMatchObject({ grabbing: true });
    expect(flipOf({ brakeHeld: true })).toMatchObject({ grabbing: true });
  });

  it('takes a shorter stick push than a grab does, so a diagonal push still flips', () => {
    expect(flipOf({ lift: 0.4 })).toMatchObject({ front: true, back: false });
    expect(flipOf({ lift: -0.4 })).toMatchObject({ front: false, back: true });
    expect(flipOf({ lift: 0.2 })).toMatchObject({ front: false, back: false });
  });
});

describe('press input', () => {
  const pressOf = (over: Partial<InputFrame>) =>
    readInput(restingInput(), frame(over), STEP).intent.press;

  it('reads up as a nose press and either Shift as a tail press, leaving down to the brake', () => {
    expect(pressOf({ keys: new Set(['ArrowUp']) })).toEqual({
      nose: true,
      tail: false,
      deliberate: true,
    });
    expect(pressOf({ keys: new Set(['ShiftLeft']) })).toEqual({
      nose: false,
      tail: true,
      deliberate: true,
    });
    expect(pressOf({ keys: new Set(['ShiftRight']) })).toEqual({
      nose: false,
      tail: true,
      deliberate: true,
    });
    expect(pressOf({ keys: new Set(['ArrowDown']) })).toMatchObject({ nose: false, tail: false });
  });

  it('reads the stick pushed up or down past the grab threshold', () => {
    expect(pressOf({ lift: 0.6 })).toMatchObject({ nose: true, tail: false });
    expect(pressOf({ lift: -0.6 })).toMatchObject({ nose: false, tail: true });
    expect(pressOf({ lift: 0.3 })).toMatchObject({ nose: false, tail: false });
  });

  it('only calls a stick press deliberate when it is past 0.6 and more up or down than across', () => {
    expect(pressOf({ stick: 0.2, lift: 0.7 }).deliberate).toBe(true);
    expect(pressOf({ stick: -0.1, lift: -0.65 }).deliberate).toBe(true);
    expect(pressOf({ stick: 0, lift: 0.55 }).deliberate).toBe(false);
    expect(pressOf({ stick: 0.8, lift: 0.7 }).deliberate).toBe(false);
    expect(pressOf({ stick: -0.75, lift: -0.7 }).deliberate).toBe(false);
  });
});

describe('joystickReading', () => {
  const ring = { left: 100, top: 200, width: 80 };

  it('reads the stick across and the lift up from the ring centre', () => {
    expect(joystickReading(ring, 160, 240)).toEqual({ stick: 0.5, lift: 0 });
    expect(joystickReading(ring, 140, 200)).toEqual({ stick: 0, lift: 1 });
    expect(joystickReading(ring, 140, 260)).toEqual({ stick: 0, lift: -0.5 });
  });

  it('clamps a finger dragged past the ring', () => {
    expect(joystickReading(ring, 0, 400)).toEqual({ stick: -1, lift: -1 });
  });
});
