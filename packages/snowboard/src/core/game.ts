import {
  besideRails,
  COURSE_HALF_WIDTH,
  groundHeight,
  kickerHeight,
  PISTE_HALF_WIDTH,
  railsNear,
} from './course.ts';
import {
  expectedAirSeconds,
  type Flip,
  flipInAir,
  judgeFlip,
  restingFlip,
  takeOffFlip,
} from './flip.ts';
import { grindControl, grindObserve, mayGrind, snapFromAir, snapped } from './gameGrind.ts';
import {
  type AirGrab,
  type GrabInput,
  grabInAir,
  restingGrab,
  restingGrabInput,
  takeOffGrab,
} from './grab.ts';
import type { Grind, GrindTrick } from './grind.ts';
import {
  type InputFrame,
  type InputState,
  type Intent,
  readInput,
  restingInput,
  swallowCrouch,
} from './input.ts';
import { flipQuality, spinQuality, worstOf } from './landing.ts';
import {
  butterSpin,
  PRESS,
  type Press,
  type PressTrick,
  pressStep,
  pressTrick,
  restingPress,
} from './press.ts';
import { isHopping, outgrowHop, popSpin } from './pressHop.ts';
import { railAssist } from './railAssist.ts';
import {
  contactEvent,
  groundSpeed,
  PUSH_OFF_SPEED,
  type Ride,
  startRide,
  steer,
  type Vec3,
} from './ride.ts';
import { isMoving, type Run, type RunEvent, startRun, stepRun } from './run.ts';
import { type Score, scoreStep, startScore } from './score.ts';
import {
  fadeTrick,
  judgeLanding,
  landedTrick,
  pressedTrick,
  type Spin,
  settleOnSnow,
  spinInAir,
  startSpin,
  type Trick,
  takeOff,
} from './spin.ts';
import { centreX } from './terrain.ts';
import { payInto } from './trickPay.ts';
import { ridingOf } from './view.ts';

export type Game = {
  input: InputState;
  intent: Intent;
  run: Run;
  ride: Ride;
  jumped: boolean;
  respawn: Vec3 | null;
  score: Score;
  expectedAir: number;
  respawns: number;
  landingImpact: number;
  spin: Spin;
  grab: AirGrab;
  flip: Flip;
  grind: Grind | null;
  grinded: GrindTrick | null;
  press: Press;
  pressed: PressTrick | null;
  trick: Trick | null;
};

export type Command = { velocity: Vec3; place: Vec3 | null; hold: boolean };

export type Observed = { position: Vec3; velocity: Vec3; grounded: boolean; hit: boolean };

const STILL: Vec3 = { x: 0, y: 0, z: 0 };
const RESPAWN_EDGE_MARGIN = 2;
const RESPAWN_RAIL_CLEARANCE = 1;
export const GROUND_MARGIN = 0.15;
const RESPAWN_LIFT = GROUND_MARGIN / 3;

export function startGame(): Game {
  return {
    input: restingInput(),
    intent: {
      edge: 0,
      crouch: false,
      jump: null,
      skid: false,
      grab: restingGrabInput(),
      flip: { front: false, back: false, grabbing: false },
      press: { nose: false, tail: false, deliberate: false },
    },
    run: startRun(),
    ride: startRide(),
    jumped: false,
    respawn: null,
    score: startScore(),
    expectedAir: 0,
    respawns: 0,
    landingImpact: 0,
    spin: startSpin(),
    grab: restingGrab(),
    flip: restingFlip(),
    grind: null,
    grinded: null,
    press: restingPress(),
    pressed: null,
    trick: null,
  };
}

export function restartGame(): Game {
  const game = startGame();
  return { ...game, respawn: game.ride.position };
}

function airGrab(game: Game, flip: Flip, input: GrabInput, dt: number): AirGrab {
  const committed = game.flip.direction === null && flip.direction !== null;
  if (committed && game.grab.kind === null) return { ...game.grab, blocked: true };
  return grabInAir(game.grab, input, dt, ridingOf(game.spin.angle));
}

