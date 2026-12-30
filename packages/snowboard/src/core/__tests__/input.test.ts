import { describe, expect, it } from 'vitest';

import { EDGE_RAMP_SECONDS, type InputFrame, readInput, restingInput } from '../input.ts';

const STEP = 1 / 60;
const frame = (over: Partial<InputFrame> = {}): InputFrame => ({
  keys: new Set(),
  stick: null,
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

  it('takes the edge straight from the joystick, clamped to full', () => {
    expect(readInput(restingInput(), frame({ stick: 0.5 }), STEP).intent.edge).toBeCloseTo(0.5);
    expect(readInput(restingInput(), frame({ stick: -1.4 }), STEP).intent.edge).toBe(-1);
  });

  it('jumps when a held crouch is released, stronger the longer it was held', () => {
    const crouched = hold({ keys: new Set(['Space']) }, 0.3);
    expect(crouched.intent.crouch).toBe(true);
    const released = readInput(crouched.state, frame(), STEP).intent;
    expect(released.jump).toBeCloseTo(0.5, 1);
  });

  it('does not jump from a quick tap', () => {
    const tapped = hold({ keys: new Set(['Space']) }, 0.05);
    expect(readInput(tapped.state, frame(), STEP).intent.jump).toBeNull();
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
