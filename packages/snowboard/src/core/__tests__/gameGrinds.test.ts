import { describe, expect, it } from 'vitest';

import { featurePoint, type Rail, segmentItems } from '../course.ts';
import { expectedAirSeconds } from '../flip.ts';
import type { Game } from '../game.ts';
import type { InputFrame } from '../input.ts';
import { RAILS } from '../railShape.ts';
import { scoreTotal } from '../score.ts';
import { DEGREES, held, idle, play, started, step, untilDown } from './gameSteps.ts';

const box = segmentItems(3).rails[0] as Rail;

function aboveBox(across = 0, spinDegrees = 0, speed = 8): Game {
  const game = play(started(), idle, 0.2);
  const spot = featurePoint(box, across, 0.5);
  const velocity = { x: Math.sin(box.yaw) * speed, y: -0.5, z: Math.cos(box.yaw) * speed };
  return {
    ...game,
    run: { ...game.run, phase: 'air' },
    ride: {
      position: { x: spot.x, y: RAILS.box.top + 0.05, z: spot.z },
      velocity,
      heading: box.yaw,
      air: true,
    },
    spin: { ...game.spin, angle: spinDegrees * DEGREES, takeoff: 0, armed: true },
  };
}

const balancing = (game: Game): InputFrame => ({
  ...idle,
  stick: game.grind ? -Math.sign(game.grind.balance) * 0.9 : null,
});

function grindOut(game: Game, frame: (game: Game) => InputFrame = balancing): Game {
  let current = game;
  for (let i = 0; i < 300 && current.run.phase !== 'air' && current.run.phase !== 'fallen'; i++) {
    current = step(current, frame(current)).game;
  }
  return current;
}

describe('grinds', () => {
  it('snaps onto a box from the air and slides along its top', () => {
    const grinding = step(aboveBox(), idle).game;
    expect(grinding.run.phase).toBe('grind');
    const along = play(grinding, idle, 0.2);
    expect(along.run.phase).toBe('grind');
    expect(along.ride.position.y).toBeCloseTo(RAILS.box.top, 2);
    expect(along.grind?.along).toBeGreaterThan(grinding.grind?.along ?? 0);
  });

  it('rides off the end, lands, and scores the grind', () => {
    const plain = untilDown(play(started(), idle, 0.2));
    const off = grindOut(step(aboveBox(), idle).game);
    expect(off.run.phase).toBe('air');
    expect(off.grind).toBeNull();
    const landed = untilDown(off);
    expect(landed.run.phase).toBe('landed');
    expect(landed.trick).toMatchObject({ grind: { kind: 'box', slide: false } });
    expect(landed.trick?.points).toBeGreaterThan(0);
    expect(scoreTotal(landed.score)).toBeGreaterThan(scoreTotal(plain.score));
  });

  it('slips off when nobody keeps her balanced, lands sketchy and keeps half the grind', () => {
    const slipped = grindOut(step(aboveBox(0.3), idle).game, () => idle);
    expect(slipped.run.phase).toBe('air');
    expect(slipped.grind).toBeNull();
    const landed = untilDown(slipped);
    expect(landed.run.phase).toBe('wobble');
    expect(landed.trick).toMatchObject({ grind: { kind: 'box' }, sketchy: true });
  });

  it('does not snap straight back onto the feature after slipping off', () => {
    let current = grindOut(step(aboveBox(0.3), idle).game, () => idle);
    for (let i = 0; i < 120 && current.run.phase === 'air'; i++) {
      current = step(current, idle).game;
      expect(current.run.phase).not.toBe('grind');
    }
  });

  it('ollies off early when jump is pressed and let go on the box', () => {
    const grinding = play(step(aboveBox(), idle).game, held('Space'), 0.15);
    const off = step(grinding, idle).game;
    expect(off.run.phase).toBe('air');
    expect(off.ride.velocity.y).toBeGreaterThan(0);
  });

  it('works out the air afresh when she leaves the feature, not from the jump onto it', () => {
    const stale = { ...aboveBox(), expectedAir: 1.3 };
    const rolled = grindOut(step(stale, idle).game);
    expect(rolled.expectedAir).toBeCloseTo(
      expectedAirSeconds(rolled.ride.velocity.y, RAILS.box.top),
      6,
    );
    expect(rolled.expectedAir).toBeLessThan(1);
    const grinding = play(step(stale, idle).game, held('Space'), 0.15);
    const ollied = step(grinding, idle).game;
    expect(ollied.expectedAir).toBeCloseTo(
      expectedAirSeconds(ollied.ride.velocity.y, RAILS.box.top),
      6,
    );
  });

  it('takes a boardslide with the board across the box', () => {
    const landed = untilDown(grindOut(step(aboveBox(0, 90), idle).game));
    expect(landed.trick).toMatchObject({ grind: { kind: 'box', slide: true } });
  });

  it('does not snap at a board angle between along and across', () => {
    expect(step(aboveBox(0, 45), idle).game.run.phase).not.toBe('grind');
  });
});

describe('tricks on the feature', () => {
  const keyed =
    (...codes: string[]) =>
    (game: Game): InputFrame => ({ ...balancing(game), keys: new Set(codes) });

  it('presses the nose on the box and pays it under the press name', () => {
    const off = grindOut(step(aboveBox(), idle).game, keyed('ArrowUp'));
    expect(off.grinded).toMatchObject({ kind: 'box', press: 'nose' });
    const landed = untilDown(off);
    expect(landed.trick).toMatchObject({ grind: { kind: 'box', press: 'nose' } });
  });

  it('spins out of an ollie off the feature while a direction is held', () => {
    const charged = play(step(aboveBox(), idle).game, held('Space'), 0.15);
    const off = step(charged, held('ArrowRight')).game;
    expect(off.run.phase).toBe('air');
    const spinning = play(off, held('ArrowRight'), 0.15);
    expect(Math.abs(spinning.spin.rate)).toBeGreaterThan(2);
  });
});
