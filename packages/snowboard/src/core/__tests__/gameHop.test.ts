import { describe, expect, it } from 'vitest';
import { controlStep, type Game, observeStep } from '../game.ts';
import type { InputFrame } from '../input.ts';
import { PRESS } from '../press.ts';
import { DEGREES, held, idle, play, STEP, started, step } from './gameSteps.ts';

const keys = (...codes: string[]): InputFrame => ({ ...idle, keys: new Set(codes) });
const buttering = keys('ArrowUp', 'ArrowRight');

function butteredTo(degrees: number): Game {
  let game = play(play(started(), idle, 1.5), held('ArrowUp'), 0.3);
  for (let i = 0; i < 120 && Math.abs(game.spin.angle) < degrees * DEGREES; i++) {
    game = step(game, buttering).game;
  }
  return game;
}

function rollerLift(game: Game, frame: InputFrame, rise: number): Game {
  const control = controlStep(game, frame, false, STEP);
  const { position, velocity } = control.game.ride;
  return observeStep(
    control.game,
    {
      position: { ...position, y: 0.2 },
      velocity: { ...velocity, y: rise },
      grounded: false,
      hit: false,
    },
    STEP,
  );
}

function untilSnow(game: Game, frame: InputFrame): Game {
  let current = game;
  for (let i = 0; i < 120 && current.ride.air; i++) current = step(current, frame).game;
  return current;
}

describe('a roller lifts her mid-butter', () => {
  it('keeps the press and the butter turning through a short hop', () => {
    const lifted = rollerLift(butteredTo(70), buttering, 1.2);
    expect(lifted.run.phase).toBe('air');
    expect(lifted.press.end).toBe('nose');
    const midHop = step(step(lifted, buttering).game, buttering).game;
    expect(midHop.press.end).toBe('nose');
    expect(Math.abs(midHop.spin.angle)).toBeGreaterThan(Math.abs(lifted.spin.angle));
  });

  it('lands a short hop clean, with no air trick, and the press still on', () => {
    const lifted = rollerLift(butteredTo(70), buttering, 1.2);
    const down = untilSnow(lifted, buttering);
    expect(down.run.phase).toBe('landed');
    expect(down.trick).toBeNull();
    expect(down.press.end).toBe('nose');
  });

  it('pays the whole butter once the press is let go on the snow', () => {
    const down = untilSnow(rollerLift(butteredTo(70), buttering, 1.2), buttering);
    let game = down;
    for (let i = 0; i < 120 && Math.abs(game.spin.angle) < 175 * DEGREES; i++) {
      game = step(game, buttering).game;
    }
    const paid = step(play(game, held('ArrowUp'), 0.2), idle).game;
    expect(paid.trick).toMatchObject({ press: { end: 'nose', halfTurns: 1 } });
  });

  it('treats a take-off with long air as air, carrying the press as the trick', () => {
    const lifted = rollerLift(butteredTo(70), held('ArrowUp'), 3);
    expect(lifted.run.phase).toBe('air');
    expect(lifted.press.end).toBeNull();
    expect(lifted.pressed).toMatchObject({ end: 'nose', nollie: false });
  });
});

describe('a jump out of a butter', () => {
  it('keeps the butter turning in the air while the direction stays held', () => {
    let game = butteredTo(60);
    game = play(game, keys('ArrowUp', 'ArrowRight', 'Space'), 0.2);
    const popped = step(game, buttering).game;
    expect(popped.run.phase).toBe('air');
    const later = play(popped, keys('ArrowRight'), 0.1);
    expect(Math.sign(later.spin.rate)).toBe(Math.sign(game.spin.rate));
    expect(Math.abs(later.spin.rate)).toBeGreaterThan(PRESS.butterRate * 0.5);
  });
});
