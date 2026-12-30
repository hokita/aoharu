import { describe, expect, it } from 'vitest';

import {
  COURSE_HALF_WIDTH,
  featurePoint,
  groundHeight,
  KICKER,
  PISTE_HALF_WIDTH,
  railLocal,
  segmentItems,
} from '../course.ts';
import { controlStep, GROUND_MARGIN, observeStep, restartGame, startGame } from '../game.ts';
import type { InputFrame } from '../input.ts';
import { RAILS } from '../railShape.ts';
import { groundSpeed, PUSH_OFF_SPEED } from '../ride.ts';
import { FALLEN_SECONDS } from '../run.ts';
import { scoreTotal } from '../score.ts';
import { centreX } from '../terrain.ts';
import { airborne, held, idle, play, STEP, started, step } from './gameSteps.ts';

const CURVED_Z = 200;

describe('controlStep and observeStep', () => {
  it('holds the rider still at the gate until started, whatever is held', () => {
    const first = step(startGame(), held('ArrowRight'));
    expect(first.command.velocity).toEqual({ x: 0, y: 0, z: 0 });
    const waited = play(first.game, held('ArrowRight'), 1);
    expect(waited.run.phase).toBe('ready');
    expect(waited.ride.position).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('pushes off at the start, however long the rider waited at the gate', () => {
    const waited = play(startGame(), idle, 1);
    const first = controlStep(waited, idle, true, STEP).command;
    expect(groundSpeed(first.velocity)).toBeGreaterThan(PUSH_OFF_SPEED - 0.1);
  });

  it('rides off downhill and turns once started', () => {
    const game = play(play(started(), idle, 0.5), held('ArrowRight'), 1);
    expect(game.run.phase).toBe('riding');
    expect(game.ride.position.z).toBeGreaterThan(5);
    expect(game.ride.position.x).toBeLessThan(0);
  });

  it('turns a released crouch into a jump and the run into the air', () => {
    const crouched = play(play(started(), idle, 0.1), held('Space'), 0.3);
    const game = play(crouched, idle, STEP * 2);
    expect(game.run.phase).toBe('air');
    expect(game.ride.position.y).toBeGreaterThan(0);
  });

  it('does not jump when the press that started the run is released', () => {
    const touchJump: InputFrame = { ...idle, jumpHeld: true };
    for (const press of [held('Space'), touchJump]) {
      const waiting = play(startGame(), press, 0.2);
      const running = play(step(waiting, press, true).game, press, 0.3);
      const released = play(running, idle, 0.3);
      expect(released.run.phase).toBe('riding');
      expect(released.ride.position.y).toBe(0);
    }
  });

  it('jumps on the next press after the one that started the run', () => {
    const running = play(step(startGame(), held('Space'), true).game, held('Space'), 0.2);
    const crouched = play(play(running, idle, 0.1), held('Space'), 0.3);
    expect(play(crouched, idle, STEP * 2).run.phase).toBe('air');
  });

  it('still lands when a start press arrives on the landing step', () => {
    let game = play(play(play(started(), idle, 0.1), held('Space'), 0.3), idle, STEP * 2);
    expect(game.run.phase).toBe('air');
    while (game.ride.position.y > 0) game = step(game, idle, true).game;
    expect(game.run.phase).toBe('landed');
  });

  it('keeps the impact speed of the latest landing through the steps after it', () => {
    let game = play(play(play(started(), idle, 0.1), held('Space'), 0.3), idle, STEP * 2);
    let falling = 0;
    while (game.run.phase === 'air') {
      falling = -game.ride.velocity.y;
      game = step(game, idle).game;
    }
    expect(game.run.phase).toBe('landed');
    expect(game.landingImpact).toBeGreaterThan(0);
    expect(game.landingImpact).toBeCloseTo(falling, 5);
    expect(play(game, idle, 0.2).landingImpact).toBe(game.landingImpact);
  });

  it('falls on a hit, holds still, then puts the rider back on the piste facing downhill', () => {
    const wide = {
      ...started(),
      ride: {
        ...started().ride,
        position: { x: centreX(CURVED_Z) + PISTE_HALF_WIDTH + 1, y: 0, z: CURVED_Z },
      },
    };
    const crashed = step(wide, held('ArrowLeft'), false, true).game;
    expect(crashed.run.phase).toBe('fallen');
    const frozen = step(crashed, held('ArrowLeft'));
    expect(frozen.command.velocity).toEqual({ x: 0, y: 0, z: 0 });
    let game = frozen.game;
    let waited = 0;
    while (game.run.phase === 'fallen') {
      game = step(game, idle).game;
      waited += STEP;
    }
    expect(waited).toBeCloseTo(FALLEN_SECONDS, 1);
    expect(game.run.phase).toBe('riding');
    const back = controlStep(game, idle, false, STEP);
    expect((back.command.place?.x ?? Number.NaN) - centreX(CURVED_Z)).toBeLessThan(
      PISTE_HALF_WIDTH,
    );
    expect(back.command.place?.z).toBeCloseTo(CURVED_Z, 0);
    expect(back.game.ride.heading).toBe(0);
    expect(back.game.respawns).toBe(crashed.respawns + 1);
    expect(controlStep(back.game, idle, false, STEP).command.place).toBeNull();
  });

  it('counts riding out past the forest as a fall, so the rider comes back to the piste', () => {
    const base = started();
    const astray = {
      ...base,
      ride: {
        ...base.ride,
        position: { x: centreX(CURVED_Z) - COURSE_HALF_WIDTH + 0.1, y: 0, z: CURVED_Z },
        heading: -Math.PI / 2,
        velocity: { x: -8, y: 0, z: 0 },
      },
    };
    let game = astray;
    for (let t = 0; t < 0.5 && game.run.phase === 'riding'; t += STEP) game = step(game, idle).game;
    expect(game.run.phase).toBe('fallen');
  });

  it('measures how far out she is from the curving piste, not from the start line', () => {
    const base = started();
    const offset = centreX(CURVED_Z);
    const inside = {
      ...base,
      ride: {
        ...base.ride,
        position: { x: offset + Math.sign(offset) * (COURSE_HALF_WIDTH - 1), y: 0, z: CURVED_Z },
      },
    };
    expect(Math.abs(inside.ride.position.x)).toBeGreaterThan(COURSE_HALF_WIDTH + 2);
    const observed = {
      position: inside.ride.position,
      velocity: { x: 0, y: 0, z: 8 },
      grounded: true,
      hit: false,
    };
    expect(observeStep(inside, observed, STEP).run.phase).toBe('riding');
  });
});

describe('score', () => {
  it('scores a carve while riding and keeps it once she straightens', () => {
    const carved = play(started(), held('ArrowRight'), 1);
    const straight = play(carved, idle, 0.5);
    expect(scoreTotal(straight.score)).toBeGreaterThan(0);
    expect(scoreTotal(straight.score)).toBe(scoreTotal(play(straight, idle, 0.5).score));
  });

  it('loses the carve still in progress when she crashes', () => {
    const carving = play(started(), held('ArrowRight'), 1);
    expect(scoreTotal(carving.score)).toBeGreaterThan(0);
    const crashed = step(carving, held('ArrowRight'), false, true).game;
    expect(crashed.run.phase).toBe('fallen');
    expect(scoreTotal(crashed.score)).toBe(0);
  });
});

describe('restartGame', () => {
  it('puts a fresh run back on the start line, ready, with no score', () => {
    const ridden = play(started(), held('ArrowRight'), 2);
    const restarted = restartGame();
    expect(restarted.run.phase).toBe('ready');
    expect(scoreTotal(restarted.score)).toBe(0);
    const placed = step(restarted, idle).command.place;
    expect(placed).toEqual(startGame().ride.position);
    expect(ridden.ride.position).not.toEqual(placed);
  });
});

describe('respawn height', () => {
  function respawnAfterCrashAt(x: number, y: number, z: number) {
    const flying = airborne(90);
    const control = controlStep(flying, idle, false, STEP);
    const touchdown = {
      position: { x, y, z },
      velocity: { x: 0, y: -3, z: 8 },
      grounded: true,
      hit: false,
    };
    let game = observeStep(control.game, touchdown, STEP);
    expect(game.run.phase).toBe('fallen');
    for (let i = 0; i < 200 && !game.respawn; i++) game = step(game, idle).game;
    return game;
  }

  it('puts her back on the snow, not at the height the crash was counted at', () => {
    const waiting = respawnAfterCrashAt(1, 0.12, 30);
    expect(waiting.respawn?.y).toBeGreaterThan(0);
    expect(waiting.respawn?.y).toBeLessThan(GROUND_MARGIN / 2);
  });

  it('puts her beside a box she crashed into, not inside it', () => {
    const box = segmentItems(3).rails[0] ?? { kind: 'box' as const, x: 0, z: 0, yaw: 0 };
    const end = featurePoint(box, 0, 0.3);
    const waiting = respawnAfterCrashAt(end.x, 0.12, end.z);
    const spot = waiting.respawn ?? { x: end.x, z: end.z };
    const local = railLocal(box, spot.x, spot.z);
    expect(Math.abs(local.across)).toBeGreaterThan(RAILS.box.width / 2 + 0.5);
    expect(Math.abs(spot.x - centreX(spot.z))).toBeLessThan(PISTE_HALF_WIDTH);
  });

  it('puts her on the ramp surface when she crashed on a kicker', () => {
    const kicker = segmentItems(2).kickers[0] ?? { x: 0, z: 0 };
    const z = kicker.z + KICKER.length / 2;
    const surface = groundHeight(kicker.x, z);
    const waiting = respawnAfterCrashAt(kicker.x, surface + 0.12, z);
    expect(waiting.respawn?.y).toBeGreaterThan(surface);
    expect(waiting.respawn?.y).toBeLessThan(surface + GROUND_MARGIN / 2);
  });
});
