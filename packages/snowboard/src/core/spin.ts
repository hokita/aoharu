import { type FlipDirection, type FlipLanding, flipPoints } from './flip.ts';
import { type AirGrab, type GrabKind, grabPoints } from './grab.ts';
import { type GrindTrick, grindPoints } from './grind.ts';
import type { RailKind } from './railShape.ts';

const DEGREES = Math.PI / 180;
const HALF_TURN = Math.PI;
const FULL_TURN = 2 * Math.PI;

export const SPIN = {
  maxRate: 540 * DEGREES,
  easeSeconds: 0.12,
  settleSeconds: 0.12,
  armBelow: 0.2,
  landTolerance: 40 * DEGREES,
  pointsPerHalfTurn: 300,
  bonusPerHalfTurnSquared: 100,
};

export type Spin = { angle: number; rate: number; armed: boolean; takeoff: number };

export type Landing = { clean: boolean; halfTurns: number; switchStance: boolean };

const ease = (seconds: number, dt: number) => 1 - Math.exp(-dt / seconds);
const nearestStance = (angle: number) => Math.round(angle / HALF_TURN) * HALF_TURN;
const isNeutral = (edge: number) => Math.abs(edge) < SPIN.armBelow;

export function startSpin(): Spin {
  return { angle: 0, rate: 0, armed: false, takeoff: 0 };
}

export function takeOff(spin: Spin, edge: number): Spin {
  return { ...spin, rate: 0, armed: isNeutral(edge), takeoff: nearestStance(spin.angle) };
}

export function spinInAir(spin: Spin, edge: number, dt: number): Spin {
  const armed = spin.armed || isNeutral(edge);
  const target = armed ? -edge * SPIN.maxRate : 0;
  const rate = spin.rate + (target - spin.rate) * ease(SPIN.easeSeconds, dt);
  return { ...spin, armed, rate, angle: spin.angle + rate * dt };
}

export function judgeLanding(spin: Spin): Landing {
  const stance = nearestStance(spin.angle);
  const halfTurnsFacing = Math.round(stance / HALF_TURN);
  return {
    clean: Math.abs(spin.angle - stance) <= SPIN.landTolerance,
    halfTurns: Math.round(Math.abs(stance - spin.takeoff) / HALF_TURN),
    switchStance: Math.abs(halfTurnsFacing % 2) === 1,
  };
}

export function settleOnSnow(spin: Spin, dt: number): Spin {
  const laps = Math.round(nearestStance(spin.angle) / FULL_TURN) * FULL_TURN;
  const angle = spin.angle - laps;
  const stance = nearestStance(angle);
  return { ...spin, rate: 0, angle: angle + (stance - angle) * ease(SPIN.settleSeconds, dt) };
}

export function trickPoints(halfTurns: number): number {
  return (
    SPIN.pointsPerHalfTurn * halfTurns + SPIN.bonusPerHalfTurnSquared * halfTurns * (halfTurns - 1)
  );
}

const TRICK_SECONDS = 1.6;

export type Trick = Omit<Landing, 'clean'> & {
  grab: GrabKind | null;
  flip: FlipDirection | null;
  flips: number;
  grind: { kind: RailKind; slide: boolean } | null;
  points: number;
  seconds: number;
};

export function landedTrick(
  landing: Landing,
  airGrab: AirGrab,
  flip: FlipLanding,
  grinded: GrindTrick | null,
): Trick | null {
  const { clean, halfTurns, switchStance } = landing;
  const grabbed = grabPoints(airGrab);
  const flipped = flipPoints(flip);
  const ground = grinded ? grindPoints(grinded) : 0;
  if (!clean || (halfTurns === 0 && grabbed === 0 && flipped === 0 && ground === 0)) return null;
  return {
    halfTurns,
    switchStance,
    grab: grabbed > 0 ? airGrab.kind : null,
    flip: flipped > 0 ? flip.direction : null,
    flips: flipped > 0 ? flip.turns : 0,
    grind: grinded ? { kind: grinded.kind, slide: grinded.slide } : null,
    points: trickPoints(halfTurns) + grabbed + flipped + ground,
    seconds: TRICK_SECONDS,
  };
}

export function fadeTrick(trick: Trick | null, dt: number): Trick | null {
  if (!trick || trick.seconds <= dt) return null;
  return { ...trick, seconds: trick.seconds - dt };
}