export function controlStep(
  game: Game,
  frame: InputFrame,
  start: boolean,
  dt: number,
): { game: Game; command: Command } {
  const waiting = game.run.phase === 'ready';
  const flying = game.ride.air && isMoving(game.run) && !game.grind;
  const hopping = flying && isHopping(game);
  const read = readInput(waiting || flying ? swallowCrouch(game.input) : game.input, frame, dt);
  const starting = start && waiting;
  const run = starting ? stepRun(game.run, 'start', 0) : game.run;
  const ride = starting ? { ...game.ride, velocity: startRide().velocity } : game.ride;
  const onSnow = isMoving(run) && !ride.air && !game.grind && !game.respawn;
  const pressing = onSnow
    ? pressStep(
        game.press,
        read.intent.press,
        groundSpeed(ride.velocity),
        true,
        dt,
        game.spin.angle,
      )
    : { press: game.press, done: null };
  const popping = pressing.done !== null && read.intent.jump !== null;
  const press = popping && pressing.done ? pressing.done : pressing.press;
  const buttering = press.end !== null;
  const spin = buttering
    ? butterSpin(game.spin, read.intent.edge, dt)
    : flying
      ? spinInAir(game.spin, read.intent.edge, dt)
      : settleOnSnow(game.spin, dt);
  const pressDone = pressing.done && !popping ? pressTrick(pressing.done, game.spin.angle) : null;
  const paid = pressDone ? pressedTrick(pressDone, judgeLanding(spin).switchStance) : null;
  const flip = flying ? flipInAir(game.flip, read.intent.flip, dt) : game.flip;
  const grab = flying && !hopping ? airGrab(game, flip, read.intent.grab, dt) : game.grab;
  const pressPay = payInto(game.score, paid);
  const base = {
    ...game,
    input: read.state,
    intent: read.intent,
    run,
    ride,
    jumped: false,
    spin,
    grab,
    flip,
    press,
    trick: pressPay.trick ?? game.trick,
    score: pressPay.score,
  };
  if (game.respawn) {
    const velocity = { x: 0, y: 0, z: PUSH_OFF_SPEED };
    return {
      game: {
        ...base,
        respawn: null,
        respawns: game.respawns + 1,
        spin: startSpin(),
        grab: restingGrab(),
        flip: restingFlip(),
        grind: null,
        grinded: null,
        press: restingPress(),
        pressed: null,
        ride: { position: game.respawn, velocity, heading: 0, air: false },
      },
      command: { velocity, place: game.respawn, hold: false },
    };
  }
  if (!isMoving(run)) return { game: base, command: { velocity: STILL, place: null, hold: true } };
  if (game.grind) return grindControl(base, game.grind, read.intent, dt);
  const motion = { velocity: ride.velocity, grounded: !ride.air };
  const steering = buttering ? { ...read.intent, edge: 0 } : read.intent;
  const board = steer(ride.heading, steering, motion, dt);
  const velocity =
    flying && mayGrind(base)
      ? railAssist(railsNear(ride.position.z), ride.position, board.velocity)
      : board.velocity;
  return {
    game: {
      ...base,
      jumped: motion.grounded && read.intent.jump !== null,
      ride: { ...ride, heading: board.heading, velocity },
    },
    command: { velocity, place: null, hold: false },
  };
}

function respawnAt(position: Vec3): Vec3 {
  const limit = PISTE_HALF_WIDTH - RESPAWN_EDGE_MARGIN;
  const centre = centreX(position.z);
  const onPiste = centre + Math.max(-limit, Math.min(limit, position.x - centre));
  const { x, z } = besideRails(onPiste, position.z, RESPAWN_RAIL_CLEARANCE);
  return { x, y: groundHeight(x, z) + RESPAWN_LIFT, z };
}

function nextGrab(game: Game, event: RunEvent | null, touchdown: boolean): AirGrab {
  if (event === 'takeoff') return takeOffGrab(game.intent.grab);
  return touchdown ? restingGrab() : game.grab;
}

function nextExpectedAir(
  game: Game,
  event: RunEvent | null,
  touchdown: boolean,
  rise: number,
): number {
  const { x, z } = game.ride.position;
  if (event === 'takeoff') return expectedAirSeconds(rise, kickerHeight(x, z));
  return touchdown ? 0 : game.expectedAir;
}

function nextFlip(game: Game, event: RunEvent | null, touchdown: boolean, rise: number): Flip {
  const { x, z } = game.ride.position;
  if (event === 'takeoff') return takeOffFlip(rise, kickerHeight(x, z));
  return touchdown ? restingFlip() : game.flip;
}

