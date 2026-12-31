import type { Game } from './game.ts';
import type { InputFrame } from './input.ts';
import { advance } from './loop.ts';

export type Stepper = (game: Game, frame: InputFrame, start: boolean) => Game;

export type LoopInput = { frame: (game: Game) => InputFrame; takeStart: () => boolean };

export type LoopState = { carry: number; previous: Game; current: Game };

export function startLoop(game: Game): LoopState {
  return { carry: 0, previous: game, current: game };
}

export function stepLoop(
  state: LoopState,
  delta: number,
  step: Stepper | null,
  input: LoopInput,
): { state: LoopState; alpha: number } {
  const tick = advance(state.carry, delta);
  let { previous, current } = state;
  for (let i = 0; step && i < tick.steps; i++) {
    previous = current;
    current = step(current, input.frame(current), input.takeStart());
  }
  return { state: { carry: tick.carry, previous, current }, alpha: tick.alpha };
}
