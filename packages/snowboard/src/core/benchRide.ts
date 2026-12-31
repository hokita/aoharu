import { kickersIn, SEGMENT_LENGTH } from './course.ts';
import type { LoopInput } from './gameLoop.ts';
import type { InputFrame } from './input.ts';
import { STEP_SECONDS } from './loop.ts';
import type { Ride } from './ride.ts';
import { centreX } from './terrain.ts';

const LOOK_AHEAD = 10;
const KICKER_REACH = 50;
const KICKER_PASSED = 2;
const WEAVE_HALF_WIDTH = 4;
const WEAVE_LENGTH = 30;
const AIM_TOLERANCE = 0.05;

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

export function pilotTarget(z: number): number {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  for (let index = segment; index <= segment + 2; index++) {
    for (const kicker of kickersIn(index)) {
      if (kicker.z > z + KICKER_PASSED && kicker.z < z + KICKER_REACH) return kicker.x;
    }
  }
  const ahead = z + LOOK_AHEAD;
  return centreX(ahead) + WEAVE_HALF_WIDTH * Math.sin((2 * Math.PI * ahead) / WEAVE_LENGTH);
}

export function pilotFrame(ride: Ride): InputFrame {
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
