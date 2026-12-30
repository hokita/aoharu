import { describe, expect, it } from 'vitest';

import {
  COURSE_HALF_WIDTH,
  groundHeight,
  KICKER,
  PISTE_HALF_WIDTH,
  segmentItems,
} from '../course.ts';
import {
  type Command,
  controlStep,
  type Game,
  GROUND_MARGIN,
  type Observed,
  observeStep,
  restartGame,
  startGame,
} from '../game.ts';
import type { InputFrame } from '../input.ts';
import { groundSpeed, PUSH_OFF_SPEED, SLOPE_GRAVITY } from '../ride.ts';
import { FALLEN_SECONDS } from '../run.ts';
import { scoreTotal } from '../score.ts';
import { centreX } from '../terrain.ts';

const CURVED_Z = 200;

const STEP = 1 / 60;
const idle: InputFrame = {
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
};
const held = (code: string): InputFrame => ({ ...idle, keys: new Set([code]) });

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

function step(game: Game, frame: InputFrame, start = false, hit = false) {
  const control = controlStep(game, frame, start, STEP);
  return {
    game: observeStep(control.game, flatSnow(control.game, control.command, hit), STEP),
    command: control.command,
  };
}

function play(game: Game, frame: InputFrame, seconds: number): Game {
  let current = game;
  for (let t = 0; t < seconds; t += STEP) current = step(current, frame).game;
  return current;
}

const started = () => step(startGame(), idle, true).game;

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

const DEGREES = Math.PI / 180;

function airborne(spinDegrees: number): Game {
  const game = play(started(), idle, 1);
  const lift = { ...game.ride.position, y: 0.6 };
  return {
    ...game,
    run: { ...game.run, phase: 'air' },
    ride: { ...game.ride, position: lift, velocity: { ...game.ride.velocity, y: 0 }, air: true },
    spin: { ...game.spin, angle: spinDegrees * DEGREES, takeoff: 0, armed: true },
  };
}

function untilDown(game: Game): Game {
  let current = game;
  for (let i = 0; i < 120 && current.run.phase === 'air'; i++) current = step(current, idle).game;
  return current;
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

  it('falls when she lands sideways', () => {
    expect(untilDown(airborne(90)).run.phase).toBe('fallen');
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
    const fallen = untilDown(airborne(90));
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

  it('pays nothing for a grab still held at touchdown, and she rides on', () => {
    const landed = holdUntilDown(highAir(), held('Space'));
    expect(landed.run.phase).toBe('landed');
    expect(landed.trick).toBeNull();
  });

  it('never turns a press made in the air into an ollie after the landing', () => {
    const landed = holdUntilDown(highAir(), held('Space'));
    const after = play(step(play(landed, held('Space'), 0.3), idle).game, idle, 0.3);
    expect(after.run.phase).not.toBe('air');
  });

  it('starts no grab from a brake held through the take-off', () => {
    const charged = play(started(), together('Space', 'ArrowDown'), 0.6);
    const flying = play(step(charged, held('ArrowDown')).game, held('ArrowDown'), 0.1);
    expect(flying.run.phase).toBe('air');
    expect(flying.grab.kind).toBeNull();
  });

  it('forgets the grab once she is back on the snow', () => {
    const landed = untilDown(play(highAir(), held('Space'), 0.4));
    expect(landed.grab.kind).toBeNull();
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

  it('puts her on the ramp surface when she crashed on a kicker', () => {
    const kicker = segmentItems(2).kickers[0] ?? { x: 0, z: 0 };
    const z = kicker.z + KICKER.length / 2;
    const surface = groundHeight(kicker.x, z);
    const waiting = respawnAfterCrashAt(kicker.x, surface + 0.12, z);
    expect(waiting.respawn?.y).toBeGreaterThan(surface);
    expect(waiting.respawn?.y).toBeLessThan(surface + GROUND_MARGIN / 2);
  });
});
