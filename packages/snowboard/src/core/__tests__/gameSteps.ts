import {
  type Command,
  controlStep,
  type Game,
  GROUND_MARGIN,
  type Observed,
  observeStep,
  startGame,
} from '../game.ts';
import type { InputFrame } from '../input.ts';
import { SLOPE_GRAVITY } from '../ride.ts';

export const STEP = 1 / 60;
export const idle: InputFrame = {
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
};
export const held = (code: string): InputFrame => ({ ...idle, keys: new Set([code]) });

function flatSnow(game: Game, command: Command, hit = false): Observed {
  const from = command.place ?? game.ride.position;
  if (command.hold) return { position: from, velocity: command.velocity, grounded: true, hit };
  const v = {
    x: command.velocity.x,
    y: command.velocity.y + SLOPE_GRAVITY.y * STEP,
    z: command.velocity.z + SLOPE_GRAVITY.z * STEP,
  };
  const rise = Math.max(0, from.y + v.y * STEP);
  const grounded = rise <= GROUND_MARGIN && v.y <= 0;
  const y = grounded ? 0 : rise;
  return {
    position: { x: from.x + v.x * STEP, y, z: from.z + v.z * STEP },
    velocity: { ...v, y: grounded ? 0 : v.y },
    grounded,
    hit,
  };
}

export function step(game: Game, frame: InputFrame, start = false, hit = false) {
  const control = controlStep(game, frame, start, STEP);
  return {
    game: observeStep(control.game, flatSnow(control.game, control.command, hit), STEP),
    command: control.command,
  };
}

export function play(game: Game, frame: InputFrame, seconds: number): Game {
  let current = game;
  for (let t = 0; t < seconds; t += STEP) current = step(current, frame).game;
  return current;
}

export const started = () => step(startGame(), idle, true).game;

export const DEGREES = Math.PI / 180;

export function airborne(spinDegrees: number): Game {
  const game = play(started(), idle, 1);
  const lift = { ...game.ride.position, y: 0.6 };
  return {
    ...game,
    run: { ...game.run, phase: 'air' },
    ride: { ...game.ride, position: lift, velocity: { ...game.ride.velocity, y: 0 }, air: true },
    spin: { ...game.spin, angle: spinDegrees * DEGREES, takeoff: 0, armed: true },
  };
}

export function untilDown(game: Game): Game {
  let current = game;
  for (let i = 0; i < 120 && current.run.phase === 'air'; i++) current = step(current, idle).game;
  return current;
}
