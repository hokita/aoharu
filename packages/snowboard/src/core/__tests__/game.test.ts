import { describe, expect, it } from 'vitest';
import { KICKER, segmentItems } from '../course.ts';
import { startGame, stepGame } from '../game.ts';
import type { InputFrame } from '../input.ts';

const STEP = 1 / 60;
const idle: InputFrame = { keys: new Set(), stick: null, jumpHeld: false, brakeHeld: false };
const right: InputFrame = {
  keys: new Set(['ArrowRight']),
  stick: null,
  jumpHeld: false,
  brakeHeld: false,
};

function play(frames: { frame: InputFrame; start?: boolean; seconds: number }[]) {
  let game = startGame();
  for (const { frame, start, seconds } of frames) {
    game = stepGame(game, frame, start ?? false, STEP);
    for (let t = STEP; t < seconds; t += STEP) game = stepGame(game, frame, false, STEP);
  }
  return game;
}

describe('stepGame', () => {
  it('stays at the gate until started, whatever is held', () => {
    const game = play([{ frame: right, seconds: 1 }]);
    expect(game.run.phase).toBe('ready');
    expect(game.ride.position.z).toBe(0);
  });

  it('rides and turns once started', () => {
    const game = play([
      { frame: idle, start: true, seconds: 0.5 },
      { frame: right, seconds: 1 },
    ]);
    expect(game.run.phase).toBe('riding');
    expect(game.ride.position.z).toBeGreaterThan(5);
    expect(game.ride.position.x).toBeLessThan(0);
  });

  it('turns a released crouch into a jump and the run into the air', () => {
    const crouch: InputFrame = {
      keys: new Set(['Space']),
      stick: null,
      jumpHeld: false,
      brakeHeld: false,
    };
    const game = play([
      { frame: idle, start: true, seconds: 0.1 },
      { frame: crouch, seconds: 0.3 },
      { frame: idle, seconds: STEP * 2 },
    ]);
    expect(game.run.phase).toBe('air');
    expect(game.ride.position.y).toBeGreaterThan(0);
  });

  it('still lands when a start press arrives on the landing step', () => {
    let game = play([
      { frame: idle, start: true, seconds: 0.1 },
      { frame: { ...idle, jumpHeld: true }, seconds: 0.3 },
      { frame: idle, seconds: STEP * 2 },
    ]);
    expect(game.run.phase).toBe('air');
    while (game.ride.position.y > 0) game = stepGame(game, idle, true, STEP);
    expect(game.run.phase).toBe('landed');
  });

  it('launches the run into the air off a kicker on the course', () => {
    const kicker = segmentItems(2).kickers[0];
    if (!kicker) throw new Error('segment 2 has a kicker');
    let game = play([{ frame: idle, start: true, seconds: STEP }]);
    game = { ...game, ride: { ...game.ride, position: { x: kicker.x, y: 0, z: kicker.z - 1 } } };
    let airborne = false;
    for (let t = 0; t < 2 && !airborne; t += STEP) {
      game = stepGame(game, idle, false, STEP);
      airborne = game.run.phase === 'air';
    }
    expect(airborne).toBe(true);
    expect(game.ride.position.z).toBeGreaterThan(kicker.z + KICKER.length - 0.3);
  });
});
