import { railsNear } from './course.ts';
import { expectedAirSeconds, restingFlip, takeOffFlip } from './flip.ts';
import type { Command, Game, Observed } from './game.ts';
import { restingGrab, takeOffGrab } from './grab.ts';
import {
  alongStance,
  type Grind,
  grindPlace,
  grindPressStep,
  grindStep,
  grindVelocity,
  slipVelocity,
  snapOn,
} from './grind.ts';
import type { Intent } from './input.ts';
import { RAILS } from './railShape.ts';
import { popSpeed } from './ride.ts';
import { stepRun } from './run.ts';
import { fadeTrick, type Spin, takeOff } from './spin.ts';

export function mayGrind(game: Game): boolean {
  return game.run.phase === 'air' && isUpright(game) && !game.grinded?.sketchy;
}

export function snapFromAir(game: Game, observed: Observed): Grind | null {
  if (observed.grounded || !mayGrind(game)) return null;
  return snapOn(
    railsNear(observed.position.z),
    observed.position,
    observed.velocity,
    game.spin.angle,
  );
}

function isUpright(game: Game): boolean {
  return game.flip.direction === null || Math.abs(Math.sin(game.flip.angle / 2)) < 0.3;
}

export function snapped(game: Game, grind: Grind, dt: number): Game {
  const stance = alongStance(game.spin.angle);
  const place = grindPlace(grind);
  return {
    ...game,
    run: stepRun(game.run, 'snap', dt),
    grind,
    grab: restingGrab(),
    flip: restingFlip(),
    spin: { ...game.spin, angle: stance, rate: 0, takeoff: stance },
    trick: fadeTrick(game.trick, dt),
    ride: { position: place, velocity: grindVelocity(grind), heading: grind.rail.yaw, air: true },
  };
}

export function grindControl(
  game: Game,
  grind: Grind,
  intent: Intent,
  dt: number,
): { game: Game; command: Command } {
  const stepped = grindStep(grind, intent.edge, dt);
  const ollie = intent.jump !== null;
  const slipped = stepped.slipped && !ollie && !stepped.ended;
  const pressed = grindPressStep(stepped.grind, intent.press, dt);
  const next = {
    ...pressed,
    leaving: ollie || stepped.ended || slipped,
    slipped,
    ollied: ollie,
  };
  const along = slipped ? slipVelocity(next) : grindVelocity(next);
  const velocity = ollie ? { ...along, y: popSpeed(intent.jump ?? 0) } : along;
  const place = next.leaving ? null : grindPlace(next);
  return {
    game: {
      ...game,
      grind: next,
      ride: { ...game.ride, position: place ?? game.ride.position, velocity },
    },
    command: { velocity, place, hold: !next.leaving },
  };
}

function exitSpin(game: Game, grind: Grind): Spin {
  const spin = takeOff(game.spin, game.intent.edge);
  return grind.ollied ? { ...spin, armed: true } : spin;
}

export function grindObserve(game: Game, grind: Grind, observed: Observed, dt: number): Game {
  const event = observed.hit ? 'crash' : grind.leaving ? 'takeoff' : null;
  const run = stepRun(game.run, event, dt);
  const ride = { ...game.ride, position: observed.position, velocity: observed.velocity };
  const base = { ...game, run, ride, trick: fadeTrick(game.trick, dt) };
  if (event === 'crash') return { ...base, grind: null, grinded: null };
  if (event !== 'takeoff') return base;
  return {
    ...base,
    grind: null,
    grinded: {
      kind: grind.rail.kind,
      slide: grind.slide,
      seconds: grind.seconds,
      sketchy: grind.slipped,
      press: grind.pressed,
    },
    spin: exitSpin(game, grind),
    grab: takeOffGrab(game.intent.grab),
    flip: takeOffFlip(observed.velocity.y),
    expectedAir: expectedAirSeconds(observed.velocity.y, RAILS[grind.rail.kind].top),
    ride: { ...ride, air: true },
  };
}
