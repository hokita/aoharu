import type { Air } from './air';
import { formatMetres } from './metres';
import { approach } from './motion';
import { LAND_TOLERANCE, SPIN_RATE, TRICK_BONUS } from './tuning';

export type TrickTone = 'turning' | 'safe' | 'landed';

export interface Landing {
  turns: number;
  bonus: number;
  t: number;
}

export interface TrickReadout {
  text: string;
  tone: TrickTone;
}

export const READOUT_SECONDS = 1.4;
const HALF_TURN = Math.PI;
const HALF_TURN_DEGREES = 180;
const ROUNDING_SLACK = 1e-9;

export const MAX_HALF_TURNS = TRICK_BONUS.length - 1;
const FULL_SPIN = MAX_HALF_TURNS * HALF_TURN;

const nearestHalfTurn = (spin: number) => Math.round(spin / HALF_TURN) * HALF_TURN;

export function stepSpin(air: Air, steer: -1 | 0 | 1, dt: number): Air {
  if (!air.launched) return air;
  if (!air.armed) return steer === 0 ? { ...air, armed: true } : air;
  if (steer !== 0) return { ...air, spin: approach(air.spin, -steer * FULL_SPIN, SPIN_RATE * dt) };
  return { ...air, spin: approach(air.spin, nearestHalfTurn(air.spin), SPIN_RATE * dt) };
}

export function halfTurns(spin: number): number {
  return Math.abs(Math.round(spin / HALF_TURN));
}

export function landsClean(spin: number): boolean {
  return Math.abs(spin - nearestHalfTurn(spin)) <= LAND_TOLERANCE + ROUNDING_SLACK;
}

export function trickBonus(turns: number): number {
  return TRICK_BONUS[Math.min(turns, MAX_HALF_TURNS)];
}

const degrees = (turns: number) => `${turns * HALF_TURN_DEGREES}`;

export function trickReadout(ride: {
  t: number;
  air: Air | null;
  landed: Landing | null;
}): TrickReadout | null {
  if (ride.air !== null) {
    const turns = halfTurns(ride.air.spin);
    if (!landsClean(ride.air.spin)) return { text: degrees(Math.max(turns, 1)), tone: 'turning' };
    return turns === 0 ? null : { text: degrees(turns), tone: 'safe' };
  }
  const { landed } = ride;
  if (landed === null || landed.turns === 0 || ride.t - landed.t >= READOUT_SECONDS) return null;
  return { text: `${degrees(landed.turns)} +${formatMetres(landed.bonus)}`, tone: 'landed' };
}
