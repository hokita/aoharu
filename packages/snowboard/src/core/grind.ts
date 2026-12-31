import { featurePoint, type Rail, railLocal, rollerHeight } from './course.ts';
import { type PressEnd, type PressInput, wanted } from './press.ts';
import { RAILS, type RailKind } from './railShape.ts';
import type { Vec3 } from './ride.ts';

const DEGREES = Math.PI / 180;
const HALF_TURN = Math.PI;
const QUARTER_TURN = Math.PI / 2;

export const GRIND = {
  friction: 1,
  minSpeed: 0.5,
  lineTolerance: 35 * DEGREES,
  stanceTolerance: 40 * DEGREES,
  below: 0.15,
  above: 0.3,
  entryShare: 0.6,
  tip: 1.6,
  wobble: 0.35,
  wobbleRate: 2.3,
  control: 4.5,
  slipSpeed: 1.8,
  slipHop: 1.8,
  points: {
    box: { base: 100, perSecond: 200 },
    rail: { base: 150, perSecond: 300 },
  } satisfies Record<RailKind, { base: number; perSecond: number }>,
  slideBonus: 1.5,
  pressSeconds: 0.3,
  pressBonus: 1.3,
};

export type Grind = {
  rail: Rail;
  along: number;
  speed: number;
  balance: number;
  seconds: number;
  slide: boolean;
  turn: number;
  leaving: boolean;
  slipped: boolean;
  ollied: boolean;
  press: PressEnd | null;
  pressSeconds: number;
  pressed: PressEnd | null;
};

export type GrindTrick = {
  kind: RailKind;
  slide: boolean;
  seconds: number;
  sketchy: boolean;
  press: PressEnd | null;
};

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export const alongStance = (spinAngle: number) => Math.round(spinAngle / HALF_TURN) * HALF_TURN;

function boardSlides(spinAngle: number): boolean | null {
  const offAlong = Math.abs(wrap(spinAngle - alongStance(spinAngle)));
  if (offAlong <= GRIND.stanceTolerance) return false;
  if (QUARTER_TURN - offAlong <= GRIND.stanceTolerance) return true;
  return null;
}

function snapOnto(
  rail: Rail,
  position: Vec3,
  velocity: Vec3,
  spinAngle: number,
  slide: boolean,
): Grind | null {
  const { length, snap, top } = RAILS[rail.kind];
  const { across, along } = railLocal(rail, position.x, position.z);
  const height = position.y - rollerHeight(position.z) - top;
  const travel = Math.atan2(velocity.x, velocity.z);
  const onTop = along >= 0 && along < length && Math.abs(across) <= snap;
  const level = height >= -GRIND.below && height <= GRIND.above;
  const aligned = Math.abs(wrap(travel - rail.yaw)) <= GRIND.lineTolerance;
  if (!onTop || !level || !aligned || velocity.y > 0) return null;
  return {
    rail,
    along,
    speed: Math.hypot(velocity.x, velocity.z),
    balance: (across / snap) * GRIND.entryShare,
    seconds: 0,
    slide,
    turn: wrap(spinAngle - alongStance(spinAngle)),
    leaving: false,
    slipped: false,
    ollied: false,
    press: null,
    pressSeconds: 0,
    pressed: null,
  };
}

export function snapOn(
  rails: Rail[],
  position: Vec3,
  velocity: Vec3,
  spinAngle: number,
): Grind | null {
  const slide = boardSlides(spinAngle);
  if (slide === null) return null;
  for (const rail of rails) {
    const grind = snapOnto(rail, position, velocity, spinAngle, slide);
    if (grind) return grind;
  }
  return null;
}

const wobblePhase = (rail: Rail) => rail.z;

export function grindStep(
  grind: Grind,
  edge: number,
  dt: number,
): { grind: Grind; slipped: boolean; ended: boolean } {
  const speed = Math.max(0, grind.speed - GRIND.friction * dt);
  const along = grind.along + speed * dt;
  const wobble =
    GRIND.wobble * Math.sin(GRIND.wobbleRate * grind.seconds + wobblePhase(grind.rail));
  const push = GRIND.tip * grind.balance + wobble + GRIND.control * edge;
  const balance = grind.balance + push * dt;
  const next = { ...grind, speed, along, balance, seconds: grind.seconds + dt };
  const ended = along >= RAILS[grind.rail.kind].length;
  const stalled = !ended && speed <= GRIND.minSpeed;
  return { grind: next, slipped: Math.abs(balance) >= 1 || stalled, ended };
}

export function grindPressStep(grind: Grind, input: PressInput, dt: number): Grind {
  const end = wanted(input);
  const keeps = end !== null && end === grind.press;
  if (!keeps && (end === null || !input.deliberate))
    return { ...grind, press: null, pressSeconds: 0 };
  const pressSeconds = keeps ? grind.pressSeconds + dt : dt;
  const counted = pressSeconds >= GRIND.pressSeconds - 1e-9;
  return { ...grind, press: end, pressSeconds, pressed: counted ? end : grind.pressed };
}

export function grindPlace(grind: Grind): Vec3 {
  const { x, z } = featurePoint(grind.rail, 0, grind.along);
  return { x, y: rollerHeight(z) + RAILS[grind.rail.kind].top, z };
}

export function grindVelocity(grind: Grind): Vec3 {
  const { yaw } = grind.rail;
  return { x: Math.sin(yaw) * grind.speed, y: 0, z: Math.cos(yaw) * grind.speed };
}

export function slipVelocity(grind: Grind): Vec3 {
  const { yaw } = grind.rail;
  const away = (grind.balance < 0 ? -1 : 1) * GRIND.slipSpeed;
  const along = grindVelocity(grind);
  return {
    x: along.x + Math.cos(yaw) * away,
    y: GRIND.slipHop,
    z: along.z - Math.sin(yaw) * away,
  };
}

export function grindPoints(trick: Omit<GrindTrick, 'sketchy'>): number {
  const { base, perSecond } = GRIND.points[trick.kind];
  const slide = trick.slide ? GRIND.slideBonus : 1;
  const press = trick.press ? GRIND.pressBonus : 1;
  return Math.round((base + perSecond * trick.seconds) * slide * press);
}
