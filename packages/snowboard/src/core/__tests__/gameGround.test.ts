import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../input.ts';
import { PRESS } from '../press.ts';
import { scoreTotal } from '../score.ts';
import { DEGREES, held, idle, play, started, step, untilDown } from './gameSteps.ts';

const keys = (...codes: string[]): InputFrame => ({ ...idle, keys: new Set(codes) });
const rolling = () => play(started(), idle, 1.5);

describe('presses on the snow', () => {
  it('pays a nose press when it is let go with her still riding', () => {
    const pressed = play(rolling(), held('ArrowUp'), 1);
    expect(pressed.press.end).toBe('nose');
    const before = scoreTotal(pressed.score);
    const done = step(pressed, idle).game;
    expect(done.trick).toMatchObject({ press: { end: 'nose', nollie: false } });
    expect(done.trick?.points).toBeGreaterThan(PRESS.base + PRESS.perSecond * 0.9);
    expect(scoreTotal(done.score)).toBeGreaterThanOrEqual(before + (done.trick?.points ?? 0));
  });

  it('holds a tail press on Shift and never on the brake key', () => {
    expect(play(rolling(), held('ShiftLeft'), 0.3).press.end).toBe('tail');
    expect(play(rolling(), held('ArrowDown'), 0.3).press.end).toBeNull();
  });

  it('butters instead of carving: the board pivots while her heading holds', () => {
    const before = rolling();
    const buttering = play(before, keys('ArrowUp', 'ArrowRight'), 0.5);
    expect(Math.abs(buttering.spin.angle)).toBeGreaterThan(60 * DEGREES);
    expect(buttering.ride.heading).toBeCloseTo(before.ride.heading, 2);
  });

  it('settles a butter 180 into riding switch and names it', () => {
    let game = play(rolling(), held('ArrowUp'), 0.3);
    for (let i = 0; i < 120 && Math.abs(game.spin.angle) < 150 * DEGREES; i++) {
      game = step(game, keys('ArrowUp', 'ArrowRight')).game;
    }
    game = play(game, held('ArrowUp'), 0.2);
    const done = play(game, idle, 0.5);
    expect(Math.abs(Math.cos(done.spin.angle))).toBeCloseTo(1, 1);
    expect(Math.cos(done.spin.angle)).toBeLessThan(0);
  });
});

describe('butter 360', () => {
  it('keeps both half turns of a full butter when the press is let go', () => {
    let game = play(rolling(), held('ArrowUp'), 0.3);
    for (let i = 0; i < 240 && Math.abs(game.spin.angle) < 350 * DEGREES; i++) {
      game = step(game, keys('ArrowUp', 'ArrowRight')).game;
    }
    game = play(game, held('ArrowUp'), 0.15);
    const done = step(game, idle).game;
    expect(done.trick).toMatchObject({ press: { end: 'nose', halfTurns: 2 } });
  });
});

describe('nollie', () => {
  it('pops from a nose press and pays the nollie bonus on a clean landing', () => {
    const loading = play(rolling(), keys('ArrowUp', 'Space'), 0.4);
    const popped = step(loading, held('ArrowUp')).game;
    expect(popped.pressed).toMatchObject({ nollie: true });
    let game = popped;
    for (let i = 0; i < 6; i++) game = step(game, held('ArrowUp')).game;
    const landed = untilDown(game);
    expect(landed.run.phase).toBe('landed');
    expect(landed.trick).toMatchObject({ press: { nollie: true } });
    expect(landed.trick?.points).toBeGreaterThanOrEqual(PRESS.nollieBonus);
  });

  it('still counts as a nollie when the press and the jump are let go together', () => {
    const loading = play(rolling(), keys('ArrowUp', 'Space'), 0.4);
    const popped = step(loading, idle).game;
    expect(popped.run.phase).toBe('air');
    expect(popped.pressed).toMatchObject({ nollie: true });
  });

  it('carries every butter turn into the air when press and jump are let go together', () => {
    let game = play(rolling(), held('ArrowUp'), 0.3);
    for (let i = 0; i < 240 && Math.abs(game.spin.angle) < 350 * DEGREES; i++) {
      game = step(game, keys('ArrowUp', 'ArrowRight')).game;
    }
    game = play(game, keys('ArrowUp', 'Space'), 0.4);
    const popped = step(game, idle).game;
    expect(popped.pressed).toMatchObject({ nollie: true, halfTurns: 2 });
  });

  it('drops a carried press in a crash', () => {
    const loading = play(rolling(), keys('ArrowUp', 'Space'), 0.4);
    const popped = step(loading, idle).game;
    const crashed = step(popped, idle, false, true).game;
    expect(crashed.pressed).toBeNull();
  });
});
