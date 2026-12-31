import { describe, expect, it } from 'vitest';

import { startGame } from '../game.ts';
import { type Stepper, startLoop, stepLoop } from '../gameLoop.ts';
import { replayFrames, replayInput, replayTime } from '../replay.ts';

const counts: Stepper = (game) => ({ ...game, run: { ...game.run, time: game.run.time + 1 } });

describe('replay', () => {
  it('presses start on the first step only and never steers', () => {
    const input = replayInput();
    expect([input.takeStart(), input.takeStart(), input.takeStart()]).toEqual([true, false, false]);
    expect(input.frame(startGame())).toEqual({
      keys: new Set(),
      stick: null,
      lift: null,
      jumpHeld: false,
      brakeHeld: false,
    });
  });

  it('turns seconds into whole 60 Hz frames', () => {
    expect(replayFrames(6.6)).toBe(396);
    expect(replayFrames(0.01)).toBe(1);
  });

  it('advances exactly one physics step per replay frame for a full minute', () => {
    const frames = replayFrames(60);
    let loop = startLoop(startGame());
    for (let frame = 1; frame <= frames; frame++) {
      const delta = replayTime(frame) - replayTime(frame - 1);
      loop = stepLoop(loop, delta, counts, replayInput()).state;
      expect(loop.current.run.time).toBe(frame);
    }
  });
});
