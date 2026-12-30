import type { Vec3 } from './ride.ts';
import { CHASE_BACK } from './view.ts';

export const PINE_CLEARANCE = 2.3;
export const MIN_BOOM = 2;
const PUSH_PASSES = 16;
const SEARCH_ANGLES = 24;
const SEARCH_REACHES = [1, 1.3, 0.75, 1.7, 2.2, 3];
const FADED = 0.2;
const FADE_BAND = 1;

export type PineSpot = { x: number; z: number; scale: number };

const radiusOf = (pine: PineSpot) => PINE_CLEARANCE * pine.scale;

function crownDepth(x: number, z: number, pines: PineSpot[]): number {
  return pines.reduce(
    (deepest, pine) => Math.max(deepest, radiusOf(pine) - Math.hypot(x - pine.x, z - pine.z)),
    0,
  );
}

function pulledIn(eye: Vec3, rider: Vec3, pines: PineSpot[]): Vec3 {
  const dx = eye.x - rider.x;
  const dz = eye.z - rider.z;
  const a = dx * dx + dz * dz;
  if (a === 0) return eye;
  const shortest = MIN_BOOM / Math.sqrt(a);
  let reach = 1;
  for (const pine of pines) {
    const fx = rider.x - pine.x;
    const fz = rider.z - pine.z;
    const c = fx * fx + fz * fz - radiusOf(pine) ** 2;
    const b = 2 * (fx * dx + fz * dz);
    const disc = b * b - 4 * a * c;
    if (c <= 0 || disc <= 0) continue;
    const enter = (-b - Math.sqrt(disc)) / (2 * a);
    if (enter >= shortest && enter < reach) reach = enter;
  }
  return { x: rider.x + dx * reach, y: eye.y, z: rider.z + dz * reach };
}

function pushedOut(eye: Vec3, pines: PineSpot[]): Vec3 {
  let { x, z } = eye;
  for (let pass = 0; pass < PUSH_PASSES; pass++) {
    let moved = false;
    for (const pine of pines) {
      const away = Math.hypot(x - pine.x, z - pine.z);
      if (away >= radiusOf(pine) - 1e-9 || away === 0) continue;
      x = pine.x + ((x - pine.x) / away) * radiusOf(pine);
      z = pine.z + ((z - pine.z) / away) * radiusOf(pine);
      moved = true;
    }
    if (!moved) break;
  }
  return { ...eye, x, z };
}

export function isClear(eye: Vec3, rider: Vec3, pines: PineSpot[]): boolean {
  const boom = Math.hypot(eye.x - rider.x, eye.z - rider.z);
  return crownDepth(eye.x, eye.z, pines) <= 1e-6 && boom >= MIN_BOOM - 1e-6;
}

function searchedClear(eye: Vec3, want: Vec3, rider: Vec3, pines: PineSpot[]): Vec3 {
  if (isClear(eye, rider, pines)) return eye;
  let best = eye;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const reach of SEARCH_REACHES) {
    for (let i = 0; i < SEARCH_ANGLES; i++) {
      const angle = (2 * Math.PI * i) / SEARCH_ANGLES;
      const x = rider.x + Math.sin(angle) * CHASE_BACK * reach;
      const z = rider.z + Math.cos(angle) * CHASE_BACK * reach;
      const score = crownDepth(x, z, pines) * 1000 + Math.hypot(x - want.x, z - want.z);
      if (score < bestScore) {
        bestScore = score;
        best = { ...eye, x, z };
      }
    }
  }
  return best;
}

export function clearOfCrowns(eye: Vec3, rider: Vec3, pines: PineSpot[]): Vec3 {
  return searchedClear(pushedOut(pulledIn(eye, rider, pines), pines), eye, rider, pines);
}

function distanceToSight(point: PineSpot, eye: Vec3, rider: Vec3): number {
  const dx = rider.x - eye.x;
  const dz = rider.z - eye.z;
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : ((point.x - eye.x) * dx + (point.z - eye.z) * dz) / length;
  const along = Math.min(1, Math.max(0, t));
  return Math.hypot(point.x - (eye.x + dx * along), point.z - (eye.z + dz * along));
}

export function crownFade(pine: PineSpot, eye: Vec3, rider: Vec3): number {
  const t = Math.min(
    1,
    Math.max(0, (distanceToSight(pine, eye, rider) - radiusOf(pine)) / FADE_BAND),
  );
  return FADED + (1 - FADED) * t * t * (3 - 2 * t);
}