function hopsOff(game: Game, event: RunEvent | null, rise: number): boolean {
  if (event !== 'takeoff' || game.jumped || game.press.end === null) return false;
  const { x, z } = game.ride.position;
  return expectedAirSeconds(rise, kickerHeight(x, z)) < PRESS.hopSeconds;
}

function takeOffSpin(game: Game, event: RunEvent | null, hop: boolean): Spin {
  if (event !== 'takeoff' || hop) return game.spin;
  const popped = game.jumped && game.press.end !== null;
  return popped ? popSpin(game.spin, game.intent.edge) : takeOff(game.spin, game.intent.edge);
}

function nextPress(game: Game, event: RunEvent | null, hop: boolean): Press {
  if (event === 'crash' || (event === 'takeoff' && !hop)) return restingPress();
  return game.press;
}

function nextPressed(
  game: Game,
  event: RunEvent | null,
  touchdown: boolean,
  hop: boolean,
): PressTrick | null {
  if (hop) return game.pressed;
  if (event === 'takeoff' && game.press.end !== null) {
    const nollie = game.jumped && game.press.end === 'nose';
    return { ...pressTrick({ ...game.press, end: game.press.end }, game.spin.angle), nollie };
  }
  return touchdown || event === 'crash' ? null : game.pressed;
}

export function observeStep(game: Game, observed: Observed, dt: number): Game {
  if (game.grind) return grindObserve(game, game.grind, observed, dt);
  const snap = snapFromAir(game, observed);
  if (snap) return snapped(game, snap, dt);
  const before = {
    wasGrounded: !game.ride.air,
    impact: game.ride.velocity.y,
    jumped: game.jumped,
  };
  const astray = Math.abs(observed.position.x - centreX(observed.position.z)) > COURSE_HALF_WIDTH;
  const touchdown = isMoving(game.run) && game.ride.air && observed.grounded;
  const hopLanding = touchdown && isHopping(game);
  const landing = touchdown && !hopLanding ? judgeLanding(game.spin) : null;
  const flipLanding = touchdown ? judgeFlip(game.flip) : null;
  const trickQuality =
    landing && flipLanding
      ? worstOf([
          spinQuality(landing.off, groundSpeed(observed.velocity)),
          flipQuality(flipLanding.off),
          game.grinded?.sketchy ? 'sketchy' : 'clean',
        ])
      : 'clean';
  const contact = {
    grounded: observed.grounded,
    hit: observed.hit || astray || trickQuality === 'fall',
    sketchy: trickQuality === 'sketchy',
  };
  const event = isMoving(game.run) ? contactEvent(before, contact) : null;
  const landedOn = event === 'clean-landing' || event === 'sketchy-landing';
  const run = stepRun(game.run, event, dt);
  const hop = hopsOff(game, event, observed.velocity.y);
  const getsUp = game.run.phase === 'fallen' && run.phase === 'riding';
  const moment = {
    from: game.run.phase,
    to: run.phase,
    edge: game.intent.edge,
    skid: game.intent.skid,
    speed: groundSpeed(observed.velocity),
  };
  const trick =
    landedOn && landing && flipLanding
      ? landedTrick(
          landing,
          game.grab,
          flipLanding,
          { grind: game.grinded, press: game.pressed },
          event === 'sketchy-landing' ? 'sketchy' : 'clean',
        )
      : null;
  const landedPay = payInto(scoreStep(game.score, moment, dt), trick);
  return outgrowHop({
    ...game,
    run,
    score: landedPay.score,
    trick: landedPay.trick ?? fadeTrick(game.trick, dt),
    spin: takeOffSpin(game, event, hop),
    grab: nextGrab(game, event, touchdown),
    flip: nextFlip(game, event, touchdown, observed.velocity.y),
    expectedAir: nextExpectedAir(game, event, touchdown, observed.velocity.y),
    grinded: touchdown || event === 'crash' ? null : game.grinded,
    press: nextPress(game, event, hop),
    pressed: nextPressed(game, event, touchdown, hop),
    ride: {
      ...game.ride,
      position: observed.position,
      velocity: observed.velocity,
      air: !observed.grounded,
    },
    respawn: getsUp ? respawnAt(observed.position) : game.respawn,
    landingImpact: landedOn ? -before.impact : game.landingImpact,
  });
}
