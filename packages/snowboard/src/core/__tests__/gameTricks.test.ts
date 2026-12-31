import { describe, expect, it } from 'vitest';

import type { Game } from '../game.ts';
import type { InputFrame } from '../input.ts';
import { FALLEN_SECONDS } from '../run.ts';
import { comboMultiplier, scoreTotal } from '../score.ts';
import { airborne, DEGREES, held, idle, play, started, step, untilDown } from './gameSteps.ts';

function fast(game: Game): Game {
  return { ...game, ride: { ...game.ride, velocity: { ...game.ride.velocity, z: 10 } } };
}

describe('spins', () => {
  it('spins the rider in the air without turning where she travels', () => {
    const jumping = play(step(play(started(), held('Space'), 0.6), idle).game, idle, 0.05);
    expect(jumping.run.phase).toBe('air');
    const spun = play(jumping, held('ArrowRight'), 0.3);
    expect(spun.run.phase).toBe('air');
    expect(spun.spin.angle).toBeLessThan(-20 * DEGREES);
    expect(spun.ride.heading).toBe(jumping.ride.heading);
    expect(spun.ride.velocity.x).toBe(jumping.ride.velocity.x);
  });

  it('falls when she lands sideways at speed', () => {
    expect(untilDown(fast(airborne(88))).run.phase).toBe('fallen');
  });

  it('wobbles and rides on when she lands a spin well off line at an easy speed', () => {
    const sketchy = untilDown(airborne(-290));
    expect(sketchy.run.phase).toBe('wobble');
    expect(sketchy.trick).toMatchObject({ halfTurns: 2, points: 400, sketchy: true });
    expect(play(sketchy, idle, 1).run.phase).toBe('riding');
  });

  it('pays and shows a second 360 in the same chain at half', () => {
    const first = untilDown(airborne(-350));
    const again = untilDown({ ...airborne(-350), score: first.score });
    expect(again.trick).toMatchObject({ halfTurns: 2, points: 400 });
    expect(again.score.chain - first.score.chain).toBeCloseTo(first.score.chain - 400, 6);
  });

  it('counts a different trick toward the chain multiplier', () => {
    const first = untilDown(airborne(-350));
    const other = untilDown({ ...airborne(-170), score: first.score });
    expect(comboMultiplier(other.score)).toBe(1.25);
  });

  it('still lands clean 45° off', () => {
    expect(untilDown(airborne(-315)).run.phase).toBe('landed');
  });

  it('lands a 360 clean, scores it and names it on the HUD', () => {
    const plain = untilDown(airborne(0));
    const spun = untilDown(airborne(-350));
    expect(spun.run.phase).toBe('landed');
    expect(spun.trick).toMatchObject({ halfTurns: 2, points: 800, switchStance: false });
    expect(scoreTotal(spun.score) - scoreTotal(plain.score)).toBe(800);
    expect(plain.trick).toBeNull();
  });

  it('lands a 180 switch and rides on facing backwards', () => {
    const landed = untilDown(airborne(170));
    expect(landed.trick).toMatchObject({ halfTurns: 1, switchStance: true });
    const riding = play(landed, idle, 1);
    expect(Math.cos(riding.spin.angle)).toBeCloseTo(-1, 3);
    expect(riding.run.phase).toBe('riding');
  });

  it('shows the trick for a moment, then clears it', () => {
    const landed = untilDown(airborne(-350));
    expect(play(landed, idle, 1).trick).not.toBeNull();
    expect(play(landed, idle, 2).trick).toBeNull();
  });

  it('puts the rider back facing forward after a fall', () => {
    const fallen = untilDown(fast(airborne(88)));
    const back = play(fallen, idle, FALLEN_SECONDS + 0.2);
    expect(back.spin.angle).toBe(0);
  });
});

function highAir(): Game {
  const game = airborne(0);
  return { ...game, ride: { ...game.ride, position: { ...game.ride.position, y: 2 } } };
}

const together = (...codes: string[]): InputFrame => ({ ...idle, keys: new Set(codes) });

function holdUntilDown(game: Game, frame: InputFrame): Game {
  let current = game;
  for (let i = 0; i < 240 && current.run.phase === 'air'; i++) current = step(current, frame).game;
  return current;
}

