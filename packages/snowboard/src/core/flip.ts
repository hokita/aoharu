import { SLOPE_GRAVITY } from './ride.ts';

const DEGREES = Math.PI / 180;
const FULL_TURN = 2 * Math.PI;

export const FLIP = {
  rate: 420 * DEGREES,
  openSeconds: 0.15,
  settleSeconds: 0.2,
  windowSeconds: 0.3,
  minAirSeconds: 0.8,
  points: 1000,
  comboBonus: 500,
  corkTilt: 30 * DEGREES,
  corkMinSpinRate: 90 * DEGREES,
  corkEaseSeconds: 0.1,
};

export type FlipDirection = 'front' | 'back';

export type FlipInput = { front: boolean; back: boolean; grabbing: boolean };

export type Flip = { direction: FlipDirection | null; angle: number; rate: number; window: number };

export type FlipLanding = { off: number; direction: FlipDirection | null; turns: number };

const SIGN: Record<FlipDirection, number> = { front: 1, back: -1 };

const ease = (seconds: number, dt: number) => 1 - Math.exp(-dt / seconds);

export function restingFlip(): Flip {
  return { direction: null, angle: 0, rate: 0, window: 0 };
}

const NORMAL_GRAVITY = -SLOPE_GRAVITY.y;

export function expectedAirSeconds(rise: number, height: number): number {
  return (rise + Math.sqrt(rise * rise + 2 * NORMAL_GRAVITY * height)) / NORMAL_GRAVITY;
}

export function takeOffFlip(rise: number, height = 0): Flip {
  const qualifies = expectedAirSeconds(rise, height) >= FLIP.minAirSeconds;
  return { ...restingFlip(), window: qualifies ? FLIP.windowSeconds : 0 };
}

function picked(input: FlipInput): FlipDirection | null {
  if (input.grabbing) return null;
  if (input.front) return 'front';
  return input.back ? 'back' : null;
}

export function flipInAir(flip: Flip, input: FlipInput, dt: number): Flip {
  if (flip.direction === null) {
    const direction = flip.window > 0 ? picked(input) : null;
    if (direction === null) return { ...flip, window: Math.max(0, flip.window - dt) };
    return turn({ ...flip, direction, window: 0, rate: SIGN[direction] * FLIP.rate }, input, dt);
  }
  return turn(flip, input, dt);
}

function settleRate(turned: number): number {
  const left = Math.ceil(turned / FULL_TURN) * FULL_TURN - turned;
  return Math.min(FLIP.rate, left / FLIP.settleSeconds);
}

function turn(flip: Flip, input: FlipInput, dt: number): Flip {
  if (flip.direction === null) return flip;
  const sign = SIGN[flip.direction];
  const rate = input[flip.direction]
    ? flip.rate + (sign * FLIP.rate - flip.rate) * ease(FLIP.openSeconds, dt)
    : sign * Math.min(Math.abs(flip.rate), settleRate(sign * flip.angle));
  return { ...flip, rate, angle: flip.angle + rate * dt };
}

export function judgeFlip(flip: Flip): FlipLanding {
  const turns = Math.round(flip.angle / FULL_TURN);
  return {
    off: Math.abs(flip.angle - turns * FULL_TURN),
    direction: flip.direction,
    turns: Math.abs(turns),
  };
}

export function flipPoints(landing: FlipLanding): number {
  return FLIP.points * landing.turns;
}

export function corkTilt(flip: Flip, spinRate: number): number {
  if (flip.direction === null || Math.abs(spinRate) < FLIP.corkMinSpinRate) return 0;
  return Math.sign(spinRate) * FLIP.corkTilt;
}

export function easeCork(current: number, target: number, dt: number): number {
  return target + (current - target) * Math.exp(-dt / FLIP.corkEaseSeconds);
}
