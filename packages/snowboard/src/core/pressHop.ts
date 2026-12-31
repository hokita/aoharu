import type { Game } from './game.ts';
import { PRESS, pressTrick, restingPress } from './press.ts';
import { type Spin, takeOff } from './spin.ts';

export function popSpin(spin: Spin, edge: number): Spin {
  return { ...takeOff(spin, edge), rate: spin.rate, armed: true };
}

export function isHopping(game: Game): boolean {
  return game.run.phase === 'air' && game.press.end !== null;
}

export function outgrowHop(game: Game): Game {
  const { end } = game.press;
  if (end === null || !isHopping(game) || game.run.phaseSeconds < PRESS.hopSeconds) return game;
  return {
    ...game,
    press: restingPress(),
    pressed: { ...pressTrick({ ...game.press, end }, game.spin.angle), nollie: false },
    spin: popSpin(game.spin, game.intent.edge),
  };
}
