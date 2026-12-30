import { describe, expect, it } from 'vitest';

import { startGame } from '../game.ts';
import { type LoopInput, type Stepper, startLoop, stepLoop } from '../gameLoop.ts';
import type { InputFrame } from '../input.ts';
import { STEP_SECONDS } from '../loop.ts';

const idle: InputFrame = {
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
};

function pressedOnce(): LoopInput & { pending: () => boolean } {
  let pressed = true;
  return {
    frame: () => idle,
    takeStart: () => {
      const was = pressed;
      pressed = false;
      return was;
    },
    pending: () => pressed,
  };
}

const startsRun: Stepper = (game, _frame, start) =>
  start ? { ...game, run: { ...game.run, phase: 'riding' } } : game;

describe('stepLoop', () => {
  it('keeps a start press waiting while physics is not ready yet', () => {
    const input = pressedOnce();
    const loop = stepLoop(startLoop(startGame()), STEP_SECONDS * 3, null, input);
    expect(input.pending()).toBe(true);
    expect(loop.state.current.run.phase).toBe('ready');
  });

  it('hands the waiting press to physics on its first step', () => {
    const input = pressedOnce();
    const waited = stepLoop(startLoop(startGame()), STEP_SECONDS * 3, null, input);
    const loop = stepLoop(waited.state, STEP_SECONDS, startsRun, input);
    expect(input.pending()).toBe(false);
    expect(loop.state.current.run.phase).toBe('riding');
  });

  it('keeps the last two steps for interpolation', () => {
    const counted: Stepper = (game) => ({ ...game, run: { ...game.run, time: game.run.time + 1 } });
    const loop = stepLoop(startLoop(startGame()), STEP_SECONDS * 2.5, counted, pressedOnce());
    expect(loop.state.previous.run.time).toBe(1);
    expect(loop.state.current.run.time).toBe(2);
    expect(loop.alpha).toBeCloseTo(0.5);
  });
});
