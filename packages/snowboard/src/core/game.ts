import { surfaceHeight } from './course.ts';
import { type InputFrame, type InputState, type Intent, readInput, restingInput } from './input.ts';
import { type Ride, rideStep, startRide } from './ride.ts';
import { isMoving, type Run, startRun, stepRun } from './run.ts';

export type Game = { input: InputState; intent: Intent; run: Run; ride: Ride };

export function startGame(): Game {
  return {
    input: restingInput(),
    intent: { edge: 0, crouch: false, jump: null, skid: false },
    run: startRun(),
    ride: startRide(),
  };
}

export function stepGame(game: Game, frame: InputFrame, start: boolean, dt: number): Game {
  const read = readInput(game.input, frame, dt);
  const moved = rideStep(game.ride, read.intent, isMoving(game.run), dt, surfaceHeight);
  const starting = start && game.run.phase === 'ready';
  const run = stepRun(game.run, starting ? 'start' : moved.event, dt);
  return { input: read.state, intent: read.intent, run, ride: moved.ride };
}