describe('grabs', () => {
  it('scores a grab pressed in the air and let go before the landing', () => {
    const plain = untilDown(highAir());
    const grabbed = untilDown(play(highAir(), held('Space'), 0.4));
    expect(grabbed.run.phase).toBe('landed');
    expect(grabbed.trick).toMatchObject({ grab: 'indy', halfTurns: 0 });
    expect(grabbed.trick?.points).toBeGreaterThan(0);
    expect(scoreTotal(grabbed.score) - scoreTotal(plain.score)).toBe(grabbed.trick?.points);
  });

  it('pays half for a grab still held at touchdown, and she rides on', () => {
    const landed = holdUntilDown(highAir(), held('Space'));
    expect(landed.run.phase).toBe('landed');
    const released = untilDown(play(highAir(), held('Space'), 0.4));
    expect(landed.trick?.grab).toBe('indy');
    expect(landed.trick?.points).toBeGreaterThan(0);
    expect(landed.trick?.points ?? 0).toBeLessThan(released.trick?.points ?? 0);
  });

  it('never turns a press made in the air into an ollie after the landing', () => {
    const landed = holdUntilDown(highAir(), held('Space'));
    const after = play(step(play(landed, held('Space'), 0.3), idle).game, idle, 0.3);
    expect(after.run.phase).not.toBe('air');
  });

  it('starts no grab from a brake held through the take-off', () => {
    const braking = { ...idle, brakeHeld: true };
    const charged = play(started(), { ...braking, jumpHeld: true }, 0.6);
    const flying = play(step(charged, braking).game, braking, 0.1);
    expect(flying.run.phase).toBe('air');
    expect(flying.grab.kind).toBeNull();
  });

  it('forgets the grab once she is back on the snow', () => {
    const landed = untilDown(play(highAir(), held('Space'), 0.4));
    expect(landed.grab.kind).toBeNull();
  });
});

function launch(rise: number): Game {
  const game = play(started(), idle, 1);
  return { ...game, ride: { ...game.ride, velocity: { ...game.ride.velocity, y: rise } } };
}

const KICKER_RISE = 6.5;

function flipUntil(game: Game, frame: InputFrame, degrees: number): Game {
  let current = step(game, frame).game;
  for (let i = 0; i < 240 && Math.abs(current.flip.angle) < degrees * DEGREES; i++) {
    current = step(current, frame).game;
  }
  return current;
}

describe('flips', () => {
  it('lands a back flip off a kicker, scores it and names it', () => {
    const plain = untilDown(step(launch(KICKER_RISE), idle).game);
    expect(plain.run.phase).toBe('landed');
    const flipped = untilDown(flipUntil(launch(KICKER_RISE), held('ArrowDown'), 290));
    expect(flipped.run.phase).toBe('landed');
    expect(flipped.trick).toMatchObject({ flip: 'back', flips: 1, points: 1000 });
    expect(scoreTotal(flipped.score) - scoreTotal(plain.score)).toBe(1000);
  });

  it('lands a front flip with a nose grab and adds both', () => {
    const tucked = flipUntil(launch(KICKER_RISE), held('ArrowUp'), 60);
    const grabbing = play(tucked, together('ArrowUp', 'Space'), 0.4);
    const landed = untilDown(flipUntil(grabbing, held('ArrowUp'), 290));
    expect(landed.trick).toMatchObject({ flip: 'front', flips: 1, grab: 'nose' });
    expect(landed.trick?.points).toBeGreaterThan(1000);
  });

  it('falls when the flip is held on past upright', () => {
    expect(untilDown(flipUntil(launch(KICKER_RISE), held('ArrowDown'), 420)).run.phase).toBe(
      'fallen',
    );
  });

  it('finishes a flip let go early and lands it', () => {
    const landed = untilDown(flipUntil(launch(KICKER_RISE), held('ArrowDown'), 150));
    expect(landed.trick).toMatchObject({ flip: 'back', flips: 1 });
  });

  it('never flips off an ollie-sized take-off', () => {
    const flying = play(launch(3.7), held('ArrowUp'), 0.3);
    expect(flying.run.phase).toBe('air');
    expect(flying.flip.direction).toBeNull();
  });

  it('takes Shift and down just after the lip as a tail grab, not a back flip', () => {
    const lifted = play(launch(KICKER_RISE), idle, 0.05);
    const flying = play(lifted, together('ShiftLeft', 'ArrowDown'), 0.2);
    expect(flying.flip.direction).toBeNull();
    expect(flying.grab).toMatchObject({ kind: 'tail', holding: true });
  });

  it('grabs a melon on Shift and left riding regular', () => {
    const lifted = play(launch(KICKER_RISE), idle, 0.05);
    const flying = play(lifted, together('ShiftLeft', 'ArrowLeft'), 0.2);
    expect(flying.grab).toMatchObject({ kind: 'melon', holding: true });
  });

  it('turns a down press just after the lip into a back flip, not a melon', () => {
    const flying = play(launch(KICKER_RISE), held('ArrowDown'), 0.5);
    expect(flying.flip.direction).toBe('back');
    expect(flying.grab.kind).toBeNull();
  });

  it('forgets the flip after the landing and after a fall', () => {
    expect(untilDown(flipUntil(launch(KICKER_RISE), held('ArrowDown'), 290)).flip.angle).toBe(0);
    const fallen = untilDown(flipUntil(launch(KICKER_RISE), held('ArrowDown'), 420));
    expect(play(fallen, idle, FALLEN_SECONDS + 0.2).flip.angle).toBe(0);
  });
});
