import { besideRails, kickersIn, railLocal, railsNear, SEGMENT_LENGTH } from './course.ts';
import type { LoopInput } from './gameLoop.ts';
import type { InputFrame } from './input.ts';
import { STEP_SECONDS } from './loop.ts';
import { RAILS } from './railShape.ts';
import type { Ride } from './ride.ts';
import { centreX } from './terrain.ts';

const LOOK_AHEAD = 10;
const KICKER_REACH = 50;
const KICKER_PASSED = 2;
const WEAVE_HALF_WIDTH = 4;
const WEAVE_LENGTH = 30;
const AIM_TOLERANCE = 0.05;
const RAIL_CLEARANCE = 1.5;
const RAIL_LOOKS = [LOOK_AHEAD, 2 * LOOK_AHEAD, 3 * LOOK_AHEAD];

const held = (keys: string[]): InputFrame => ({
  keys: new Set(keys),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
});

const STRAIGHT = held([]);
const TOWARD_PLUS_X = held(['ArrowLeft']);
const TOWARD_MINUS_X = held(['ArrowRight']);

function kickerAhead(z: number): number | null {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  for (let index = segment; index <= segment + 2; index++) {
    for (const kicker of kickersIn(index)) {
      if (kicker.z > z + KICKER_PASSED && kicker.z < z + KICKER_REACH) return kicker.x;
    }
  }
  return null;
}

export function pilotTarget(z: number): number {
  const kicker = kickerAhead(z);
  for (const look of RAIL_LOOKS) {
    const at = z + look;
    if (alongsideRail(at)) return besideRails(kicker ?? weaveX(at), at, RAIL_CLEARANCE).x;
  }
  return kicker ?? weaveX(z + LOOK_AHEAD);
}

function alongsideRail(z: number): boolean {
  return railsNear(z).some((rail) => {
    const { along } = railLocal(rail, centreX(z), z);
    return along > -RAIL_CLEARANCE && along < RAILS[rail.kind].length + RAIL_CLEARANCE;
  });
}

function weaveX(z: number): number {
  return centreX(z) + WEAVE_HALF_WIDTH * Math.sin((2 * Math.PI * z) / WEAVE_LENGTH);
}

export function pilotFrame(ride: Ride): InputFrame {
  if (ride.air) return STRAIGHT;
  const { x, z } = ride.position;
  const aim = Math.atan2(pilotTarget(z) - x, LOOK_AHEAD);
  const error = aim - ride.heading;
  if (error > AIM_TOLERANCE) return TOWARD_PLUS_X;
  if (error < -AIM_TOLERANCE) return TOWARD_MINUS_X;
  return STRAIGHT;
}

export type BenchInput = LoopInput & { rideSeconds: () => number };

export function benchInput(): BenchInput {
  let started = false;
  let steps = 0;
  return {
    frame: (game) => {
      steps += 1;
      return pilotFrame(game.ride);
    },
    rideSeconds: () => steps * STEP_SECONDS,
    takeStart: () => {
      const first = !started;
      started = true;
      return first;
    },
  };
}
