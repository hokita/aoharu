import { controlStep, type Game, GROUND_MARGIN, observeStep } from '../game.ts';
import type { InputFrame } from '../input.ts';
import { SLOPE_GRAVITY } from '../ride.ts';
import { idle, STEP, started } from './gameSteps.ts';

export type Tally = { jumps: number; falls: number; sketchy: number; clean: number };

type Plan = {
  kicker: number;
  crouch: number;
  spinKey: string | null;
  spinAt: number;
  spinFor: number;
  flipKey: string | null;
  flipAt: number;
  flipFor: number;
  grabAt: number | null;
  grabFor: number;
};

const SPIN_HALF_TURN_SECONDS = 0.45;
const FLIP_TURN_SECONDS = 0.9;
const TIMING_ERROR = 0.12;
const RIDE_SECONDS = 2;
const MAX_AIR_SECONDS = 4;

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

function plan(random: () => number): Plan {
  const kicker = random() < 0.5 ? 5 + 3 * random() : 0;
  const halfTurns = random() < 0.6 ? 1 + Math.floor(random() * 2) : 0;
  const flips = kicker > 0 && random() < 0.3;
  const grabs = random() < 0.4;
  return {
    kicker,
    crouch: 0.15 + 0.35 * random(),
    spinKey: halfTurns ? (random() < 0.5 ? 'ArrowLeft' : 'ArrowRight') : null,
    spinAt: 0.05 + 0.1 * random(),
    spinFor: halfTurns * SPIN_HALF_TURN_SECONDS + TIMING_ERROR * gaussian(random),
    flipKey: flips ? (random() < 0.5 ? 'ArrowUp' : 'ArrowDown') : null,
    flipAt: 0.35 * random(),
    flipFor: FLIP_TURN_SECONDS + TIMING_ERROR * gaussian(random),
    grabAt: grabs ? 0.1 + 0.2 * random() : null,
    grabFor: 0.1 + 0.8 * random(),
  };
}

function airFrame(p: Plan, t: number): InputFrame {
  const keys = new Set<string>();
  if (p.spinKey && t >= p.spinAt && t < p.spinAt + p.spinFor) keys.add(p.spinKey);
  if (p.flipKey && t >= p.flipAt && t < p.flipAt + p.flipFor) keys.add(p.flipKey);
  const grabbing = p.grabAt !== null && t >= p.grabAt && t < p.grabAt + p.grabFor;
  return { ...idle, keys, jumpHeld: grabbing };
}

function snow(game: Game, frame: InputFrame, launch: number): Game {
  const { game: next, command } = controlStep(game, frame, false, STEP);
  const from = command.place ?? next.ride.position;
  const v = {
    x: command.velocity.x,
    y: command.velocity.y + SLOPE_GRAVITY.y * STEP + launch,
    z: command.velocity.z + SLOPE_GRAVITY.z * STEP,
  };
  const rise = Math.max(0, from.y + v.y * STEP);
  const grounded = rise <= GROUND_MARGIN && v.y <= 0;
  return observeStep(
    next,
    {
      position: { x: 0, y: grounded ? 0 : rise, z: from.z + v.z * STEP },
      velocity: { ...v, x: 0, y: grounded ? 0 : v.y },
      grounded,
      hit: false,
    },
    STEP,
  );
}

function ride(game: Game, seconds: number): Game {
  let current = game;
  for (let t = 0; t < seconds || current.run.phase !== 'riding'; t += STEP)
    current = snow(current, idle, 0);
  return current;
}

function jump(game: Game, p: Plan): Game {
  let current = game;
  const crouch = { ...idle, keys: new Set(['Space']) };
  for (let t = 0; t < p.crouch; t += STEP) current = snow(current, crouch, 0);
  current = snow(current, idle, p.kicker);
  for (let t = 0; current.run.phase === 'air' && t < MAX_AIR_SECONDS; t += STEP)
    current = snow(current, airFrame(p, t), 0);
  return current;
}

export function casualRun(seed: number, jumps: number): Tally {
  const random = seeded(seed);
  const tally: Tally = { jumps: 0, falls: 0, sketchy: 0, clean: 0 };
  let game = ride(started(), RIDE_SECONDS);
  while (tally.jumps < jumps) {
    const landed = jump(game, plan(random));
    tally.jumps += 1;
    if (landed.run.phase === 'fallen') tally.falls += 1;
    else if (landed.run.phase === 'wobble') tally.sketchy += 1;
    else tally.clean += 1;
    game = ride(
      { ...landed, ride: { ...landed.ride, position: { x: 0, y: 0, z: 0 } } },
      RIDE_SECONDS,
    );
  }
  return tally;
}
