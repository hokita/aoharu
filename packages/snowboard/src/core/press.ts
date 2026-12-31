import { trickPoints } from './spinPoints.ts';

const DEGREES = Math.PI / 180;
const HALF_TURN = Math.PI;

export const PRESS = {
  minSpeed: 3,
  minSeconds: 0.4,
  base: 100,
  perSecond: 150,
  butterRate: 300 * DEGREES,
  butterEaseSeconds: 0.12,
  butterShare: 0.5,
  nollieBonus: 100,
  hopSeconds: 0.35,
};

export type PressEnd = 'nose' | 'tail';
export type PressInput = { nose: boolean; tail: boolean; deliberate: boolean };
export type Press = { end: PressEnd | null; seconds: number; startAngle: number };
export type PressTrick = { end: PressEnd; seconds: number; halfTurns: number; nollie: boolean };
type Pressed = { end: PressEnd; seconds: number; startAngle: number };
type Turning = { angle: number; rate: number };

export function restingPress(): Press {
  return { end: null, seconds: 0, startAngle: 0 };
}

export function wanted(input: PressInput): PressEnd | null {
  if (input.nose === input.tail) return null;
  return input.nose ? 'nose' : 'tail';
}

export function pressStep(
  press: Press,
  input: PressInput,
  speed: number,
  grounded: boolean,
  dt: number,
  angle = 0,
): { press: Press; done: Pressed | null } {
  const end = wanted(input);
  if (press.end !== null) {
    if (end === press.end) return { press: { ...press, seconds: press.seconds + dt }, done: null };
    return { press: restingPress(), done: { ...press, end: press.end } };
  }
  if (end === null || !input.deliberate || !grounded || speed < PRESS.minSpeed) {
    return { press, done: null };
  }
  return { press: { end, seconds: dt, startAngle: angle }, done: null };
}

export function butterSpin<T extends Turning>(spin: T, edge: number, dt: number): T {
  const target = -edge * PRESS.butterRate;
  const rate = spin.rate + (target - spin.rate) * (1 - Math.exp(-dt / PRESS.butterEaseSeconds));
  return { ...spin, rate, angle: spin.angle + rate * dt };
}

export function pressTrick(press: Pressed, angle: number): PressTrick {
  const halfTurns = Math.round(Math.abs(angle - press.startAngle) / HALF_TURN);
  return { end: press.end, seconds: press.seconds, halfTurns, nollie: false };
}

export function pressPoints(trick: PressTrick): number {
  const held = trick.seconds >= PRESS.minSeconds;
  const pressing = held ? PRESS.base + PRESS.perSecond * trick.seconds : 0;
  const butter = held ? Math.round(trickPoints(trick.halfTurns) * PRESS.butterShare) : 0;
  return Math.round(pressing) + butter + (trick.nollie ? PRESS.nollieBonus : 0);
}
