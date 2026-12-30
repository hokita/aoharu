import type { LoopInput } from './gameLoop.ts';
import type { InputFrame } from './input.ts';
import { STEP_SECONDS } from './loop.ts';

const STRAIGHT: InputFrame = {
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
};

export function replayInput(): LoopInput {
  let started = false;
  return {
    frame: () => STRAIGHT,
    takeStart: () => {
      const first = !started;
      started = true;
      return first;
    },
  };
}

export function replayFrames(seconds: number): number {
  return Math.max(1, Math.round(seconds / STEP_SECONDS));
}

export function replayTime(frame: number): number {
  return frame * STEP_SECONDS;
}
