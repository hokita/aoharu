import { describe, expect, it } from 'vitest';
import type { Game } from '../game.ts';
import { PRESS } from '../press.ts';
import { outgrowHop } from '../pressHop.ts';
import { DEGREES, idle, play, started } from './gameSteps.ts';

function hopping(seconds: number): Game {
  const game = play(started(), idle, 1);
  return {
    ...game,
    run: { ...game.run, phase: 'air', phaseSeconds: seconds },
    ride: { ...game.ride, air: true },
    press: { end: 'tail', seconds: 0.6, startAngle: 0 },
    spin: { ...game.spin, angle: 120 * DEGREES, rate: -4, armed: false },
  };
}

describe('outgrowHop', () => {
  it('leaves a hop shorter than the limit alone', () => {
    const game = hopping(PRESS.hopSeconds - 0.05);
    expect(outgrowHop(game)).toBe(game);
  });

  it('turns a hop past the limit into air: the press becomes the carried trick and the turn goes on', () => {
    const grown = outgrowHop(hopping(PRESS.hopSeconds + 0.01));
    expect(grown.press.end).toBeNull();
    expect(grown.pressed).toMatchObject({ end: 'tail', halfTurns: 1, nollie: false });
    expect(grown.spin).toMatchObject({ rate: -4, armed: true });
  });
});
